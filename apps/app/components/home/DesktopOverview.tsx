"use client";
import { formatUsdc } from "@eldia/stellar";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useActivityEntries } from "../../hooks/useActivityEntries";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useKycStart } from "../../hooks/useKycStart";
import { useNav } from "../../hooks/useNav";
import { usePanel } from "../../hooks/usePanel";
import { useToast } from "../../hooks/useToast";
import { otherHoldings } from "../../lib/eldia/amount";
import { spendable } from "../../lib/eldia/api";
import { topPayees } from "../../lib/eldia/overview";
import { spentShare } from "../../lib/eldia/rules";
import { useT } from "../../providers/LanguageProvider";
import { CardFolderPanel } from "../card/CardFolderPanel";
import { KycSheet } from "../card/KycSheet";
import { Approvals } from "../cards/Approvals";
import { ReceiveDrawer } from "../desktop/ReceiveDrawer";
import { RecoveryAlert } from "../recovery/RecoveryAlert";
import { Button, PageHeader, Panel, PanelAction, SectionHead, StatStrip } from "../ui";
import { CardGrid, LimitsTable, PayeeList, PaymentsTable } from "./OverviewBlocks";

/**
 * The desktop Overview, laid out as a dashboard: the title and the actions, four figure tiles, a
 * tile per card with its latest payments, a table of each card's limit, a table of recent payments,
 * then three panels (alerts, who the cards paid most, the account's own card). Every figure comes
 * from the hooks the phone uses; only the arrangement is desktop's own.
 */
export function DesktopOverview() {
  const t = useT();
  const nav = useNav();
  const toast = useToast();
  const { panel, open, close } = usePanel();
  const router = useRouter();
  const legacy = useSearchParams().get("panel");
  // Activity was a drawer here; it is Portfolio's Payments now, so an old link still lands on it.
  useEffect(() => {
    if (legacy === "activity") router.replace("/portfolio?history=payments");
  }, [legacy, router]);
  const { account, loading, refresh } = useCardAccount();
  const { verify, url: kycUrl, close: closeKyc, starting } = useKycStart();

  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const needsVerification = account !== null && !account.kyc.verified;
  const empty = account !== null && BigInt(account.balance.units) === 0n;
  const cards = account?.cards ?? [];
  const live = cards.filter((c) => !c.frozen);
  const spent = cards.reduce((sum, c) => sum + BigInt(c.spent), 0n);
  const left = cards.reduce((sum, c) => sum + spendable(c), 0n);
  const known = account !== null;

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);
  const { loading: entriesLoading, entries } = useActivityEntries();
  const payees = topPayees(entries);

  const actions = needsVerification ? (
    <Button size="sm" block={false} onClick={verify} disabled={starting}>
      {starting ? t("Opening…") : t("Verify identity")}
    </Button>
  ) : (
    <>
      <Button
        size="sm"
        block={false}
        variant={empty ? "outline" : "ink"}
        onClick={() => {
          if (empty) {
            toast.show(t("Add money first."), { done: false });
            open("deposit");
          } else nav.forward("/send");
        }}
      >
        {t("Send")}
      </Button>
      <Button
        size="sm"
        block={false}
        variant={empty ? "ink" : "outline"}
        onClick={() => open("deposit")}
      >
        {t("Add money")}
      </Button>
      <Button size="sm" block={false} variant="outline" onClick={() => nav.forward("/swap")}>
        {t("Swap")}
      </Button>
      <Button size="sm" block={false} variant="outline" onClick={() => nav.forward("/request")}>
        {t("Get paid")}
      </Button>
      <Button size="sm" block={false} variant="outline" onClick={() => nav.forward("/cards/new")}>
        {t("New card")}
      </Button>
    </>
  );

  return (
    <>
      <div className="stagger">
        <PageHeader
          title={t("Overview")}
          description={t("Your balance, the cards spending from it, and what they have spent.")}
          action={actions}
          className="pb-4"
        />

        <StatStrip
          loading={!known && loading}
          stats={[
            {
              label: t("Balance"),
              value: known ? `${formatUsdc(BigInt(account.balance.units))} USDC` : null,
              hint: (known && otherHoldings(account)) || t("In your account, on Stellar"),
            },
            {
              label: t("Cards"),
              value: known ? String(live.length) : null,
              hint:
                known && cards.length > live.length
                  ? t("{n} frozen", { n: cards.length - live.length })
                  : t("Spending from this account"),
            },
            {
              label: t("Spent by cards"),
              value: known ? `${formatUsdc(spent)} USDC` : null,
              hint: t("In each card's current period"),
              bars: cards.map((c) => ({ label: c.name, share: spentShare(c) })),
            },
            {
              label: t("Left on cards"),
              value: known ? `${formatUsdc(left)} USDC` : null,
              hint: t("Before their limits stop them"),
            },
          ]}
        />

        <RecoveryAlert className="mt-3" />
        <Approvals panel className="mt-3" />

        <SectionHead
          title={t("Cards")}
          sub={t("Each card, what it spent and its latest payments")}
          href="/cards"
          link={t("All cards")}
          className="mt-8"
        />
        <div className="mt-3">
          <CardGrid
            cards={cards}
            entries={entries}
            loading={loading && !known}
            now={now}
            empty={
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-[14px] font-semibold">{t("No cards yet")}</div>
                  <div className="mt-1 text-[13px] text-muted">
                    {t("A card spends from this account, only where and as much as you allow.")}
                  </div>
                </div>
                <Button
                  size="sm"
                  block={false}
                  variant="outline"
                  onClick={() => nav.forward("/cards/new")}
                >
                  {t("New card")}
                </Button>
              </div>
            }
          />
        </div>

        {cards.length > 0 ? (
          <>
            <SectionHead
              title={t("Limits")}
              href="/cards"
              link={t("Open cards")}
              className="mt-8"
            />
            <div className="mt-3">
              <LimitsTable cards={cards} entries={entries} now={now} />
            </div>
          </>
        ) : null}

        {/* The account's own card on the left, larger, and who the cards paid beside it, above the
            payments. The card has no panel and no title: the artwork says what it is. */}
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-5">
          <section aria-label="Your card" className="min-w-0 lg:col-span-2">
            <CardFolderPanel account={account} size="large" />
          </section>
          <Panel
            className="lg:col-span-3"
            eyebrow={t("Paid most")}
            sub={t("Who the cards paid this week")}
            action={<PanelAction href="/reports">{t("Report")}</PanelAction>}
          >
            <PayeeList payees={payees} />
          </Panel>
        </div>

        <SectionHead
          title={t("Recent payments")}
          href="/portfolio?history=payments"
          link={t("All activity")}
          className="mt-8"
        />
        <div className="mt-3">
          <PaymentsTable entries={entries} now={now} loading={entriesLoading} />
        </div>
      </div>

      <ReceiveDrawer open={panel === "deposit"} onClose={close} />
      <KycSheet
        open={!!kycUrl}
        url={kycUrl}
        verified={!!account?.kyc.verified}
        onClose={closeKyc}
        onPoll={refresh}
      />
    </>
  );
}
