import { keyFromSeed } from "@eldia/stellar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { rememberIssued } from "../../../lib/device";
import { agentDaily, agentReport } from "../../../lib/eldia/agents";
import type { ActivityEntry, IssuedCard, Merchant } from "../../../lib/eldia/api";
import { DesktopAgents } from "../DesktopAgents";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const API = `C${"B".repeat(55)}`;
const merchants: Merchant[] = [
  { name: "Data API", category: "software", settles: "usdc", address: API },
];
vi.mock("../../../hooks/useMerchants", async (orig) => ({
  ...(await orig<typeof import("../../../hooks/useMerchants")>()),
  useMerchants: () => merchants,
}));

const ACC = `C${"A".repeat(55)}`;
/** The key a seed of 32 ones makes, which is the seed this browser keeps below. */
const ONES_KEY = Array.from(keyFromSeed(new Uint8Array(32).fill(1)).publicKey, (b) =>
  b.toString(16).padStart(2, "0"),
).join("");
const card = (ruleId: number, name: string): IssuedCard => ({
  ruleId,
  name,
  frozen: false,
  validUntilLedger: null,
  cardKey: ONES_KEY,
  approvers: [],
  limits: { perTx: "0", period: "50000000", periodSecs: 86400, approvalAbove: "0" },
  merchants: [API],
  categories: [],
  spent: "0",
  available: "50000000",
  resetsAt: null,
  number: `000000000000${4000 + ruleId}`,
});
const cards = [card(3, "Research agent"), card(4, "Support bot")];
const now = Date.parse("2026-12-25T12:00:00Z");
const entries: ActivityEntry[] = [
  {
    id: "a",
    direction: "out",
    amount: "10000000",
    counterparty: API,
    counterpartyName: "Data API",
    txHash: "x",
    ledger: 10,
    at: "2026-12-25T10:00:00Z",
    card: { ruleId: 3, name: "Research agent" },
  },
];

function renderIt() {
  const r = agentReport(cards, merchants, entries, now);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <DesktopAgents
        report={r}
        daily={agentDaily(cards, merchants, entries, now, 7)}
        span="7 days"
        onSpan={() => {}}
        account={ACC}
        cards={cards}
        entries={entries}
        now={now}
        loading={false}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => localStorage.clear());

test("the dashboard reads the agent cards, today's spending and the service paid", () => {
  renderIt();
  expect(screen.getAllByText("Research agent").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Support bot").length).toBeGreaterThan(0);
  // Today and this week are both the one payment; the left figure is both cards' available added up.
  // A tile prints the figure and its unit apart, so the unit can sit smaller.
  expect(screen.getAllByText("1.00").length).toBeGreaterThanOrEqual(2);
  expect(screen.getByText("10.00")).toBeInTheDocument();
  expect(screen.getAllByText("Data API").length).toBeGreaterThan(0);
});

test("Copy is off for a card this browser did not issue, and copies the whole link for one it did", async () => {
  const { unmount } = renderIt();
  expect(screen.getByRole("button", { name: "Copy" })).toBeDisabled();
  unmount();

  rememberIssued(ACC, 3, new Uint8Array(32).fill(1));
  const user = userEvent.setup();
  const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  renderIt();
  // The link is the card key: shown masked, copied whole.
  expect(screen.queryByText(/0101010101/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "Copy" }));
  expect(write).toHaveBeenCalledWith(
    expect.stringMatching(
      new RegExp(`^CARD_LINK='.*/hold#${ACC}\\.3\\.(01){32}\\.Research%20agent' bun run`),
    ),
  );
});
