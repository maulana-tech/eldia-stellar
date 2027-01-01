"use client";
/* eslint-disable @next/next/no-img-element -- a wallet's own icon, a data URL or its site's. */
import { useEffect, useState } from "react";
import { useIsDesktop } from "../../hooks/useIsDesktop";
import { type WalletChoice, walletChoices } from "../../lib/stellarWallet";
import { BottomSheet } from "../ui/BottomSheet";
import { Dialog } from "../ui/Dialog";

/**
 * Choosing the Stellar wallet that will own the account. Installed wallets first, each one press
 * away; the rest with a link to get them. A sheet on a phone, a dialog on desktop.
 */
export function WalletChooser({
  open,
  onClose,
  onChoose,
  toOwn = false,
}: {
  open: boolean;
  onClose: () => void;
  onChoose: (id: string) => void;
  /** Choosing the account's owner: only wallets that can sign for it are offered. */
  toOwn?: boolean;
}) {
  const isDesktop = useIsDesktop();
  const [list, setList] = useState<WalletChoice[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    walletChoices(toOwn)
      .then((l) => alive && setList(l))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [open, toOwn]);

  const installed = (list ?? []).filter((w) => w.available);
  const others = (list ?? []).filter((w) => !w.available);
  const body = (
    <div className="px-5 pb-5 pt-4">
      <h2 className="text-[17px] font-semibold">Use your Stellar wallet</h2>
      <p className="mt-1 text-[13px] leading-snug text-muted">
        Your wallet owns the account and signs for it. Eldia never holds its key, and the same
        wallet opens this account in any browser.
      </p>
      {failed ? (
        <p className="mt-4 text-[13px] text-neg">The wallets could not be loaded. Try again.</p>
      ) : list === null ? (
        <p className="mt-4 text-[13px] text-muted">Looking for wallets…</p>
      ) : (
        <>
          {installed.length ? (
            <ul className="mt-4 divide-y divide-line rounded-card border border-line bg-card">
              {installed.map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    onClick={() => onChoose(w.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left text-[14px] font-semibold transition-colors hover:bg-pill"
                  >
                    {/* biome-ignore lint/performance/noImgElement: the kit gives each wallet's icon as a data URL */}
                    <img
                      src={w.icon}
                      alt=""
                      width={28}
                      height={28}
                      className="size-7 rounded-[8px]"
                    />
                    <span className="grow">{w.name}</span>
                    <span className="text-[12px] font-medium text-muted">Connect</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-card border border-line bg-pill px-4 py-3 text-[13px] leading-snug text-muted">
              No Stellar wallet was found in this browser. Install one below, then come back.
            </p>
          )}
          {others.length ? (
            <>
              <div className="mx-1 mt-5 text-[12px] font-medium text-muted">Not installed</div>
              <ul className="mt-2 flex flex-wrap gap-2">
                {others.map((w) => (
                  <li key={w.id}>
                    <a
                      href={w.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-9 items-center gap-2 rounded-[8px] border border-line bg-card px-3 text-[13px] font-medium text-ink hover:bg-pill"
                    >
                      {/* biome-ignore lint/performance/noImgElement: the kit gives each wallet's icon as a data URL */}
                      <img
                        src={w.icon}
                        alt=""
                        width={18}
                        height={18}
                        className="size-[18px] rounded-[4px]"
                      />
                      {w.name}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </div>
  );

  return isDesktop ? (
    <Dialog open={open} onClose={onClose} label="Use your Stellar wallet">
      {body}
    </Dialog>
  ) : (
    <BottomSheet open={open} onClose={onClose} label="Use your Stellar wallet">
      {body}
    </BottomSheet>
  );
}
