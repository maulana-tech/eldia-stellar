import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Landing from "../page";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }) }));
const connect = vi.fn();
vi.mock("../../hooks/useWallet", () => ({
  useWallet: () => ({ connect, address: null, hydrated: true }),
}));
vi.mock("../../hooks/useIsDesktop", () => ({ useIsDesktop: () => true }));

beforeEach(() => {
  replace.mockReset();
  connect.mockReset();
  localStorage.clear();
});

test("desktop gets a page with all three beats, not the phone's tour", async () => {
  render(<Landing />);
  expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  for (const title of [
    "Dollars that stay dollars",
    "A card for each person you trust",
    "The rules hold without you",
  ]) {
    expect(screen.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
  }
  expect(screen.getByRole("link", { name: "Lost your device?" })).toHaveAttribute(
    "href",
    "/recover",
  );
});

test("both ways in open the account, a new one or an existing one", async () => {
  connect.mockResolvedValue(undefined);
  render(<Landing />);
  // The hero's and the testnet section's: each opens a new account.
  const opens = await screen.findAllByRole("button", { name: "Open account" });
  expect(opens).toHaveLength(2);
  for (const b of opens) fireEvent.click(b);
  await waitFor(() => expect(connect).toHaveBeenCalledTimes(2));
  expect(connect.mock.calls).toEqual([["new"], ["new"]]);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/home"));
  fireEvent.click(screen.getByRole("button", { name: "I already have an account" }));
  await waitFor(() => expect(connect).toHaveBeenCalledWith("existing"));
});
