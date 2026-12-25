import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { WalletMoney } from "../WalletMoney";

const holdings = vi.fn();
const prepare = vi.fn();
const submit = vi.fn();
const sign = vi.fn();

vi.mock("../../../lib/eldia/api", async (orig) => ({
  ...(await orig<typeof import("../../../lib/eldia/api")>()),
  getWalletHoldings: (...a: unknown[]) => holdings(...a),
  fundWallet: vi.fn(),
  prepareWalletTx: (...a: unknown[]) => prepare(...a),
  submitWalletTx: (...a: unknown[]) => submit(...a),
}));
vi.mock("../../../lib/stellarWallet", () => ({
  signWalletTransaction: (...a: unknown[]) => sign(...a),
}));

const W = { address: "GWALLET", id: "xbull", name: "xBull" };

function renderIt() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <WalletMoney wallet={W} account="CACC" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  for (const f of [holdings, prepare, submit, sign]) f.mockReset();
  prepare.mockResolvedValue({ ok: true, value: { xdr: "UNSIGNED" } });
  sign.mockResolvedValue("SIGNED");
  submit.mockResolvedValue({ ok: true, value: { ok: true, kind: "deposit", hash: "h" } });
});

test("an empty wallet: no step is ticked, and USDC cannot be bought before there is XLM", async () => {
  holdings.mockResolvedValue({
    ok: true,
    value: { address: "GWALLET", exists: false, xlm: "0", usdc: null, eurc: null },
  });
  renderIt();
  expect(await screen.findByText("0.00 USDC in your wallet")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Get test XLM" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Get test USDC" })).toBeDisabled();
  expect(screen.queryByText("(done)")).toBeNull();
});

test("moves exactly what was typed, in base units, signed by the wallet, then says so", async () => {
  const user = userEvent.setup();
  // 25 XLM and 12.5 USDC.
  holdings.mockResolvedValue({
    ok: true,
    value: { address: "GWALLET", exists: true, xlm: "250000000", usdc: "125000000", eurc: null },
  });
  renderIt();
  expect(await screen.findByText("12.50 USDC in your wallet")).toBeInTheDocument();
  expect(screen.getAllByText("(done)")).toHaveLength(2);

  await user.type(screen.getByLabelText("Amount in USDC to move"), "13");
  expect(screen.getByRole("button", { name: "Your wallet has 12.50 USDC" })).toBeDisabled();

  await user.clear(screen.getByLabelText("Amount in USDC to move"));
  await user.type(screen.getByLabelText("Amount in USDC to move"), "1.25");
  await user.click(screen.getByRole("button", { name: "Move to Eldia" }));

  await waitFor(() => expect(submit).toHaveBeenCalledWith("SIGNED"));
  expect(prepare).toHaveBeenCalledWith("GWALLET", {
    kind: "deposit",
    asset: "usdc",
    account: "CACC",
    amount: "12500000",
  });
  expect(sign).toHaveBeenCalledWith(W, "UNSIGNED");
  expect(await screen.findByText("1.25 USDC moved into your account")).toBeInTheDocument();
});

test("Max on XLM leaves the wallet 5 XLM for its own reserve and fees", async () => {
  const user = userEvent.setup();
  holdings.mockResolvedValue({
    ok: true,
    value: { address: "GWALLET", exists: true, xlm: "250000000", usdc: null, eurc: null },
  });
  renderIt();
  await user.click(await screen.findByRole("button", { name: "XLM" }));
  expect(await screen.findByText("20.00 XLM in your wallet")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByLabelText("Amount in XLM to move")).toHaveValue("20");
});

test("a wallet that will not sign is said plainly, and nothing is sent", async () => {
  const user = userEvent.setup();
  holdings.mockResolvedValue({
    ok: true,
    value: { address: "GWALLET", exists: true, xlm: "250000000", usdc: "125000000", eurc: null },
  });
  sign.mockRejectedValue(new Error(""));
  renderIt();
  await user.type(await screen.findByLabelText("Amount in USDC to move"), "1");
  await user.click(screen.getByRole("button", { name: "Move to Eldia" }));
  expect(await screen.findByText("xBull did not sign it")).toBeInTheDocument();
  expect(submit).not.toHaveBeenCalled();
});
