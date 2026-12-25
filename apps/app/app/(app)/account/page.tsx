"use client";

import { useEffect, useState } from "react";
import { Identicon } from "../../../components/account/Identicon";
import { LogoutSheet } from "../../../components/account/LogoutSheet";
import { Button, Toast } from "../../../components/ui";
import { useNav } from "../../../hooks/useNav";
import { useOwnerKey } from "../../../hooks/useOwnerKey";
import { useRedirectDesktopToHome } from "../../../hooks/useRedirectDesktopToHome";
import { useWallet } from "../../../hooks/useWallet";
import { useT } from "../../../providers/LanguageProvider";

const truncate = (address: string) => `${address.slice(0, 4)}...${address.slice(-4)}`;
const mobilePanel =
  "flex w-full items-center gap-3 rounded-card border border-line bg-card px-4 py-3.5 text-left " +
  "";

export default function AccountPage() {
  const nav = useNav();
  const t = useT();
  const { address, disconnect, walletName } = useWallet();
  const owner = useOwnerKey();
  const [toast, setToast] = useState<{ message: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const notify = (message: string) => setToast({ message });
  const redirecting = useRedirectDesktopToHome();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(timer);
  }, [toast]);

  if (redirecting || !address) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      notify("Address copied");
    } catch {
      notify("Could not copy address");
    }
  };

  const logout = async () => {
    setConfirming(false);
    await disconnect();
    nav.forward("/");
  };

  return (
    <div>
      <div className="stagger">
        <div className="pb-1.5 pt-3.5 text-center">
          <Identicon address={address} />
          <button
            type="button"
            onClick={copy}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[#EAEAEA] px-3 font-mono text-[13px] font-medium text-ink-2 transition-colors hover:bg-line"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="11" height="11" rx="2" />
              <path d="M5 15V5a2 2 0 0 1 2-2h10" />
            </svg>
            {truncate(address)}
          </button>
        </div>

        <section className="mt-5">
          <h2 className="ml-1 mb-2.5 text-sm font-medium text-muted">General</h2>
          <div>
            <button
              type="button"
              onClick={() => nav.forward("/transactions")}
              className={mobilePanel}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0"
                aria-hidden="true"
              >
                <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
              </svg>
              <span className="min-w-0 grow">
                <span className="block font-semibold">Activity</span>
                <span className="block text-[12.5px] text-muted">
                  Money in, money out, and what each card paid
                </span>
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                className="shrink-0 text-muted"
                aria-hidden="true"
              >
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          </div>
        </section>

        <section className="mt-5">
          <button type="button" onClick={() => nav.forward("/settings")} className={mobilePanel}>
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0"
              aria-hidden="true"
            >
              <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6" />
              <path d="M4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4" />
            </svg>
            <span className="min-w-0 grow">
              <span className="block font-semibold">{t("Settings")}</span>
              <span className="block text-[12.5px] text-muted">{t("Language")}</span>
            </span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              className="shrink-0 text-muted"
              aria-hidden="true"
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </section>

        <section className="mt-5">
          <h2 className="ml-1 mb-2.5 text-sm font-medium text-muted">Who owns this account</h2>
          <div className="rounded-card border border-line bg-card px-4 py-3.5 text-[12.5px] leading-snug text-muted">
            {owner?.kind === "wallet"
              ? `Your wallet${walletName ? ` (${walletName})` : ""} owns this account. Eldia never holds its key: the wallet is asked to sign each payment, card and change, and the same wallet opens this account in any browser.`
              : owner?.kind === "passkey"
                ? "Your passkey owns this account. It is kept by this device, or your keychain if it syncs, and opens this account on a new device too."
                : "The key that owns this account lives in this browser, and only here. Clearing this site's data loses it, and with it the account. On testnet that is a lost test balance; a passkey or your own wallet replaces this before real money."}
          </div>
        </section>

        <Button variant="outline" className="mt-4 text-neg!" onClick={() => setConfirming(true)}>
          Log out
        </Button>
      </div>

      <LogoutSheet open={confirming} onClose={() => setConfirming(false)} onConfirm={logout} />
      <Toast open={!!toast} message={toast?.message ?? ""} />
    </div>
  );
}
