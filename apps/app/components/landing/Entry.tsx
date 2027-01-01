"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { publicPath } from "../../lib/basePath";
import { LANDING_URL } from "../../lib/landingUrl";
import type { ConnectMode } from "../../lib/wallet";
import { Button, Toast, Wordmark } from "../ui";
import { WalletChooser } from "./WalletChooser";

/**
 * The app's way in, on every size: open an account, connect a wallet, or come back to one. Nothing
 * else. The product's story is the landing's (`apps/landing`, the same domain's `/` on Vercel), and
 * "What is Eldia?" opens it, so the two never tell it twice. The picture is the landing's own hero,
 * the card over the sky, so stepping from the site into the app reads as one place.
 */
export function Entry({
  error,
  onConnect,
}: {
  error: string | null;
  onConnect: (mode?: ConnectMode) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="grid min-h-svh bg-card lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* The sky: on a phone a picture at the top, on a desktop the whole left half. */}
      <div className="relative h-[42svh] min-h-[260px] overflow-hidden bg-[#a9cfee] lg:sticky lg:top-0 lg:h-svh">
        <Image
          src={publicPath("/brand/hero-sky.webp")}
          alt=""
          aria-hidden
          fill
          priority
          unoptimized
          sizes="(min-width: 1024px) 55vw, 100vw"
          className="object-cover object-[50%_45%]"
        />
        <header className="absolute inset-x-0 top-0 flex h-16 items-center justify-between px-5 lg:px-10">
          <a href={LANDING_URL} className="no-underline" aria-label="Eldia">
            <Wordmark size={26} />
          </a>
          <a
            href={LANDING_URL}
            className="rounded-[8px] bg-white/70 px-3 py-1.5 text-[13px] font-medium text-ink no-underline hover:bg-white lg:hidden"
          >
            What is Eldia?
          </a>
        </header>
      </div>

      <main className="flex flex-col px-6 pt-8 pb-10 lg:px-16 lg:py-0">
        <div className="hidden h-16 items-center justify-end lg:flex">
          <a
            href={LANDING_URL}
            className="text-[13.5px] font-medium text-muted hover:text-ink hover:underline"
          >
            What is Eldia?
          </a>
        </div>
        <section className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center lg:pb-16">
          <h1 className="text-[40px] font-light leading-[1.02] tracking-[-0.035em] text-ink lg:text-[56px]">
            Open your account
          </h1>
          {/* Not "your passkey": a device without one falls back to a key kept in this browser,
              and the sentence has to be true on both. */}
          <p className="mt-4 text-[15.5px] leading-relaxed text-muted">
            It lives on Stellar, and only you can spend from it. Then give out cards that pay only
            where, and as much as, you allow.
          </p>
          <div className="mt-8 flex flex-col gap-2.5">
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
            className="mt-5 block text-center text-[13.5px] font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Lost your device?
          </Link>
          <p className="mt-auto pt-10 text-center text-[12px] text-faint lg:mt-10 lg:pt-0">
            On Stellar testnet. The USDC here is test money.
          </p>
        </section>
      </main>
      <Toast open={!!error} message={error ?? ""} />
      <WalletChooser
        toOwn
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
