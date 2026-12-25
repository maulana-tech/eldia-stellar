import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { ConvertForm } from "../ConvertForm";

const getQuote = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("../../../hooks/useIsDesktop", () => ({ useIsDesktop: () => true }));
vi.mock("../../../hooks/useOwnerKey", () => ({ useOwnerKey: () => ({}) }));
vi.mock("../../../hooks/useSignedCall", () => ({
  useSignedCall: () => ({ run: vi.fn(), reset: () => {}, phase: "idle", error: null, hash: null }),
}));
vi.mock("../../../hooks/useCardAccount", () => ({
  useCardAccount: () => ({
    // 11 USDC and 30 XLM, in base units: seven decimals each.
    account: { address: "CACC", balance: { units: "110000000" }, xlm: { units: "300000000" } },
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
      <ConvertForm />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  getQuote.mockReset();
  // 2 USDC buys 4.5 XLM.
  getQuote.mockResolvedValue({ ok: true, value: { amountOut: "45000000" } });
});

test("on desktop Convert is a swap: a typed amount, the quote, the price per unit", async () => {
  const user = userEvent.setup();
  renderForm();
  expect(screen.queryByRole("button", { name: "1" })).toBeNull();
  await user.type(screen.getByLabelText("Amount in USDC"), "2");
  expect(await screen.findByText("4.5000", {}, { timeout: 2000 })).toBeInTheDocument();
  expect(screen.getByText("1 USDC = 2.2500 XLM")).toBeInTheDocument();
  expect(getQuote).toHaveBeenCalledWith("usdc", 20_000_000n);
  expect(screen.getByRole("button", { name: "Convert 2.00 USDC" })).toBeEnabled();
});

test("the arrow turns the direction round, and Max takes what the new side holds", async () => {
  const user = userEvent.setup();
  renderForm();
  await user.click(screen.getByRole("button", { name: "Convert XLM to USDC instead" }));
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
  expect(screen.getByRole("button", { name: "Convert 12.00 USDC" })).toBeDisabled();
});
