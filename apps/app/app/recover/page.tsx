"use client";
import { toHex } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { whenReady } from "../../components/recovery/RecoveryAlert";
import { Button, TransactionStatus } from "../../components/ui";
import { SubHeader } from "../../components/ui/SubHeader";
import { useWallet } from "../../hooks/useWallet";
import { createDeviceKey, loadOwnerKey } from "../../lib/device";
import { askRecovery, getRecovery, getRecoveryRequest, type KeyHex } from "../../lib/eldia/api";
import { refusalText } from "../../lib/eldia/cards";
import { setRecoveredAccount } from "../../lib/guardian";
import { createPasskey, passkeysAvailable, savePasskey } from "../../lib/passkey";
import { readJson, writeJson } from "../../lib/storage";

/** What a recovery in progress keeps on this device, so a reload or a day's wait loses nothing. */
type Progress = { account: string; finishId?: string };
const PROGRESS = "eldia.recovering.v1";

const input =
  "w-full rounded-[8px] border border-line bg-card px-4 py-3 font-mono text-[13px] outline-none placeholder:text-faint focus:border-ink";

/** This device's owner key as the chain names it, or null when it has none. */
function myKey(): KeyHex | null {
  const k = loadOwnerKey();
  return k ? { verifier: k.verifier, publicKey: toHex(k.publicKey) } : null;
}

const same = (a: KeyHex | null | undefined, b: KeyHex | null | undefined) =>
  !!a && !!b && a.verifier === b.verifier && a.publicKey === b.publicKey;

/**
 * Getting back into an account from a new device, with the owner's trusted contacts.
 *
 * Four stages, each read from the chain rather than remembered: ask the contacts to start, wait
 * out the delay the owner chose, ask them to finish, and sign in. This device makes its key first,
 * so every request names the key that will own the account afterwards.
 */
export default function RecoverPage() {
  const router = useRouter();
  const { connect } = useWallet();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  // Read after mount, never during render: the prerendered HTML has no storage to read.
  const [me, setMe] = useState<KeyHex | null>(null);
  const asking = useRef(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setProgress(readJson<Progress | null>(PROGRESS, null));
      setMe(myKey());
      setNow(Math.floor(Date.now() / 1000));
    });
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(t);
    };
  }, []);

  const save = (p: Progress | null) => {
    writeJson(PROGRESS, p);
    setProgress(p);
  };

  const account = progress?.account ?? null;
  const { data } = useQuery({
    queryKey: ["recover", account],
    queryFn: async () => {
      const r = await getRecovery(account ?? "");
      return r.ok ? r.value : null;
    },
    enabled: !!account,
    refetchInterval: 4_000,
  });
  const pending = data?.setup?.pending ?? null;
  const started = same(pending?.newOwner, me);
  const ready = started && pending !== null && now >= pending.readyAt;
  const waiting = data?.requests ?? [];
  const startRequest = waiting.find((r) => r.step === "start" && same(r.newOwner, me));

  const { data: finished } = useQuery({
    queryKey: ["recover-finish", progress?.finishId],
    queryFn: async () => {
      const r = await getRecoveryRequest(progress?.finishId ?? "");
      return r.ok ? r.value : null;
    },
    enabled: !!progress?.finishId,
    refetchInterval: 4_000,
  });

  // Once the wait is over, ask for the finish without another tap.
  useEffect(() => {
    if (!account || !ready || progress?.finishId || asking.current || !me) return;
    asking.current = true;
    void askRecovery(account, "finish", me).then((r) => {
      asking.current = false;
      if (r.ok) save({ account, finishId: r.value.id });
      else
        setError(
          r.message === "refused"
            ? refusalText({ source: "recovery_policy", code: r.code, detail: r.code })
            : r.message,
        );
    });
  });

  // Finished: this device owns the account now. Once, then on to Home; the progress is dropped
  // from storage only, since this screen is about to be left.
  const signingIn = useRef(false);
  useEffect(() => {
    if (finished?.status !== "sent" || !account || signingIn.current) return;
    signingIn.current = true;
    setRecoveredAccount(account);
    writeJson(PROGRESS, null);
    void connect().then(() => router.replace("/home"));
  }, [finished?.status, account, connect, router]);

  const begin = async () => {
    setError(null);
    const target = address.trim();
    if (!/^C[A-Z2-7]{55}$/.test(target)) {
      setError("That is not an account address. It starts with C and is 56 characters long.");
      return;
    }
    setBusy(true);
    const found = await getRecovery(target);
    if (!found.ok || !found.value.setup) {
      setBusy(false);
      setError("That account has no trusted contacts, so it cannot be recovered this way.");
      return;
    }
    // The key that will own the account. A device that already owns an account keeps it apart.
    let key = myKey();
    if (!key) {
      try {
        if (await passkeysAvailable()) {
          const p = await createPasskey();
          savePasskey(p);
        } else createDeviceKey();
      } catch {
        setBusy(false);
        setError("No key was made on this device.");
        return;
      }
      key = myKey();
      setMe(key);
    }
    if (!key) {
      setBusy(false);
      return;
    }
    const r = await askRecovery(target, "start", key);
    setBusy(false);
    if (!r.ok) {
      setError(
        r.message === "refused"
          ? refusalText({ source: "recovery_policy", code: r.code, detail: r.code })
          : r.message,
      );
      return;
    }
    save({ account: target });
  };

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-bg px-5 pb-10 pt-[52px]">
      <SubHeader title="Lost your device" />
      {!account ? (
        <>
          <p className="mx-1 lg:mx-0 text-[13.5px] leading-snug text-muted">
            If you named trusted contacts, two of them can move your account to this device. Ask one
            of them for your account address: it is on their trusted contact screen.
          </p>
          <input
            className={`${input} mt-4`}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="C…"
            aria-label="Account address"
            spellCheck={false}
            autoCapitalize="off"
          />
          {error ? <TransactionStatus status="failed" detail={error} className="mt-4" /> : null}
          <Button className="mt-6" onClick={begin} disabled={busy}>
            {busy ? "Asking…" : "Ask my trusted contacts"}
          </Button>
        </>
      ) : (
        <div className="grid gap-3">
          <Stage
            n={1}
            title="Your contacts agree to start"
            done={started}
            detail={
              started
                ? "Started."
                : startRequest
                  ? `${startRequest.signed.length} of ${startRequest.threshold} have agreed. Ask them to open their trusted contact link.`
                  : "Waiting for the request to reach them."
            }
          />
          <Stage
            n={2}
            title="The wait runs out"
            done={ready}
            detail={
              !started || !pending
                ? "The account owner chose how long. It starts once your contacts agree."
                : ready
                  ? "Over."
                  : `Until ${whenReady(pending.readyAt)}. If this was not you, the owner can stop it in that time.`
            }
          />
          <Stage
            n={3}
            title="Your contacts agree to finish"
            done={finished?.status === "sent"}
            detail={
              !ready
                ? "After the wait."
                : finished
                  ? `${finished.signed.length} of ${finished.threshold} have agreed.`
                  : "Asking them now."
            }
          />
          {error ? <TransactionStatus status="failed" detail={error} /> : null}
          <Button variant="outline" className="mt-4" onClick={() => save(null)}>
            Start over
          </Button>
        </div>
      )}
    </main>
  );
}

function Stage({
  n,
  title,
  detail,
  done,
}: {
  n: number;
  title: string;
  detail: string;
  done: boolean;
}) {
  return (
    <div className="flex gap-3 rounded-card border border-line bg-card px-4 py-3.5">
      <span
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold ${done ? "bg-ink text-white" : "bg-pill text-muted"}`}
      >
        {done ? "✓" : n}
      </span>
      <div className="min-w-0">
        <div className="text-[14px] font-semibold">{title}</div>
        <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{detail}</div>
      </div>
    </div>
  );
}
