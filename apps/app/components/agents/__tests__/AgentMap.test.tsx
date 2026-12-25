import { MERCHANTS } from "@eldia/stellar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { agentMap } from "../../../lib/eldia/agentMap";
import type { IssuedCard, Merchant } from "../../../lib/eldia/api";
import { AgentMapCanvas } from "../AgentMapCanvas";
import { AgentMapInspector } from "../AgentMapInspector";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/agents/map",
  useSearchParams: () => new URLSearchParams(""),
}));
const merchants = [...MERCHANTS] as Merchant[];
vi.mock("../../../hooks/useMerchants", async (orig) => ({
  ...(await orig<typeof import("../../../hooks/useMerchants")>()),
  useMerchants: () => merchants,
}));

const api = merchants.find((m) => m.category === "software")?.address ?? "";
const MAIN = `C${"M".repeat(55)}`;
const POCKET = `C${"P".repeat(55)}`;
const card = (ruleId: number, name: string, account: string): IssuedCard =>
  ({
    ruleId,
    name,
    frozen: false,
    validUntilLedger: null,
    cardKey: "",
    approvers: [],
    limits: { perTx: "0", period: "50000000", periodSecs: 86_400, approvalAbove: "0" },
    merchants: [api],
    categories: [],
    spent: "0",
    available: "50000000",
    resetsAt: null,
    number: `000000000000${4000 + ruleId}`,
    account,
  }) as IssuedCard;

// Two agent cards sharing rule id 2, one in a pocket: two nodes, two links, one selected.
const map = agentMap({
  account: MAIN,
  balance: 10n,
  pockets: [{ address: POCKET, balance: 0n }],
  cards: [card(2, "Research agent", MAIN), card(2, "Scraper", POCKET)],
  merchants,
  entries: [],
  notices: [],
  now: Date.parse("2026-12-24T12:00:00Z"),
});
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  disconnect() {}
};

test("each agent card is its own node, linked by account and rule, with the selected one marked", () => {
  render(
    <AgentMapCanvas
      map={map}
      selected={map.agents[1]?.id ?? null}
      hrefFor={(id) => `/agents/map?card=${encodeURIComponent(id)}`}
    />,
  );
  const research = screen.getByRole("link", { name: /Research agent/ });
  const scraper = screen.getByRole("link", { name: /Scraper/ });
  expect(research).toHaveAttribute("href", `/agents/map?card=${encodeURIComponent(`${MAIN}.2`)}`);
  expect(scraper).toHaveAttribute("href", `/agents/map?card=${encodeURIComponent(`${POCKET}.2`)}`);
  expect(scraper).toHaveAttribute("aria-current", "page");
  expect(research).not.toHaveAttribute("aria-current");
  // Where the money is: the account, and the pocket that holds an agent card.
  expect(screen.getByText("Your account")).toBeInTheDocument();
  expect(screen.getByText("Card's own balance")).toBeInTheDocument();
  expect(screen.getByText("Data API")).toBeInTheDocument();
});

test("the inspector shows the card's rules, and Run it holds the command without the key", async () => {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AgentMapInspector agent={map.agents[1] ?? null} account={MAIN} />
    </QueryClientProvider>,
  );
  expect(screen.getByRole("heading", { name: "Scraper" })).toBeInTheDocument();
  expect(screen.getByText("its own balance", { exact: false })).toBeInTheDocument();
  expect(screen.getByText("Only at Data API")).toBeInTheDocument();
  await user.click(screen.getByRole("tab", { name: "Run it" }));
  const code = screen.getByText(/bun run --cwd apps\/stellar-demo agent/);
  expect(within(code).queryByText(/[0-9a-f]{64}/)).toBeNull();
  expect(screen.getByRole("button", { name: "Copy" })).toBeDisabled();
});
