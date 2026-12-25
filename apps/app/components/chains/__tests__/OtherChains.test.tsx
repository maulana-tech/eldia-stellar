import { CCTP, TESTNET } from "@eldia/stellar";
import { scValToNative } from "@stellar/stellar-sdk";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { OtherChains } from "../OtherChains";

const ACCOUNT = "CCIXCAXGI7UGKRFCTQ7XNYAUKQZKZLJCP3MPXEQ6ZNYU44SZVVMBXIP2";
const run = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, back: () => {} }) }));
vi.mock("../../../hooks/useIsDesktop", () => ({ useIsDesktop: () => true }));
vi.mock("../../../hooks/useOwnerKey", () => ({ useOwnerKey: () => ({}) }));
vi.mock("../../../hooks/useSignedCall", () => ({
  useSignedCall: () => ({
    run,
    reset: () => {},
    phase: "idle",
    error: null,
    hash: null,
    busy: false,
  }),
}));
vi.mock("../../../hooks/useCardAccount", () => ({
  useCardAccount: () => ({ account: { address: ACCOUNT, balance: { units: "110000000" } } }),
}));
vi.mock("../../../lib/eldia/api", async (orig) => ({
  ...(await orig<typeof import("../../../lib/eldia/api")>()),
  // 0.0541 USDC, as Circle quoted it for Base Sepolia.
  getCctpFee: async () => ({ ok: true, value: { maxFee: "541000" } }),
  getConfig: async () => ({ ok: true, value: { relayer: "G", latestLedger: 1000 } }),
}));

function renderIt() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <OtherChains />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  run.mockReset();
  run.mockResolvedValue({ ok: true, hash: "a".repeat(64) });
});

test("sending out: an allowance for Circle only, then the burn for the chosen chain and address", async () => {
  const user = userEvent.setup();
  renderIt();
  await user.selectOptions(screen.getByLabelText("Chain"), "Arc testnet");
  await user.selectOptions(screen.getByLabelText("Chain"), "Base Sepolia");
  await user.type(
    screen.getByLabelText("Address on Base Sepolia"),
    "0x000000000000000000000000000000000000dEaD",
  );
  await user.type(screen.getByLabelText("Amount in USDC"), "2");
  expect(
    await screen.findByText("At least 1.9459 USDC arrives. Circle keeps at most 0.0541."),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Send 2.00 USDC to Base Sepolia" }));

  expect(run).toHaveBeenCalledTimes(2);
  const [approve] = run.mock.calls[0];
  expect(approve.contract).toBe(TESTNET.usdc_sac);
  expect(approve.fn).toBe("approve");
  expect(scValToNative(approve.args[1])).toBe(CCTP.tokenMessengerMinter);
  expect(scValToNative(approve.args[2])).toBe(20_000_000n);

  const [burn] = run.mock.calls[1];
  expect(burn.contract).toBe(CCTP.tokenMessengerMinter);
  expect(burn.fn).toBe("deposit_for_burn_with_hook");
  expect(scValToNative(burn.args[0])).toBe(ACCOUNT);
  expect(scValToNative(burn.args[2])).toBe(6);
  expect(Buffer.from(scValToNative(burn.args[3])).toString("hex").slice(-4)).toBe("dead");
  expect(scValToNative(burn.args[6])).toBe(541_000n);
});

test("no burn without the allowance, and none to something that is not an address", async () => {
  const user = userEvent.setup();
  run.mockResolvedValueOnce({ ok: false, error: "refused" });
  renderIt();
  await user.type(screen.getByLabelText("Address on Base Sepolia"), "0x123");
  expect(screen.getByText("That is not an address on Base Sepolia.")).toBeInTheDocument();
  await user.type(screen.getByLabelText("Amount in USDC"), "2");
  expect(screen.getByRole("button", { name: /Send 2.00 USDC/ })).toBeDisabled();

  await user.clear(screen.getByLabelText("Address on Base Sepolia"));
  await user.type(
    screen.getByLabelText("Address on Base Sepolia"),
    "0x000000000000000000000000000000000000dEaD",
  );
  await screen.findByText(/Circle keeps at most 0.0541/);
  await user.click(screen.getByRole("button", { name: "Send 2.00 USDC to Base Sepolia" }));
  expect(run).toHaveBeenCalledTimes(1);
});
