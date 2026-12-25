"use client";
import { formatUsdc, fromHex, keyFromSeed, requestApproval } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CardArtwork } from "../../components/card/CardArtwork";
import { PayForm } from "../../components/send/PayForm";
import { Button, Card, TransactionStatus } from "../../components/ui";
import { SubHeader } from "../../components/ui/SubHeader";
import { CATEGORY_LABEL, useMerchants } from "../../hooks/useMerchants";
import { useSignedCall } from "../../hooks/useSignedCall";
import {
  addHeldCard,
  type HeldCard,
  heldCards,
  parseCardLink,
  removeHeldCard,
} from "../../lib/device";
import {
  ELDIA_API_URL,
  explorerTx,
  getAccount,
  getApproval,
  PASSPHRASE,
} from "../../lib/eldia/api";
import { paymentCall } from "../../lib/eldia/cards";
import { POLL_ACTIVE } from "../../lib/eldia/polling";
import { periodLabel, ruleLines } from "../../lib/eldia/rules";

/**
 * The other end of a card: the phone it was given to.
 *
 * No sign-in. Whoever holds the card's key can pay within its rules and nothing else, which the
 * card policy checks on chain for every payment. The link's fragment carries the key; it is read
 * once, kept on this device, and wiped from the address bar so it does not linger in history.
 */
export default function HoldPage() {
  const [cards, setCards] = useState<HeldCard[]>([]);
  const [selected, setSelected] = useState<HeldCard | null>(null);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const fromLink = parseCardLink(window.location.hash);
      if (fromLink) {
        addHeldCard(fromLink);
        window.history.replaceState(null, "", window.location.pathname);
        setSelected(fromLink);
      }
      setCards(heldCards());
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-bg px-5 pb-10 pt-[52px]">
      {selected && paying ? (
        <HolderPay card={selected} onDone={() => setPaying(false)} />
      ) : selected ? (
        <HolderCard
          card={selected}
          onPay={() => setPaying(true)}
          onBack={() => setSelected(null)}
          onForget={() => {
            removeHeldCard(selected.account, selected.ruleId);
            setCards(heldCards());
            setSelected(null);
          }}
        />
      ) : (
        <>
          <SubHeader title="Cards given to you" />
          {cards.length === 0 ? (
            <p className="mx-1 lg:mx-0 text-[13px] text-muted">
              None on this device yet. Open the link or scan the code the card owner sent you.
            </p>
          ) : (
            <Card className="px-5 py-1">
              {cards.map((c, i) => (
                <button
                  key={`${c.account}#${c.ruleId}`}
                  type="button"
                  onClick={() => setSelected(c)}
                  className={`flex w-full items-center justify-between py-3.5 text-left ${
                    i === 0 ? "" : "border-t border-line"
                  }`}
                >
                  <span className="text-[13.5px] font-semibold">{c.name}</span>
                  <span className="font-mono text-xs text-muted">
                    {c.account.slice(0, 4)}…{c.account.slice(-4)}
                  </span>
                </button>
              ))}
            </Card>
          )}
        </>
      )}
    </main>
  );
}

/** The card as the network holds it, read from the account that issued it. */
function useHeldState(card: HeldCard) {
  return useQuery({
    queryKey: ["eldia", "held", card.account, card.ruleId],
    queryFn: async () => {
      const r = await getAccount(card.account);
      if (!r.ok) throw new Error(r.message);
      const held = r.value.cards.find(
        (c) => c.ruleId === card.ruleId && (c.account ?? card.account) === card.account,
      );
      if (!held) return null;
      // What the card can spend is its limit or what the account holds, whichever is less: a card
      // with its own balance of 5 and a limit of 50 can pay 5.
      const limit = BigInt(held.available);
      const holds = BigInt(r.value.balance.units);
      return { ...held, available: (holds < limit ? holds : limit).toString() };
    },
  });
}

function HolderCard({
  card,
  onPay,
  onBack,
  onForget,
}: {
  card: HeldCard;
  onPay: () => void;
  onBack: () => void;
  onForget: () => void;
}) {
  const merchants = useMerchants();
  const { data: state, isLoading, error } = useHeldState(card);

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title={card.name} />
      <div className="mx-auto mb-5 aspect-[1.586] w-full max-w-[340px] overflow-hidden rounded-[18px]">
        <CardArtwork holder={card.name} number={state?.number} detailsVisible={false} />
      </div>

      {isLoading ? (
        <p className="mx-1 lg:mx-0 text-[13px] text-muted">Reading the card…</p>
      ) : error ? (
        <p className="mx-1 lg:mx-0 text-[13px] text-neg">{(error as Error).message}</p>
      ) : state === null || state === undefined ? (
        <p className="mx-1 lg:mx-0 text-[13px] text-muted">The owner has removed this card.</p>
      ) : (
        <>
          <div className="mb-4 text-center">
            <div className="text-[13px] text-muted">
              {state.frozen
                ? "Frozen by the owner"
                : `Left ${periodLabel(state.limits.periodSecs)}`}
            </div>
            <div className="mt-1 text-[34px] font-semibold tracking-[-.02em] tabular-nums">
              {formatUsdc(BigInt(state.available))} USDC
            </div>
          </div>
          <Card className="mb-4 px-5 py-1">
            {ruleLines(state, {
              merchant: (a) => merchants.find((m) => m.address === a)?.name ?? `${a.slice(0, 4)}…`,
              category: (c) => CATEGORY_LABEL[c] ?? c,
            }).map((l, i) => (
              <div
                key={l}
                className={`py-3 text-[13.5px] ${i === 0 ? "" : "border-t border-line"}`}
              >
                {l}
              </div>
            ))}
          </Card>
        </>
      )}

      <div className="mt-auto flex flex-col gap-2.5">
        <Button onClick={onPay} disabled={!state}>
          Pay
        </Button>
        <Button variant="outline" onClick={onBack}>
          All cards
        </Button>
        <Button variant="outline" className="text-neg!" onClick={onForget}>
          Remove from this device
        </Button>
      </div>
    </div>
  );
}

/**
 * A payment above the card's approval threshold, waiting for the owner. The card has already
 * signed; the API holds that signature until the owner adds theirs, then sends both together.
 */
function WaitingForOwner({ id, onDone }: { id: string; onDone: () => void }) {
  const { data } = useQuery({
    queryKey: ["eldia", "approval", id],
    refetchInterval: (q) => (q.state.data?.status === "pending" ? POLL_ACTIVE : false),
    queryFn: async () => {
      const r = await getApproval(id);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
  });
  const status = data?.status ?? "pending";
  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="Waiting for approval" />
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        {status === "sent" ? (
          <TransactionStatus
            status="confirmed"
            size="large"
            href={data?.hash ? explorerTx(data.hash) : undefined}
          />
        ) : status === "pending" ? (
          <TransactionStatus status="confirming" size="large" />
        ) : (
          <TransactionStatus
            status="failed"
            size="large"
            detail={
              status === "declined"
                ? "The owner declined this payment."
                : (data?.reason ?? undefined)
            }
          />
        )}
        <p className="mt-5 max-w-[280px] text-[13px] leading-snug text-muted">
          {status === "sent"
            ? "Approved and paid."
            : status === "pending"
              ? "The owner has been asked. This updates by itself once they answer."
              : "Nothing was paid."}
        </p>
      </div>
      <Button onClick={onDone}>{status === "pending" ? "Back to the card" : "Done"}</Button>
    </div>
  );
}

function HolderPay({ card, onDone }: { card: HeldCard; onDone: () => void }) {
  const call = useSignedCall();
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [waitingId, setWaitingId] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const key = keyFromSeed(fromHex(card.seed));
  const { data: state } = useHeldState(card);
  // After every hook, so the hook order never changes between renders.
  if (waitingId) return <WaitingForOwner id={waitingId} onDone={onDone} />;
  const available = state ? BigInt(state.available) : null;
  return (
    <PayForm
      title={`Pay with ${card.name}`}
      available={available}
      availableLabel={
        available === null ? "Reading the card…" : `${formatUsdc(available)} USDC left on this card`
      }
      phase={priceError ? "failed" : call.phase}
      error={priceError ?? call.error}
      hash={call.hash}
      onRetry={() => {
        setPriceError(null);
        call.reset();
      }}
      onDone={onDone}
      onPay={async (to, amount) => {
        setPriceError(null);
        const c = await paymentCall(card.account, to, amount);
        if (!c) return setPriceError("No price could be read for the conversion. Try again.");
        void call.run(c, card.account, card.ruleId, [key]);
      }}
      afterError={(to, amount) =>
        call.result &&
        !call.result.ok &&
        "refused" in call.result &&
        call.result.refused.code === "ApprovalRequired" ? (
          <div className="mb-3">
            <Button
              variant="outline"
              disabled={asking}
              onClick={async () => {
                setAsking(true);
                setAskError(null);
                const c = await paymentCall(card.account, to, amount);
                if (!c) {
                  setAsking(false);
                  return setAskError("No price could be read for the conversion. Try again.");
                }
                const r = await requestApproval(
                  ELDIA_API_URL,
                  c,
                  { account: card.account, ruleId: card.ruleId, key },
                  PASSPHRASE,
                );
                setAsking(false);
                if (r.ok) setWaitingId(r.id);
                else setAskError(r.error);
              }}
            >
              {asking ? "Asking…" : "Ask the owner to approve"}
            </Button>
            {askError ? <p className="mt-2 px-1 text-[12px] text-neg">{askError}</p> : null}
          </div>
        ) : null
      }
    />
  );
}
