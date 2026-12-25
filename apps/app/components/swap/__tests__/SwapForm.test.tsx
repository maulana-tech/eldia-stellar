import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { SwapForm } from "../SwapForm";

const getQuote = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("../../../hooks/useIsDesktop", () => ({ useIsDesktop: () => true }));
vi.mock("../../../hooks/useOwnerKey", () => ({ useOwnerKey: () => ({}) }));
vi.mock("../../../hooks/useSignedCall", () => ({
  useSignedCall: () => ({ run: vi.fn(), reset: () => {}, phase: "idle", error: null, hash: null }),
}));
vi.mock("../../../hooks/useCardAccount", () => ({
  useCardAccount: () => ({
    // 11 USDC, 30 XLM and 5 EURC, in base units: seven decimals each.
    account: {
      address: "CACC",
      balance: { units: "110000000" },
      xlm: { units: "300000000" },
      eurc: { units: "50000000" },
    },
  }),
}));
vi.mock("../../../lib/eldia/api", async (orig) => ({
  ...(await orig<typeof import("../../../lib/eldia/api")>()),
  getQuote: (...a: unknown[]) => getQuote(...a),
}));

function renderForm() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SwapForm />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  getQuote.mockReset();
  // 2 USDC buys 4.5 XLM.
  getQuote.mockResolvedValue({ ok: true, value: { amountOut: "45000000" } });
});

test("on desktop Swap: a typed amount, the quote, the price per unit", async () => {
  const user = userEvent.setup();
  renderForm();
  expect(screen.queryByRole("button", { name: "1" })).toBeNull();
  await user.type(screen.getByLabelText("Amount in USDC"), "2");
  expect(await screen.findByText("4.5000", {}, { timeout: 2000 })).toBeInTheDocument();
  expect(screen.getByText("1 USDC = 2.2500 XLM")).toBeInTheDocument();
  expect(getQuote).toHaveBeenCalledWith("usdc", 20_000_000n, "xlm");
  expect(screen.getByRole("button", { name: "Swap 2.00 USDC" })).toBeEnabled();
});

test("the arrow turns the direction round, and Max takes what the new side holds", async () => {
  const user = userEvent.setup();
  renderForm();
  await user.click(screen.getByRole("button", { name: "Swap XLM to USDC instead" }));
  expect(screen.getByLabelText("Amount in XLM")).toBeInTheDocument();
  expect(screen.getByText("30.00 XLM in your account")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByLabelText("Amount in XLM")).toHaveValue("30");
});

test("more than the account holds is refused before any signing", async () => {
  const user = userEvent.setup();
  renderForm();
  await user.type(screen.getByLabelText("Amount in USDC"), "12");
  expect(screen.getByText("That is more than the USDC in your account.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Swap 12.00 USDC" })).toBeDisabled();
});

test("EURC: priced through XLM, and choosing the other side's asset turns the pair round", async () => {
  const user = userEvent.setup();
  renderForm();
  await user.selectOptions(screen.getByLabelText("Swap to"), "eurc");
  await user.type(screen.getByLabelText("Amount in USDC"), "2");
  expect(await screen.findByText("4.5000", {}, { timeout: 2000 })).toBeInTheDocument();
  expect(getQuote).toHaveBeenCalledWith("usdc", 20_000_000n, "eurc");
  await user.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.getByText("USDC to XLM to EURC")).toBeInTheDocument();

  await user.selectOptions(screen.getByLabelText("Swap from"), "eurc");
  expect(screen.getByLabelText("Amount in EURC")).toBeInTheDocument();
  expect(screen.getByLabelText("Swap to")).toHaveValue("usdc");
  expect(screen.getByText("5.00 EURC in your account")).toBeInTheDocument();
});
