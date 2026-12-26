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

test("desktop gets the way in alone, not the phone's tour or the landing's story", async () => {
  render(<Landing />);
  expect(
    await screen.findByRole("heading", { level: 1, name: "Open your account" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  expect(screen.getByRole("button", { name: "Use my Stellar wallet" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Lost your device?" })).toHaveAttribute(
    "href",
    "/recover",
  );
  expect(screen.getByRole("link", { name: "What is Eldia?" })).toHaveAttribute(
    "href",
    "http://localhost:3002",
  );
});

test("both ways in open the account, a new one or an existing one", async () => {
  connect.mockResolvedValue(undefined);
  render(<Landing />);
  fireEvent.click(await screen.findByRole("button", { name: "Open account" }));
  await waitFor(() => expect(connect).toHaveBeenCalledWith("new"));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/home"));
  fireEvent.click(screen.getByRole("button", { name: "I already have an account" }));
  await waitFor(() => expect(connect).toHaveBeenCalledWith("existing"));
});
