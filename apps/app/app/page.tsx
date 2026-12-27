"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Entry } from "../components/landing/Entry";
import { Wordmark } from "../components/ui";
import { useWallet } from "../hooks/useWallet";
import type { ConnectMode } from "../lib/wallet";
import { USER_CLOSED_MODAL, WalletError } from "../lib/wallet-error";

/**
 * `/`: the way in. A returning user with a session goes straight to Home; anyone else gets the
 * one sign-in screen, the same on a phone and a desktop. The product's story is the landing's.
 */
export default function Landing() {
  const router = useRouter();
  const { connect, address, hydrated } = useWallet();
  const [error, setError] = useState<string | null>(null);

  // The wallet is hydrated (and verified) in WalletProvider, so we only react to it here.
  // `replace`, not `push`, keeps this screen out of history so Back from /home doesn't return.
  useEffect(() => {
    if (hydrated && address) router.replace("/home");
  }, [hydrated, address, router]);

  // Auto-dismiss the connect-error toast so it doesn't linger.
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(id);
  }, [error]);

  // A splash while WalletProvider re-verifies a saved session.
  if (!hydrated || address) return <SplashScreen />;

  async function onConnect(mode: ConnectMode = "new") {
    setError(null);
    try {
      await connect(mode);
      router.replace("/home");
    } catch (e) {
      // Closing the passkey prompt is a choice, not a failure, so stay quiet.
      if (e instanceof WalletError && e.code === USER_CLOSED_MODAL) return;
      if (e instanceof DOMException && e.name === "NotAllowedError") return;
      setError(e instanceof Error ? e.message : "Could not open your account. Please try again.");
    }
  }

  return <Entry error={error} onConnect={onConnect} />;
}

function SplashScreen() {
  return (
    <main className="grid min-h-svh place-items-center bg-bg" aria-label="Loading Eldia">
      <Wordmark size={32} className="animate-pulse motion-reduce:animate-none" />
    </main>
  );
}
