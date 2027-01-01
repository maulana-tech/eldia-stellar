import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toItem } from "../../../../hooks/useTransactions";
import type { ActivityEntry } from "../../../../lib/eldia/api";
import TransactionsPage from "../page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }));

const transactions = vi.fn();
vi.mock("../../../../hooks/useTransactions", async (orig) => ({
  ...(await orig<typeof import("../../../../hooks/useTransactions")>()),
  useTransactions: () => transactions(),
}));

const SHOP = "CCLYAHXFUHH2FQGZDZKHZDRX7G2DZ2R2C7G6L2BXLZR2GJS76OHIZMOW";
const ME = "CCW4CNCRINTSNHWI7AI6NH525Q3GNCHJEGJPBZ2KUCBSZDGHSNJV5HY6";
const NOW = Date.parse("2026-12-23T12:00:00Z");

const entry = (over: Partial<ActivityEntry>): ActivityEntry => ({
  id: "e",
  direction: "out",
  amount: "40000000",
  counterparty: SHOP,
  counterpartyName: "Green Cross Pharmacy",
  txHash: "abc",
  ledger: 1,
  at: "2026-12-23T11:00:00Z",
  card: null,
  ...over,
});

/** Built by the real mapper, so the wording under test is the wording the screen gets. */
const ROWS = [
  toItem(entry({ id: "a", card: { ruleId: 1, name: "Mom" }, txHash: "tx-card" }), 0, NOW),
  toItem(
    entry({
      id: "b",
      direction: "in",
      counterparty: ME,
      counterpartyName: null,
      amount: "200000000",
      txHash: "tx-in",
    }),
    1,
    NOW,
  ),
];

beforeEach(() => {
  transactions.mockReturnValue({ loading: false, items: ROWS });
});

test("the mapper names the shop, the card that paid, and the amount in USDC", () => {
  expect(ROWS[0]).toMatchObject({
    kind: "card-paid",
    group: "card",
    detail: "4.00 USDC to Green Cross Pharmacy · Mom",
    when: "1h ago",
  });
  expect(ROWS[1]).toMatchObject({
    kind: "received",
    group: "account",
    detail: "20.00 USDC from CCW4…5HY6",
  });
  expect(ROWS[0]?.href).toBe("https://stellar.expert/explorer/testnet/tx/tx-card");
});

test("every row, with plain titles", () => {
  render(<TransactionsPage />);
  expect(screen.getByText("Card payment")).toBeInTheDocument();
  expect(screen.getByText("Received")).toBeInTheDocument();
});

test("Cards and Account each show only their own rows", async () => {
  const user = userEvent.setup();
  render(<TransactionsPage />);
  await user.click(screen.getByRole("button", { name: "Cards" }));
  expect(screen.getByText("Card payment")).toBeInTheDocument();
  expect(screen.queryByText("Received")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Account" }));
  expect(screen.getByText("Received")).toBeInTheDocument();
  expect(screen.queryByText("Card payment")).toBeNull();
});
