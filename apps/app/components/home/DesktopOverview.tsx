"use client";
import { formatUsdc } from "@eldia/stellar";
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
import { CardFolderPanel } from "../card/CardFolderPanel";
import { KycSheet } from "../card/KycSheet";
import { Approvals } from "../cards/Approvals";
import { ActivityDrawer } from "../desktop/ActivityDrawer";
import { ReceiveDrawer } from "../desktop/ReceiveDrawer";
import { RecoveryAlert } from "../recovery/RecoveryAlert";
import { Button, PageHeader, Panel, PanelAction, SectionHead, StatStrip } from "../ui";
import { Notices } from "./Notices";
import { CardGrid, LimitsTable, PayeeList, PaymentsTable } from "./OverviewBlocks";

/**
 * The desktop Overview, laid out as a dashboard: the title and the actions, four figure tiles, a
 * tile per card with its latest payments, a table of each card's limit, a table of recent payments,
 * then three panels (alerts, who the cards paid most, the account's own card). Every figure comes
 * from the hooks the phone uses; only the arrangement is desktop's own.
 */
export function DesktopOverview() {
  const nav = useNav();
  const toast = useToast();
  const { panel, open, close } = usePanel();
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
      {starting ? "Opening…" : "Verify identity"}
    </Button>
  ) : (
    <>
      <Button
        size="sm"
        block={false}
        variant={empty ? "outline" : "ink"}
        onClick={() => {
          if (empty) {
            toast.show("Add money first.", { done: false });
            open("deposit");
          } else nav.forward("/send");
        }}
      >
        Send
      </Button>
      <Button
        size="sm"
        block={false}
        variant={empty ? "ink" : "outline"}
        onClick={() => open("deposit")}
      >
        Add money
      </Button>
      <Button size="sm" block={false} variant="outline" onClick={() => nav.forward("/swap")}>
        Swap
      </Button>
      <Button size="sm" block={false} variant="outline" onClick={() => nav.forward("/request")}>
        Get paid
      </Button>
      <Button size="sm" block={false} variant="outline" onClick={() => nav.forward("/cards/new")}>
        New card
      </Button>
    </>
  );

  return (
    <>
      <div className="stagger">
        <PageHeader
          title="Overview"
          description="Your balance, the cards spending from it, and what they have spent."
          action={actions}
          className="pb-4"
        />

        <StatStrip
          loading={!known && loading}
          stats={[
            {
              label: "Balance",
              value: known ? `${formatUsdc(BigInt(account.balance.units))} USDC` : null,
              hint: (known && otherHoldings(account)) || "In your account, on Stellar",
            },
            {
              label: "Cards",
              value: known ? String(live.length) : null,
              hint:
                known && cards.length > live.length
                  ? `${cards.length - live.length} frozen`
                  : "Spending from this account",
            },
            {
              label: "Spent by cards",
              value: known ? `${formatUsdc(spent)} USDC` : null,
              hint: "In each card's current period",
              bars: cards.map((c) => ({ label: c.name, share: spentShare(c) })),
            },
            {
              label: "Left on cards",
              value: known ? `${formatUsdc(left)} USDC` : null,
              hint: "Before their limits stop them",
            },
          ]}
        />

        <RecoveryAlert className="mt-3" />
        <Approvals panel className="mt-3" />

        <SectionHead
          title="Cards"
          sub="Each card, what it spent and its latest payments"
          href="/cards"
          link="All cards"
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
                  <div className="text-[14px] font-semibold">No cards yet</div>
                  <div className="mt-1 text-[13px] text-muted">
                    A card spends from this account, only where and as much as you allow.
                  </div>
                </div>
                <Button
                  size="sm"
                  block={false}
                  variant="outline"
                  onClick={() => nav.forward("/cards/new")}
                >
                  New card
                </Button>
              </div>
            }
          />
        </div>

        {cards.length > 0 ? (
          <>
            <SectionHead title="Limits" href="/cards" link="Open cards" className="mt-8" />
            <div className="mt-3">
              <LimitsTable cards={cards} entries={entries} now={now} />
            </div>
          </>
        ) : null}

        {/* Who the cards paid and the account's own card, side by side above the payments. */}
        <div className="mt-8 grid items-start gap-4 lg:grid-cols-3">
          <Panel
            className="lg:col-span-2"
            eyebrow="Paid most"
            sub="Who the cards paid this week"
            action={<PanelAction href="/reports">Report</PanelAction>}
          >
            <PayeeList payees={payees} />
          </Panel>
          {/* No panel around it: the card artwork is its own surface, and a box around a card read
              as a frame. The title sits where a panel's would, so the row still lines up. */}
          <section className="min-w-0">
            <div className="px-1 py-3">
              <h2 className="text-[14px] font-semibold">Your card</h2>
              <p className="mt-0.5 text-[12px] text-muted">
                The account&apos;s own card. The eye shows the full number.
              </p>
            </div>
            <div className="pt-1">
              <CardFolderPanel account={account} />
            </div>
          </section>
        </div>

        <SectionHead
          title="Recent payments"
          href="/home?panel=activity"
          link="All activity"
          className="mt-8"
        />
        <div className="mt-3">
          <PaymentsTable entries={entries} now={now} loading={entriesLoading} />
        </div>

        <div className="mt-8">
          <Notices panel />
        </div>
      </div>

      <ReceiveDrawer open={panel === "deposit"} onClose={close} />
      <ActivityDrawer open={panel === "activity"} onClose={close} />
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
