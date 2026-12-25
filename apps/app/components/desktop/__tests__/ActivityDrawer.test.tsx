import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ActivityItem } from "../../../lib/eldia/activity";
import { ActivityDrawer } from "../ActivityDrawer";

/** The desktop activity drawer filters the same feed as the mobile Transactions page. */

const transactions = vi.fn();
vi.mock("../../../hooks/useTransactions", () => ({ useTransactions: () => transactions() }));

const item = (over: Partial<ActivityItem>): ActivityItem =>
  ({
    id: 1,
    cat: "you",
    kind: "card-paid",
    when: "1m ago",
    detail: "4.00 USDC to Apotek Sehat · Ibu",
    group: "card",
    ...over,
  }) as ActivityItem;

beforeEach(() => {
  vi.clearAllMocks();
  transactions.mockReturnValue({
    loading: false,
    items: [
      item({ id: 1, detail: "Paid by a card", group: "card" }),
      item({ id: 2, kind: "received", detail: "Money in", group: "account" }),
    ],
  });
});

test("three tabs: all, cards, account", () => {
  render(<ActivityDrawer open onClose={() => {}} />);
  for (const name of ["All", "Cards", "Account"]) {
    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  }
});

test("each tab shows only its own group", async () => {
  const user = userEvent.setup();
  render(<ActivityDrawer open onClose={() => {}} />);

  expect(screen.getByText("Paid by a card")).toBeInTheDocument();
  expect(screen.getByText("Money in")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Cards" }));
  expect(screen.getByText("Paid by a card")).toBeInTheDocument();
  expect(screen.queryByText("Money in")).toBeNull();

  await user.click(screen.getByRole("button", { name: "Account" }));
  expect(screen.getByText("Money in")).toBeInTheDocument();
  expect(screen.queryByText("Paid by a card")).toBeNull();
});
