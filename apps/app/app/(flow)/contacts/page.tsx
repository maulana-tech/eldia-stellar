"use client";
import { fromHex, type RecoveryRules, toHex } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ContactLink } from "../../../components/recovery/ContactLink";
import { RecoveryAlert } from "../../../components/recovery/RecoveryAlert";
import { Button, PendingLabel, Segmented, TransactionStatus } from "../../../components/ui";
import { SubHeader } from "../../../components/ui/SubHeader";
import { useCardAccount } from "../../../hooks/useCardAccount";
import { useOwnerKey } from "../../../hooks/useOwnerKey";
import { useSignedCall } from "../../../hooks/useSignedCall";
import { getRecovery } from "../../../lib/eldia/api";
import { addContactsCall, OWNER_RULE, removeCardCall } from "../../../lib/eldia/cards";
import {
  type Contact,
  contactKey,
  contactsFor,
  newContact,
  rememberContacts,
} from "../../../lib/guardian";

const WAITS = ["5 minutes", "1 day", "3 days", "7 days"] as const;
type Wait = (typeof WAITS)[number];
const WAIT_SECS: Record<Wait, bigint> = {
  "5 minutes": 300n,
  "1 day": 86_400n,
  "3 days": 259_200n,
  "7 days": 604_800n,
};

/** The three places a contact's name goes. A fixed list, so each input keeps its identity. */
const SLOTS = ["Contact 1", "Contact 2", "Contact 3"] as const;

const input =
  "w-full rounded-[8px] border border-line bg-card px-4 py-3 text-[14px] outline-none placeholder:text-faint focus:border-ink";

const waitLabel = (secs: number) =>
  secs < 3600 ? `${Math.round(secs / 60)} minutes` : `${Math.round(secs / 86_400)} day(s)`;

/**
 * Trusted contacts: who can move this account to a new device if this one is lost.
 *
 * The owner names three people, two of whom must agree, and a wait during which the owner sees a
 * warning on Home and can stop it. The rule goes on chain as one more context rule; the contacts'
 * keys are made here and handed over as links, exactly like cards.
 */
export default function ContactsPage() {
  const { account } = useCardAccount();
  const owner = useOwnerKey();
  const call = useSignedCall();
  const address = account?.address ?? "";
  const { data, refetch, isLoading } = useQuery({
    queryKey: ["eldia", "recovery", address],
    queryFn: async () => {
      const r = await getRecovery(address);
      return r.ok ? r.value : null;
    },
    enabled: !!address,
  });
  const [names, setNames] = useState(["", "", ""]);
  const [wait, setWait] = useState<Wait>("1 day");
  const [made, setMade] = useState<Contact[] | null>(null);
  const setup = data?.setup ?? null;

  const pockets = data?.pockets ?? [];
  const uncovered = pockets.filter((p) => !p.covered);

  /** The same contacts on each pocket: a pocket is its own account, so it needs its own rule. */
  const cover = async (rules: RecoveryRules, addresses: string[]) => {
    if (!owner) return false;
    for (const pocket of addresses) {
      const r = await call.run(addContactsCall(pocket, rules), pocket, OWNER_RULE, [owner]);
      if (!r.ok) return false;
    }
    return true;
  };

  const save = async () => {
    if (!account || !owner) return;
    const contacts = names.map((n) => newContact(n.trim()));
    const rules: RecoveryRules = {
      guardians: contacts.map((c) => contactKey(c.seed).publicKey),
      threshold: 2,
      delaySecs: WAIT_SECS[wait],
    };
    const r = await call.run(addContactsCall(account.address, rules), account.address, OWNER_RULE, [
      owner,
    ]);
    if (!r.ok) return;
    rememberContacts(account.address, contacts);
    setMade(contacts);
    await cover(
      rules,
      (account.pockets ?? []).map((p) => p.address),
    );
    void refetch();
  };

  const coverRest = async () => {
    if (!setup) return;
    await cover(
      {
        guardians: setup.guardians.map((g) => fromHex(g)),
        threshold: setup.threshold,
        delaySecs: BigInt(setup.delaySecs),
      },
      uncovered.map((p) => p.address),
    );
    void refetch();
  };

  const remove = async () => {
    if (!account || !owner || !setup) return;
    const r = await call.run(
      removeCardCall(account.address, setup.ruleId),
      account.address,
      OWNER_RULE,
      [owner],
    );
    if (r.ok) {
      for (const p of pockets) {
        if (p.ruleId === null) continue;
        await call.run(removeCardCall(p.address, p.ruleId), p.address, OWNER_RULE, [owner]);
      }
      rememberContacts(account.address, []);
      setMade(null);
      void refetch();
    }
  };

  // The names live on this device. Matched by key, so a contact list from elsewhere still reads.
  const known = contactsFor(address);
  const nameOf = (pub: string, i: number) =>
    known.find((c) => toHex(contactKey(c.seed).publicKey) === pub)?.name ?? `Contact ${i + 1}`;
  const linkFor = (pub: string) => known.find((c) => toHex(contactKey(c.seed).publicKey) === pub);

  const shown = made ?? (setup ? known : null);
  // Every reason the button would do nothing is a reason it is disabled and says so: a press that
  // returns early because the account has not loaded yet looks like a dead button.
  const problem = !account
    ? "Reading your account…"
    : names.some((n) => n.trim() === "")
      ? "Name all three"
      : !owner
        ? "No key on this device"
        : null;

  return (
    <div className="flex flex-1 flex-col pb-4">
      <SubHeader title="Trusted contacts" />
      <RecoveryAlert className="mb-4" />

      {isLoading ? (
        <p className="py-6 text-center text-[13px] text-muted">Reading your account…</p>
      ) : setup ? (
        <>
          <p className="mx-1 lg:mx-0 text-[13.5px] leading-snug text-muted">
            If you lose this device, {setup.threshold} of these {setup.guardians.length} people can
            move your account to a new one. It waits {waitLabel(setup.delaySecs)} first, and you can
            stop it from Home in that time. They cannot spend anything.
          </p>
          <div className="mt-4 rounded-card border border-line bg-card px-5 py-1">
            {setup.guardians.map((pub, i) => (
              <div
                key={pub}
                className={`flex items-center justify-between py-3.5 ${i ? "border-t border-line" : ""}`}
              >
                <span className="text-[14px] font-medium">{nameOf(pub, i)}</span>
                <span className="font-mono text-[11.5px] text-faint">
                  {pub.slice(0, 6)}…{pub.slice(-4)}
                </span>
              </div>
            ))}
          </div>
          {shown && shown.length > 0 ? (
            <div className="mt-5 grid gap-3">
              {setup.guardians.map((pub) => {
                const c = linkFor(pub);
                return c ? (
                  <ContactLink key={pub} link={{ account: address, seed: c.seed, name: c.name }} />
                ) : null;
              })}
            </div>
          ) : (
            <p className="mx-1 lg:mx-0 mt-3 text-[12px] text-faint">
              Their links were made on another device, so they are not shown here.
            </p>
          )}
          {pockets.length ? (
            <div className="mt-5 rounded-card border border-line bg-pill px-5 py-4">
              <div className="text-[13.5px] font-semibold">
                {uncovered.length === 0
                  ? pockets.length === 1
                    ? "Your card's own balance moves with your account"
                    : `All ${pockets.length} cards with their own balance move with your account`
                  : `${uncovered.length} ${uncovered.length === 1 ? "card's own balance is" : "cards' own balances are"} not covered yet`}
              </div>
              <p className="mt-1 text-[12.5px] leading-snug text-muted">
                {uncovered.length === 0
                  ? "The same people, the same wait. They agree once, and the money set aside for a card moves to the new device too."
                  : "Money set aside for a card is kept apart from your account. Add the same people to it, or it stays with the lost device."}
              </p>
              {uncovered.length ? (
                <Button
                  size="md"
                  block={false}
                  className="mt-3"
                  onClick={() => void coverRest()}
                  disabled={call.busy || !owner}
                >
                  {call.busy ? <PendingLabel status="confirming" /> : "Add the same people to it"}
                </Button>
              ) : null}
            </div>
          ) : null}
          {call.phase === "failed" && call.error ? (
            <TransactionStatus status="failed" detail={call.error} className="mt-4" />
          ) : null}
          <Button
            variant="outline"
            className="mt-6"
            onClick={remove}
            disabled={call.busy || !owner}
          >
            {call.busy ? <PendingLabel status="confirming" /> : "Remove trusted contacts"}
          </Button>
        </>
      ) : (
        <>
          <p className="mx-1 lg:mx-0 text-[13.5px] leading-snug text-muted">
            Name three people you trust. If you lose this device, two of them together can move your
            account to a new one, after a wait you choose. They cannot spend anything, and you can
            stop it while it waits.
          </p>
          {SLOTS.map((slot, i) => (
            <div key={slot} className="mt-3">
              <input
                className={input}
                value={names[i] ?? ""}
                maxLength={24}
                placeholder={slot}
                aria-label={slot}
                onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </div>
          ))}
          <div className="mx-1 lg:mx-0 mb-1.5 mt-5 text-[12.5px] font-medium text-muted">
            Wait before it finishes
          </div>
          <Segmented
            options={WAITS}
            value={wait}
            onChange={setWait}
            label="Wait"
            variant="period"
          />
          <div className="mx-1 lg:mx-0 mt-1 text-[11.5px] text-faint">
            5 minutes is for trying it out on testnet.
          </div>
          {call.phase === "failed" && call.error ? (
            <TransactionStatus status="failed" detail={call.error} className="mt-4" />
          ) : null}
          <Button className="mt-6" onClick={save} disabled={call.busy || problem !== null}>
            {call.phase === "signing" ? (
              <PendingLabel status="signing" />
            ) : call.phase === "confirming" ? (
              <PendingLabel status="confirming" />
            ) : (
              (problem ?? "Save trusted contacts")
            )}
          </Button>
        </>
      )}
    </div>
  );
}
