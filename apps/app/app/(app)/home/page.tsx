"use client";
import { useEffect, useState } from "react";
import { ActivityList } from "../../../components/activity/ActivityList";
import { CardFolderPanel } from "../../../components/card/CardFolderPanel";
import { KycSheet } from "../../../components/card/KycSheet";
import { Approvals } from "../../../components/cards/Approvals";
import { CardList } from "../../../components/cards/CardRow";
import { CardHero } from "../../../components/home/CardHero";
import { DesktopOverview } from "../../../components/home/DesktopOverview";
import { MoreSheet } from "../../../components/home/MoreSheet";
import { Notices } from "../../../components/home/Notices";
import { RecoveryAlert } from "../../../components/recovery/RecoveryAlert";
import {
  ActionPill,
  ActionRow,
  Button,
  Card,
  Skeleton,
  Toast,
  Wordmark,
} from "../../../components/ui";
import { useCardAccount } from "../../../hooks/useCardAccount";
import { useKycStart } from "../../../hooks/useKycStart";
import { useNav } from "../../../hooks/useNav";
import { useToast } from "../../../hooks/useToast";
import { useTransactions } from "../../../hooks/useTransactions";
import { useT } from "../../../providers/LanguageProvider";

function MobileHome() {
  const t = useT();
  const [moreOpen, setMoreOpen] = useState(false);
  const nav = useNav();
  const toast = useToast();
  const { loading: txLoading, items: transactions } = useTransactions();
  const { account, loading, refresh } = useCardAccount();
  const {
    verify,
    url: kycUrl,
    close: closeKyc,
    starting,
    error: kycError,
    clearError,
  } = useKycStart();

  // Didit answers through a webhook, never to the tab that opened it, so the card unlocks on the
  // way back rather than on a response.
  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  useEffect(() => {
    if (!kycError) return;
    const timer = setTimeout(clearError, 4000);
    return () => clearTimeout(timer);
  }, [kycError, clearError]);

  const needsVerification = account !== null && !account.kyc.verified;
  const empty = account !== null && BigInt(account.balance.units) === 0n;
  const cards = account?.cards ?? [];
  const preview = transactions.slice(0, 3);

  return (
    <div>
      {/* The landing's mark on top, so the phone app opens on the same name the site does. */}
      <div className="pt-1">
        <Wordmark size={24} />
      </div>
      <div className="stagger">
        {loading ? (
          <div className="py-[30px]">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-3 h-[46px] w-[210px] rounded-[8px]" />
          </div>
        ) : (
          <CardHero account={account} />
        )}

        {needsVerification ? (
          <Button className="mb-[22px]" onClick={verify} disabled={starting}>
            {starting ? t("Opening…") : t("Verify identity")}
          </Button>
        ) : (
          <ActionRow className="mb-[22px]">
            {/* Add money leads while there is nothing to spend; Send once there is. Send stays
                pressable when empty, because a faded button with no reason is a dead end: it
                says why and goes where the money comes from. */}
            <ActionPill
              primary={!empty}
              onClick={() => {
                if (empty) {
                  toast.show(t("Add money first."), { done: false });
                  nav.forward("/deposit");
                } else nav.forward("/send");
              }}
            >
              {t("Send")}
            </ActionPill>
            <ActionPill primary={empty} onClick={() => nav.forward("/deposit")}>
              {t("Add money")}
            </ActionPill>
            <ActionPill onClick={() => nav.forward("/cards/new")}>{t("New card")}</ActionPill>
            <ActionPill
              aria-label={t("More")}
              className="!w-11 !px-0"
              onClick={() => setMoreOpen(true)}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <circle cx="5" cy="12" r="1.6" />
                <circle cx="12" cy="12" r="1.6" />
                <circle cx="19" cy="12" r="1.6" />
              </svg>
            </ActionPill>
          </ActionRow>
        )}

        <RecoveryAlert className="mb-[22px]" />
        <Approvals className="mb-[22px]" />
        <Notices className="mb-[22px]" />

        <CardFolderPanel account={account} className="mb-[26px]" />

        <div className="mx-1 lg:mx-0 mb-2 flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-muted">{t("Cards")}</h2>
          {cards.length > 0 ? (
            <button
              type="button"
              onClick={() => nav.forward("/cards")}
              className="text-[13px] font-medium text-muted"
            >
              {t("See all")}
            </button>
          ) : null}
        </div>
        <Card className="mb-[22px] px-5 py-1">
          <CardList cards={cards.slice(0, 3)} loading={loading} />
        </Card>

        <h2 className="mx-1 mb-2 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
          {t("Transactions")}
        </h2>
        <Card className="px-5 pb-2 pt-1">
          <ActivityList
            items={preview}
            loading={txLoading}
            emptyTitle={t("No transactions yet")}
            emptyDescription={t(
              "Money in and out, and every card payment, shows here once it is on chain.",
            )}
          />
          {transactions.length > 3 && (
            <button
              type="button"
              onClick={() => nav.forward("/transactions")}
              className="mt-1.5 flex w-full items-center justify-center border-t border-line pb-[3px] pt-[13px] text-[13.5px] font-medium text-muted"
            >
              View all transactions
            </button>
          )}
        </Card>
      </div>

      <KycSheet
        open={!!kycUrl}
        url={kycUrl}
        verified={!!account?.kyc.verified}
        onClose={closeKyc}
        onPoll={refresh}
      />
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} onNavigate={nav.forward} />
      <Toast open={!!kycError} message={kycError ?? ""} />
    </div>
  );
}

/**
 * Which Overview renders is decided by CSS rather than by JavaScript: `useIsDesktop` is false on
 * the first client render, so a JS branch mounts the phone screen and then swaps it. Both trees are
 * in the DOM; every hook on them is Query-backed, so the second tree costs no second fetch.
 */
export default function HomePage() {
  return (
    <>
      <div data-testid="home-mobile" className="lg:hidden">
        <MobileHome />
      </div>
      <div data-testid="home-desktop" className="hidden lg:block">
        <DesktopOverview />
      </div>
    </>
  );
}
