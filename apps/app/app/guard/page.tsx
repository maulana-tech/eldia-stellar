"use client";
import { fromHex, toHex } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { whenReady } from "../../components/recovery/RecoveryAlert";
import { Button, CopyButton, TransactionStatus } from "../../components/ui";
import { SubHeader } from "../../components/ui/SubHeader";
import {
  getRecovery,
  getRecoveryRequest,
  type RecoveryRequest,
  signRecoveryRequest,
} from "../../lib/eldia/api";
import { refusalText } from "../../lib/eldia/cards";
import {
  addGuarding,
  contactKey,
  type GuardianLink,
  guarding,
  parseGuardLink,
} from "../../lib/guardian";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/**
 * The trusted contact's side. No sign-in: the link carries a key that can only agree to moving
 * one account to a new device, and only alongside the other contacts. What it agrees to is shown
 * in full before it signs, because agreeing to the wrong request is the one way this goes wrong.
 */
export default function GuardPage() {
  const [links, setLinks] = useState<GuardianLink[]>([]);
  const [selected, setSelected] = useState<GuardianLink | null>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const fromLink = parseGuardLink(window.location.hash);
      if (fromLink) {
        addGuarding(fromLink);
        window.history.replaceState(null, "", window.location.pathname);
        setSelected(fromLink);
      }
      const all = guarding();
      setLinks(all);
      // The link is wiped from the address bar once read, so a reload lands here without it.
      // Someone who looks after one account goes straight back to it.
      if (!fromLink && all.length === 1) setSelected(all[0] ?? null);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-bg px-5 pb-10 pt-[52px]">
      {selected ? (
        <Guarding link={selected} onBack={() => setSelected(null)} />
      ) : (
        <>
          <SubHeader title="Trusted contact" />
          {links.length === 0 ? (
            <p className="mt-6 text-center text-[13.5px] leading-snug text-muted">
              Nothing here yet. When someone names you as a trusted contact, open the link they send
              you on this phone.
            </p>
          ) : (
            <div className="mt-4 rounded-card border border-line bg-card px-5 py-1">
              {links.map((l, i) => (
                <button
                  type="button"
                  key={l.account}
                  onClick={() => setSelected(l)}
                  className={`flex w-full items-center justify-between py-3.5 text-left ${i ? "border-t border-line" : ""}`}
                >
                  <span className="text-[14px] font-medium">You, for {short(l.account)}</span>
                  <span className="text-[12.5px] text-muted">Open</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}

function Guarding({ link, onBack }: { link: GuardianLink; onBack: () => void }) {
  const key = contactKey(link.seed);
  const me = toHex(key.publicKey);
  const { data, refetch } = useQuery({
    queryKey: ["guard", link.account],
    queryFn: async () => {
      const r = await getRecovery(link.account);
      return r.ok ? r.value : null;
    },
    refetchInterval: 5_000,
  });
  const setup = data?.setup;
  const isContact = setup?.guardians.includes(me) ?? false;
  const waiting = data?.requests ?? [];
  // The agreement that completed a request takes it off the waiting list at once, so without this
  // the last contact to agree would see their request simply vanish.
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="Trusted contact" onBack={onBack} />
      <p className="mx-1 lg:mx-0 text-[13.5px] leading-snug text-muted">
        You, as <span className="font-medium text-ink">{link.name}</span>, can help move this
        account to a new device if its owner loses theirs. You cannot spend from it.
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-[8px] bg-pill px-3 py-2">
        <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-pill-ink">
          {link.account}
        </code>
        <CopyButton value={link.account} />
      </div>
      <p className="mx-1 lg:mx-0 mt-1 text-[11.5px] text-faint">
        The owner needs this address to start from a new device.
      </p>

      {setup === null ? (
        <TransactionStatus
          status="failed"
          detail="This account has no trusted contacts any more."
          className="mt-4"
        />
      ) : setup && !isContact ? (
        <TransactionStatus
          status="failed"
          detail="You are no longer one of this account's trusted contacts."
          className="mt-4"
        />
      ) : null}

      {notice ? <TransactionStatus status="confirmed" detail={notice} className="mt-4" /> : null}

      {setup?.pending ? (
        <div className="mt-4 rounded-card border border-line bg-card px-5 py-4 text-[13px] leading-snug">
          A move to a new device is waiting. It can finish after{" "}
          <span className="font-medium">{whenReady(setup.pending.readyAt)}</span>.
        </div>
      ) : null}

      <div className="mt-4 grid gap-3">
        {waiting.map((r) => (
          <Request
            key={r.id}
            request={r}
            me={me}
            sign={key.sign}
            onDone={(sent) => {
              if (sent) {
                setNotice(
                  r.step === "start"
                    ? "Done. Enough of you agreed, so the wait has started."
                    : "Done. The account is on the new device now.",
                );
              }
              void refetch();
            }}
          />
        ))}
      </div>
      {isContact && waiting.length === 0 ? (
        <p className="mx-1 lg:mx-0 mt-6 text-center text-[13px] text-muted">
          Nothing to agree to. If the owner asks, it shows up here.
        </p>
      ) : null}
    </div>
  );
}

function Request({
  request,
  me,
  sign,
  onDone,
}: {
  request: RecoveryRequest;
  me: string;
  sign: (digest: Uint8Array) => Uint8Array;
  /** `sent` when this agreement was the one that met the threshold and went to the chain. */
  onDone: (sent: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signedByMe = request.signed.includes(me);

  const agree = async () => {
    setBusy(true);
    setError(null);
    // Read again just before signing, so what is signed is what the server holds now.
    const fresh = await getRecoveryRequest(request.id);
    if (!fresh.ok || !fresh.value.digest) {
      setBusy(false);
      setError("This request is no longer waiting.");
      return;
    }
    // One agreement covers the account and each pocket that moves with it: each has its own digest.
    const pockets = (fresh.value.pockets ?? []).flatMap((p) =>
      p.digest ? [{ account: p.account, signature: toHex(sign(fromHex(p.digest))) }] : [],
    );
    const r = await signRecoveryRequest(
      request.id,
      me,
      toHex(sign(fromHex(fresh.value.digest))),
      pockets,
    );
    setBusy(false);
    if (!r.ok) setError(r.message);
    else if (r.value.refused)
      setError(
        refusalText({
          source: "recovery_policy",
          code: r.value.refused.code,
          detail: r.value.refused.code,
        }),
      );
    onDone(r.ok && r.value.sent === true);
  };

  return (
    <div className="rounded-card border border-line bg-card px-5 py-4">
      <div className="text-[14px] font-semibold">
        {request.step === "start"
          ? "Start moving this account to a new device"
          : "Finish moving this account to the new device"}
      </div>
      <p className="mt-1 text-[12.5px] leading-snug text-muted">
        New device key {request.newOwner.publicKey.slice(0, 8)}…
        {request.pockets?.length
          ? ` Its ${request.pockets.length === 1 ? "pocket moves" : `${request.pockets.length} pockets move`} with it.`
          : ""}{" "}
        Only agree if the owner told you themselves, in person or by a call, that they lost their
        device.
      </p>
      <div className="mt-2 text-[12px] text-faint">
        {request.signed.length} of {request.threshold} agreed
      </div>
      {error ? <TransactionStatus status="failed" detail={error} className="mt-3" /> : null}
      <Button size="md" className="mt-3" onClick={agree} disabled={busy || signedByMe}>
        {signedByMe ? "You agreed" : busy ? "Sending…" : "Agree"}
      </Button>
    </div>
  );
}
