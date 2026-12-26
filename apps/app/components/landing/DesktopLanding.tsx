"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { publicPath } from "../../lib/basePath";
import { LANDING_URL } from "../../lib/landingUrl";
import type { ConnectMode } from "../../lib/wallet";
import { CardArtwork } from "../card/CardArtwork";
import { Button, Toast } from "../ui";
import { WalletChooser } from "./WalletChooser";

/**
 * The way in on desktop: open an account, connect a wallet, or come back to one. Nothing else.
 * The story of the product is the landing's (`apps/landing`, at the same domain's `/` on Vercel),
 * and "What is Eldia?" opens it, so the two never tell it twice. The phone keeps its swiped tour;
 * both open the account through the same `onConnect`.
 */
export function DesktopLanding({
  error,
  onConnect,
}: {
  error: string | null;
  onConnect: (mode?: ConnectMode) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="flex min-h-svh flex-col bg-bg">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between px-8">
          <a href={LANDING_URL} className="flex items-center gap-2 no-underline">
            <Image
              src={publicPath("/brand/eldia-mark.svg")}
              alt=""
              aria-hidden
              width={28}
              height={28}
              unoptimized
              priority
            />
            <span className="text-[17px] font-semibold tracking-[-.02em] text-ink">Eldia</span>
          </a>
          <a
            href={LANDING_URL}
            className="px-3 text-[13px] font-medium text-muted hover:text-ink hover:underline"
          >
            What is Eldia?
          </a>
        </div>
      </header>

      <main className="grid flex-1 place-items-center px-8 py-16">
        <section className="w-full max-w-[400px]">
          <div aria-hidden="true" className="aspect-[1.586] w-full overflow-hidden rounded-card">
            <CardArtwork holder="Your name" number="0000000000005058" detailsVisible={false} />
          </div>
          <h1 className="mt-8 text-[28px] font-semibold tracking-[-.02em] text-ink">
            Open your account
          </h1>
          {/* Not "your passkey": a device without one falls back to a key kept in this browser,
              and the sentence has to be true on both. */}
          <p className="mt-2 text-[15px] leading-relaxed text-muted">
            It lives on Stellar, and only you can spend from it.
          </p>
          <div className="mt-7 flex flex-col gap-2.5">
            <Button onClick={() => onConnect()}>Open account</Button>
            <Button variant="outline" onClick={() => setChoosing(true)}>
              Use my Stellar wallet
            </Button>
            <Button variant="outline" onClick={() => onConnect("existing")}>
              I already have an account
            </Button>
          </div>
          <Link
            href="/recover"
            className="mt-4 block text-center text-[13.5px] font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Lost your device?
          </Link>
        </section>
      </main>
      <Toast open={!!error} message={error ?? ""} />
      <WalletChooser
        open={choosing}
        onClose={() => setChoosing(false)}
        onChoose={(id) => {
          setChoosing(false);
          onConnect({ wallet: id });
        }}
      />
    </div>
  );
}
