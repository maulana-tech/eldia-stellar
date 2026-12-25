"use client";
import { useEffect, useState } from "react";
import { CardList } from "../../../components/cards/CardRow";
import { CardGrid, LimitsTable } from "../../../components/home/OverviewBlocks";
import { Button, Card, PageHeader, SectionHead } from "../../../components/ui";
import { useActivityEntries } from "../../../hooks/useActivityEntries";
import { useCardAccount } from "../../../hooks/useCardAccount";
import { useIsDesktop } from "../../../hooks/useIsDesktop";
import { useNav } from "../../../hooks/useNav";
import { useT } from "../../../providers/LanguageProvider";

/**
 * Every card this account has issued. Each one is a rule on the account, enforced by the card
 * policy on chain: the figures here are what that policy holds.
 *
 * A phone lists them. Desktop shows the Overview's tile per card and its table of limits; one or
 * the other is mounted, never both, so each card's name is in the page once.
 */
export default function CardsPage() {
  const t = useT();
  const nav = useNav();
  const isDesktop = useIsDesktop();
  const { account, loading, error } = useCardAccount();
  const cards = account?.cards ?? [];
  const newCard = (
    <Button size={isDesktop ? "sm" : "md"} block={false} onClick={() => nav.forward("/cards/new")}>
      {t("New card")}
    </Button>
  );
  return (
    <div className="stagger">
      <PageHeader
        title={t("Cards")}
        description={t("Spending from this account, on your terms")}
        className="mb-4"
        action={newCard}
      />
      {isDesktop && !(error && !account) ? (
        <DesktopCards cards={cards} loading={loading && !account} />
      ) : (
        <Card className="px-5 py-1">
          {error && !account ? (
            <div className="py-6 text-center text-[13px] text-muted">{error}</div>
          ) : (
            <CardList cards={cards} loading={loading} />
          )}
        </Card>
      )}
    </div>
  );
}

function DesktopCards({
  cards,
  loading,
}: {
  cards: NonNullable<ReturnType<typeof useCardAccount>["account"]>["cards"];
  loading: boolean;
}) {
  const t = useT();
  const { entries } = useActivityEntries();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div>
      <CardGrid
        cards={cards}
        entries={entries}
        loading={loading}
        now={now}
        empty={
          <div>
            <div className="text-[14px] font-semibold">{t("No cards yet")}</div>
            <div className="mt-1 text-[13px] text-muted">
              {t("A card spends from this account, only where and as much as you allow.")}
            </div>
          </div>
        }
      />
      {cards.length > 0 ? (
        <>
          <SectionHead title={t("Limits")} className="mt-8" />
          <div className="mt-3">
            <LimitsTable cards={cards} entries={entries} now={now} />
          </div>
        </>
      ) : null}
    </div>
  );
}
