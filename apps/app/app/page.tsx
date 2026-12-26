"use client";

import Image from "next/image";
import Link from "next/link";

import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { DesktopLanding } from "../components/landing/DesktopLanding";
import { WalletChooser } from "../components/landing/WalletChooser";
import { Button, CoinBadge, Toast } from "../components/ui";
import type { TokenSym } from "../components/ui/CoinBadge";
import { useIsDesktop } from "../hooks/useIsDesktop";
import { useWallet } from "../hooks/useWallet";
import { publicPath } from "../lib/basePath";
import { STORAGE } from "../lib/storage";
import type { ConnectMode } from "../lib/wallet";
import { USER_CLOSED_MODAL, WalletError } from "../lib/wallet-error";
import styles from "./Onboarding.module.css";

type TourScreen = {
  title: string;
  body: string;
  visual: ReactNode;
};

const ONBOARDING_DONE_KEY = STORAGE.onboardingDone;

/**
 * Three beats, in the order the product works: money in, cards out, the network enforcing them.
 * Draft copy, for Lana to choose.
 */
const TOUR: TourScreen[] = [
  {
    title: "Dollars that\nstay dollars",
    body: "Your account holds USDC on Stellar. Open it with a passkey or your own Stellar wallet",
    visual: <BalanceVisual />,
  },
  {
    title: "A card for each\nperson you trust",
    body: "Family, staff or an AI agent. Each card pays only where and as much as you allow",
    visual: <CardsVisual />,
  },
  {
    title: "The rules hold\nwithout you",
    body: "Every payment is checked on the network. A card cannot break its rules, whoever holds it",
    visual: <CardVisual />,
  },
];

export default function Landing() {
  const router = useRouter();
  const { connect, address, hydrated } = useWallet();
  const [mode, setMode] = useState<"tour" | "connect" | null>(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const isDesktop = useIsDesktop();

  // A returning user with a re-verified session skips onboarding entirely. The wallet is
  // hydrated (and verified) in WalletProvider, so we only react to it here. `replace`, not `push`,
  // keeps the landing out of history so Back from /home doesn't return to onboarding.
  useEffect(() => {
    if (hydrated && address) router.replace("/home");
  }, [hydrated, address, router]);

  useEffect(() => {
    if (!hydrated || address) return;
    let nextMode: "tour" | "connect" = "tour";
    try {
      nextMode = window.localStorage.getItem(ONBOARDING_DONE_KEY) === "1" ? "connect" : "tour";
    } catch {
      nextMode = "tour";
    }
    const id = window.setTimeout(() => setMode(nextMode), 0);
    return () => window.clearTimeout(id);
  }, [hydrated, address]);

  // Auto-dismiss the connect-error toast so it doesn't linger.
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(id);
  }, [error]);

  // Keep `/` as a splash/router while WalletProvider re-verifies a saved session.
  if (!hydrated || address || mode === null) return <SplashScreen />;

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

  const finishOnboarding = () => {
    try {
      window.localStorage.setItem(ONBOARDING_DONE_KEY, "1");
    } catch {
      /* storage can be unavailable; still let the user continue */
    }
    setMode("connect");
  };

  // A window wide enough for the dashboard gets the way in alone, not the phone's swiped tour:
  // the story is the landing's, which it links to.
  if (isDesktop) return <DesktopLanding error={error} onConnect={onConnect} />;

  if (mode === "connect") {
    return <ConnectScreen error={error} onBack={() => setMode("tour")} onConnect={onConnect} />;
  }

  const last = step === TOUR.length - 1;
  const t = TOUR[step];

  return (
    <main className={`${styles.screen} ${styles.tourScreen}`}>
      <div className={styles.onboardingPanel}>
        <header className={styles.tourHeader}>
          {step > 0 ? (
            <button
              type="button"
              aria-label="Back"
              onClick={() => setStep(step - 1)}
              className={styles.backButton}
            >
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
              >
                <path d="M15 6l-6 6 6 6" />
              </svg>
            </button>
          ) : (
            <span aria-hidden="true" className={styles.headerSpacer} />
          )}
          <BrandMark compact />
          <button type="button" className={styles.skipButton} onClick={finishOnboarding}>
            Skip
          </button>
        </header>

        <section className={styles.tourBody}>
          <div key={step} className={styles.visualStage}>
            {t.visual}
          </div>
          <div className={styles.tourCopy}>
            <h1 className={styles.tourTitle}>{t.title}</h1>
            <p className={styles.tourText}>{t.body}</p>
            <Stepper current={step} total={TOUR.length + 1} />
          </div>
        </section>

        <div className={styles.ctaStack}>
          <Button
            onClick={() => {
              if (!last) {
                setStep(step + 1);
                return;
              }
              finishOnboarding();
            }}
          >
            {last ? "Continue" : "Next"}
          </Button>
        </div>
        <Toast open={!!error} message={error ?? ""} />
      </div>
    </main>
  );
}

function SplashScreen() {
  return (
    <main className={`${styles.screen} ${styles.splashScreen}`} aria-label="Loading Eldia">
      <BrandMark />
      <span className={styles.splashPulse} aria-hidden="true" />
    </main>
  );
}

function ConnectScreen({
  error,
  onBack,
  onConnect,
}: {
  error: string | null;
  onBack: () => void;
  onConnect: (mode?: ConnectMode) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  return (
    <main className={`${styles.screen} ${styles.tourScreen} ${styles.connectScreen}`}>
      <div className={styles.onboardingPanel}>
        <header className={styles.tourHeader}>
          <button type="button" aria-label="Back" onClick={onBack} className={styles.backButton}>
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          {/* No mark here: the step's own picture is the mark, and two of them read as a stutter. */}
          <span aria-hidden="true" className={styles.headerSpacer} />
        </header>

        <section className={styles.tourBody}>
          <div
            key="connect-wallet"
            className={`${styles.visualStage} ${styles.connectVisualStage}`}
          >
            <BrandMark />
          </div>
          <div className={styles.tourCopy}>
            <h1>Open your account</h1>
            {/* Not "your passkey": a device without one falls back to a key kept in this browser,
                and the sentence has to be true on both. */}
            <p>It lives on Stellar, and only you can spend from it.</p>
            <Stepper current={3} total={TOUR.length + 1} />
          </div>
        </section>
        <div className={styles.ctaStack}>
          <Button onClick={() => onConnect()}>Open account</Button>
          <Button variant="outline" onClick={() => setChoosing(true)}>
            Use my Stellar wallet
          </Button>
          <Button variant="outline" onClick={() => onConnect("existing")}>
            I already have an account
          </Button>
          <Link
            href="/recover"
            className="mt-1 text-center text-[13.5px] font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Lost your device?
          </Link>
        </div>
        <Toast open={!!error} message={error ?? ""} />
      </div>
      <WalletChooser
        open={choosing}
        onClose={() => setChoosing(false)}
        onChoose={(id) => {
          setChoosing(false);
          onConnect({ wallet: id });
        }}
      />
    </main>
  );
}

function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`${styles.brand} ${compact ? styles.brandCompact : ""}`}>
      <Image
        src={publicPath("/brand/eldia-mark.svg")}
        alt=""
        aria-hidden
        width={44}
        height={44}
        unoptimized
        priority
        className={styles.brandMark}
      />
      <span className={styles.brandWord}>Eldia</span>
    </div>
  );
}

function Stepper({ current, total }: { current: number; total: number }) {
  return (
    // A step indicator is a progress bar, not a group of controls, which is
    // both the honest role and the one that carries the numbers.
    <div
      className={styles.stepper}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={current + 1}
      aria-label={`Onboarding step ${current + 1} of ${total}`}
    >
      {Array.from({ length: total }).map((_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length literal array, the index is the identity
        <span key={i} className={i === current ? styles.stepActive : ""} />
      ))}
    </div>
  );
}

/** The balance, in the one currency the account holds. */
function BalanceVisual() {
  return (
    <div className={styles.assetStack} aria-hidden="true">
      <AssetRow
        asset="USDC"
        chain="Your account, on Stellar"
        value="250.00"
        token="USDC"
        highlight
      />
    </div>
  );
}

/** Three cards from one account, each named with the rule that bounds it. */
function CardsVisual() {
  return (
    <div className={styles.assetStack} aria-hidden="true">
      <AssetRow asset="Ibu" chain="Health and food, 50 a week" value="38.00" token="USDC" />
      <AssetRow asset="Agent" chain="One provider, 5 a day" value="3.00" token="USDC" highlight />
      <AssetRow asset="Budi" chain="Office, your approval over 50" value="420.00" token="USDC" />
    </div>
  );
}

/** Home as it renders, and a payment the card's rules refused. */
function CardVisual() {
  return (
    <div className={styles.agentPanel} aria-hidden="true">
      <div className={styles.phoneMock}>
        <div className={styles.phoneIsland} />
        <div className={styles.phoneContent}>
          <div className={styles.homeHeroMini}>
            <span>Balance</span>
            <b>250.00 USDC</b>
            <em>3 cards</em>
          </div>
          <div className={styles.homeButtonMini}>Send</div>
          <span className={styles.homeSectionMini}>Your card</span>
          <div className={styles.cardMini}>
            <span className={styles.cardMiniChip} />
            <b>Eldia</b>
            <em>0000 0000 0000 5058</em>
          </div>
        </div>
      </div>
      <div className={styles.safeExitCard}>
        <span className={styles.safeExitIcon}>
          <svg
            aria-hidden="true"
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </span>
        <div className={styles.safeExitText}>
          <strong>Refused at Toko Elektronik</strong>
          <span>Ibu&apos;s card pays for health and food only</span>
        </div>
        <b>Held</b>
      </div>
    </div>
  );
}

function AssetRow({
  asset,
  chain,
  value,
  token,
  highlight = false,
  loading = false,
}: {
  asset: string;
  /** The second line. */
  chain: string;
  value: string;
  token: TokenSym;
  highlight?: boolean;
  loading?: boolean;
}) {
  return (
    <div className={`${styles.assetRow} ${highlight ? styles.assetRowActive : ""}`}>
      {loading ? (
        <span className={styles.tokenSkeleton} />
      ) : (
        <CoinBadge token={token} size={44} className={styles.tokenLogo} />
      )}
      {loading ? (
        <>
          <span className={`${styles.assetText} ${styles.assetSkeletonText}`}>
            <i />
            <i />
          </span>
          <span className={`${styles.assetValue} ${styles.assetSkeletonValue}`}>
            <i />
            <i />
          </span>
        </>
      ) : (
        <>
          <span className={styles.assetText}>
            <strong>{asset}</strong>
            <span className={styles.assetChain}>{chain}</span>
          </span>
          <span className={styles.assetValue}>
            <b>{value}</b>
          </span>
        </>
      )}
    </div>
  );
}
