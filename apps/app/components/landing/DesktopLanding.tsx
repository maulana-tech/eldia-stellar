"use client";
import Image from "next/image";
import { type CSSProperties, useState } from "react";
import type { ConnectMode } from "../../lib/wallet";
import { CardArtwork } from "../card/CardArtwork";
import { Button, Toast } from "../ui";
import { FlushBadge } from "../ui/FlushBadge";
import { WalletChooser } from "./WalletChooser";

/** The same three beats as the phone's tour, side by side rather than one per swipe. */
export type Beat = { title: string; body: string };

const ACCENTS = ["#2f6bff", "#8b5cf6", "#0a7d3e"];

/** What the account does besides cards, each one working on testnet today. Draft copy. */
const FEATURES = [
  {
    title: "Your own Stellar wallet",
    body: "Open the account with Freighter, xBull or Lobstr. The wallet signs every payment, and Eldia never holds its key",
  },
  {
    title: "Swap",
    body: "USDC, XLM and EURC, from the account, at the price the network quotes",
  },
  {
    title: "Agents that pay per call",
    body: "An agent card pays for paid APIs one request at a time, only the ones you name, within its budget",
  },
  {
    title: "Cards with their own money",
    body: "Put an amount on a card, and it can never spend more than that, whatever its limit says",
  },
  {
    title: "Other chains",
    body: "USDC to and from Ethereum, Base and Arc, through Circle",
  },
  {
    title: "Trusted contacts",
    body: "Lose your device and the people you chose bring the account back, after a wait you can stop",
  },
  {
    title: "Get paid",
    body: "An amount and a note become a code anyone can pay, with a card or an account",
  },
  {
    title: "Cash out",
    body: "USDC to a bank account through a Stellar anchor, without your bank details reaching us",
  },
];

/** How to try it on testnet, start to finish. Draft copy. */
const START = [
  {
    title: "Open an account",
    body: "With a passkey on this device, or with your own Stellar wallet set to testnet",
  },
  {
    title: "Add test money",
    body: "Add money gets you test USDC in one tap. With a wallet, it also gets the wallet test XLM and USDC, then moves them in",
  },
  {
    title: "Issue a card",
    body: "Pick Family, AI agent or Staff, set its limit, and send its link. Every payment it makes is checked on the network",
  },
];

/** Three cards from one account, each with the rule that bounds it. Illustration, not data. */
const SAMPLE_CARDS = [
  { name: "Ibu", rule: "Health and food, 50 a week", left: "38.00", share: 0.24 },
  { name: "Agent", rule: "One provider, 5 a day", left: "3.00", share: 0.4 },
  { name: "Budi", rule: "Office, your approval over 50", left: "420.00", share: 0.16 },
];

/**
 * The landing on desktop: a page, not a phone screen in the middle of the window. The header, the
 * palette and the chamfered tiles are the dashboard's, so signing in does not change the look. The
 * phone keeps its swiped tour; both open the account through the same `onConnect`.
 */
export function DesktopLanding({
  beats,
  error,
  onConnect,
}: {
  beats: Beat[];
  error: string | null;
  onConnect: (mode?: ConnectMode) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="min-h-svh bg-bg">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between px-8">
          <span className="flex items-center gap-2">
            <Image
              src="/brand/eldia-mark.svg"
              alt=""
              aria-hidden
              width={28}
              height={28}
              unoptimized
              priority
            />
            <span className="text-[17px] font-semibold tracking-[-.02em] text-ink">Eldia</span>
          </span>
          <nav aria-label="Account" className="flex items-center gap-2">
            <a
              href="/recover"
              className="px-3 text-[13px] font-medium text-muted hover:text-ink hover:underline"
            >
              Lost your device?
            </a>
            <Button size="sm" block={false} variant="outline" onClick={() => onConnect("existing")}>
              I already have an account
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-8 pb-20 pt-16">
        <section className="grid grid-cols-[minmax(0,1fr)_minmax(0,480px)] items-center gap-16">
          <div>
            <span className="inline-flex h-7 items-center rounded-[8px] border border-line bg-card px-2.5 text-[12px] font-medium text-muted">
              Stellar testnet
            </span>
            <h1 className="mt-5 text-[52px] font-semibold leading-[1.04] tracking-[-.035em] text-ink">
              A USDC account that hands out cards
            </h1>
            <p className="mt-5 max-w-[520px] text-[17px] leading-relaxed text-muted">
              Each card is a set of rules the network itself enforces: who may spend, how much,
              where, and until when.
            </p>
            <div className="mt-8 flex items-center gap-3">
              <Button block={false} className="whitespace-nowrap" onClick={() => onConnect()}>
                Open account
              </Button>
              <Button
                block={false}
                variant="outline"
                className="whitespace-nowrap"
                onClick={() => setChoosing(true)}
              >
                Use my Stellar wallet
              </Button>
            </div>
            <p className="mt-3 text-[13px] text-muted">
              It lives on Stellar, and only you can spend from it.
            </p>
          </div>
          <Preview />
        </section>

        <section aria-label="How it works" className="mt-20 grid grid-cols-3 gap-3">
          {beats.map((b, i) => (
            <article
              key={b.title}
              className="stat-tile group"
              style={{ "--tile": ACCENTS[i % ACCENTS.length] } as CSSProperties}
            >
              <div className="px-6 pb-6 pt-6">
                <div className="flex items-center justify-between gap-3">
                  <FlushBadge className="-ml-6 py-1 pl-6 pr-4 text-[11px] font-medium tracking-[0.12em] text-white tabular-nums">
                    0{i + 1}
                  </FlushBadge>
                </div>
                <h2 className="mt-5 text-[17px] font-semibold leading-snug tracking-[-.01em] text-ink">
                  {b.title.replace("\n", " ")}
                </h2>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{b.body}.</p>
              </div>
            </article>
          ))}
        </section>

        <section aria-labelledby="features" className="mt-16">
          <h2 id="features" className="text-[22px] font-semibold tracking-[-.02em] text-ink">
            What else it does
          </h2>
          <div className="mt-5 grid grid-cols-4 gap-3">
            {FEATURES.map((f) => (
              <article key={f.title} className="rounded-card border border-line bg-card p-5">
                <h3 className="text-[15px] font-semibold leading-snug text-ink">{f.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{f.body}.</p>
              </article>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="start"
          className="mt-16 grid grid-cols-[minmax(0,320px)_minmax(0,1fr)] gap-10 rounded-card border border-line bg-card p-8"
        >
          <div>
            <h2 id="start" className="text-[22px] font-semibold tracking-[-.02em] text-ink">
              Start on testnet
            </h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
              Everything here runs on Stellar testnet. The money is test money, free, and the rules
              are checked the same way they would be with real USDC.
            </p>
            <div className="mt-5 flex gap-2">
              <Button size="sm" block={false} onClick={() => onConnect()}>
                Open account
              </Button>
              <Button size="sm" block={false} variant="outline" onClick={() => setChoosing(true)}>
                Use my Stellar wallet
              </Button>
            </div>
          </div>
          <ol className="grid grid-cols-3 gap-3">
            {START.map((step, i) => (
              <li key={step.title} className="rounded-card bg-pill p-5">
                <span className="grid size-7 place-items-center rounded-full bg-ink text-[12px] font-semibold text-white tabular-nums">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-[15px] font-semibold text-ink">{step.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{step.body}.</p>
              </li>
            ))}
          </ol>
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

/** What the account looks like once open: a card, the cards it gave out, and a refusal. */
function Preview() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      <div className="aspect-[1.586] w-full overflow-hidden rounded-card">
        <CardArtwork holder="Ibu" number="0000000000005058" detailsVisible={false} />
      </div>
      <div className="rounded-card border border-line bg-card">
        <div className="border-b border-line px-4 py-3 text-[14px] font-semibold text-ink">
          Your cards
        </div>
        <ul className="divide-y divide-line">
          {SAMPLE_CARDS.map((c) => (
            <li key={c.name} className="px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-medium text-ink">{c.name}</span>
                <span className="text-[13px] font-semibold tabular-nums text-ink">
                  {c.left} left
                </span>
              </div>
              <div className="mt-0.5 text-[12px] text-muted">{c.rule}</div>
              <div className="mt-2 h-1 rounded-full bg-pill">
                <div
                  className="h-1 rounded-full bg-ink"
                  style={{ width: `${Math.round(c.share * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center gap-3 rounded-card border border-line bg-card px-4 py-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-bad-soft text-bad">
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold text-ink">
            Refused at Toko Elektronik
          </span>
          <span className="block text-[12px] text-muted">
            Ibu&apos;s card pays for health and food only
          </span>
        </span>
        <span className="text-[12px] font-semibold text-bad">Held</span>
      </div>
    </div>
  );
}
