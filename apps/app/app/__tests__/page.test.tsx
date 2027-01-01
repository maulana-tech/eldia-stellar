import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Landing from "../page";

const replace = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push }) }));
const useWallet = vi.fn();
vi.mock("../../hooks/useWallet", () => ({ useWallet: () => useWallet() }));

afterEach(() => vi.clearAllMocks());

test("a new visitor gets the way in at once, with no tour before it", async () => {
  useWallet.mockReturnValue({ address: null, hydrated: true, connect: vi.fn() });
  render(<Landing />);
  expect(
    await screen.findByRole("heading", { level: 1, name: "Open your account" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  expect(screen.getByRole("button", { name: "Use my Stellar wallet" })).toBeInTheDocument();
  // Recovery through trusted contacts is no longer offered on the way in, Lana's choice.
  expect(screen.queryByRole("link", { name: "Lost your device?" })).toBeNull();
  for (const link of screen.getAllByRole("link", { name: "What is Eldia?" }))
    expect(link).toHaveAttribute("href", "http://localhost:3002");
  expect(replace).not.toHaveBeenCalled();
});

test("renders a splash and does not forward while hydrating", () => {
  useWallet.mockReturnValue({ address: undefined, hydrated: false, connect: vi.fn() });
  render(<Landing />);
  expect(screen.getByLabelText("Loading Eldia")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Open account" })).not.toBeInTheDocument();
  expect(replace).not.toHaveBeenCalled();
});

test("both ways in open the account, a new one or an existing one", async () => {
  const connect = vi.fn().mockResolvedValue(undefined);
  useWallet.mockReturnValue({ address: null, hydrated: true, connect });
  render(<Landing />);
  fireEvent.click(await screen.findByRole("button", { name: "Open account" }));
  await waitFor(() => expect(connect).toHaveBeenCalledWith("new"));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/home"));
  fireEvent.click(screen.getByRole("button", { name: "I already have an account" }));
  await waitFor(() => expect(connect).toHaveBeenCalledWith("existing"));
});

test("forwards to /home when a session is hydrated", async () => {
  useWallet.mockReturnValue({ address: "GABC123", hydrated: true, connect: vi.fn() });
  render(<Landing />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/home"));
  expect(screen.queryByRole("button", { name: "Open account" })).not.toBeInTheDocument();
});
