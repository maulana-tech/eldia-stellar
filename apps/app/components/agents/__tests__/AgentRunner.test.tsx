import { MERCHANTS } from "@eldia/stellar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import type { AgentAnswer } from "../../../lib/eldia/agentRun";
import type { IssuedCard } from "../../../lib/eldia/api";
import { AgentRunner } from "../AgentRunner";

const ACCOUNT = "CCIXCAXGI7UGKRFCTQ7XNYAUKQZKZLJCP3MPXEQ6ZNYU44SZVVMBXIP2";
const DATA_API = MERCHANTS.find((m) => m.category === "software")?.address ?? "";
const askPaid = vi.fn<(card: unknown, service: { id: string }) => Promise<AgentAnswer>>();
let seed: string | null = "11".repeat(32);

vi.mock("../../../lib/device", () => ({ rememberIssued: () => {} }));
vi.mock("../../../lib/eldia/agentRun", () => ({
  askPaid: (card: unknown, service: { id: string }) => askPaid(card, service),
  cardKey: () => ({ publicKey: new Uint8Array(32), sign: () => new Uint8Array(64) }),
  seedFor: () => seed,
  seedFromLink: (text: string) =>
    text.includes("#")
      ? { seed: "22".repeat(32) }
      : { error: "That isn't a card link. Copy it whole, from https to the end." },
}));

const card = {
  ruleId: 3,
  name: "Agent",
  merchants: [DATA_API],
  categories: [],
} as unknown as IssuedCard;

const paid = (price: string): AgentAnswer => ({
  kind: "paid",
  summary: `XLM at ${price} USDC`,
  amount: 5_000_000n,
  tx: "ab".repeat(32),
  payTo: DATA_API,
});

function renderIt(onRunning = vi.fn()) {
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <AgentRunner account={ACCOUNT} card={card} onRunning={onRunning} />
    </QueryClientProvider>,
  );
  return onRunning;
}

beforeEach(() => {
  askPaid.mockReset();
  seed = "11".repeat(32);
});

test("asked until refused, it pays each answer and stops at the network's refusal", async () => {
  askPaid
    .mockResolvedValueOnce(paid("0.4442"))
    .mockResolvedValueOnce(paid("0.4450"))
    .mockResolvedValueOnce({ kind: "refused", code: "PeriodLimitExceeded", amount: 5_000_000n })
    .mockResolvedValue(paid("never"));
  const onRunning = renderIt();
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Ask until refused" }));

  const list = await screen.findByRole("list", { name: "The agent's requests" });
  expect(
    await within(list).findByText("This card's limit is used up for now."),
  ).toBeInTheDocument();
  expect(askPaid).toHaveBeenCalledTimes(3);
  expect(within(list).getByText("XLM at 0.4442 USDC")).toBeInTheDocument();
  expect(within(list).getAllByText("−0.50")).toHaveLength(2);
  expect(within(list).queryByText("XLM at never USDC")).toBeNull();
  expect(onRunning).toHaveBeenCalledWith(true);
  expect(onRunning).toHaveBeenLastCalledWith(false);
});

test("asked once, it makes one request", async () => {
  askPaid.mockResolvedValue(paid("0.4442"));
  renderIt();
  await userEvent.setup().click(await screen.findByRole("button", { name: "Ask once" }));
  await screen.findByText("XLM at 0.4442 USDC");
  expect(askPaid).toHaveBeenCalledTimes(1);
});

test("a browser without the card's key cannot run it until the card's link is pasted", async () => {
  seed = null;
  askPaid.mockResolvedValue(paid("0.4442"));
  renderIt();
  const user = userEvent.setup();
  expect(
    await screen.findByText(/This card was issued in another browser, so its key isn't here/),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ask once" })).toBeDisabled();

  const field = screen.getByRole("textbox", { name: "The card's link" });
  await user.type(field, "not a link");
  await user.click(screen.getByRole("button", { name: "Use this link" }));
  expect(
    screen.getByText("That isn't a card link. Copy it whole, from https to the end."),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ask once" })).toBeDisabled();

  await user.clear(field);
  await user.type(field, "https://x/hold#card");
  await user.click(screen.getByRole("button", { name: "Use this link" }));
  await user.click(screen.getByRole("button", { name: "Ask once" }));
  await screen.findByText("XLM at 0.4442 USDC");
  expect(askPaid).toHaveBeenCalledTimes(1);
});

test("the paid APIs are listed with their prices, and one not on the card is asked anyway", async () => {
  askPaid.mockResolvedValue({ kind: "refused", code: "DestinationNotAllowed", amount: 1_000_000n });
  renderIt();
  const user = userEvent.setup();
  const ledger = await screen.findByRole("radio", { name: /Ledger API/ });
  expect(screen.getByRole("radio", { name: /Data API/ })).toBeChecked();
  expect(screen.getByRole("radio", { name: /Data API.*On this card/ })).toBeInTheDocument();
  expect(
    screen.getByRole("radio", { name: /Ledger API.*0\.10 USDC.*Not on this card/ }),
  ).toBeInTheDocument();
  await user.click(ledger);
  expect(
    screen.getByText("This card may not pay Ledger API. Ask anyway, and the network refuses it."),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Ask once" }));
  expect(await screen.findByText("This card cannot pay here.")).toBeInTheDocument();
  expect(askPaid.mock.calls[0]?.[1].id).toBe("ledger");
});
