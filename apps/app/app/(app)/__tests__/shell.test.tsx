import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import AppLayout from "../layout";

const push = vi.fn();
let pathname = "/home";
let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
const useWallet = vi.fn();
vi.mock("../../../hooks/useWallet", () => ({ useWallet: () => useWallet() }));
vi.mock("../../../hooks/useIsDesktop", () => ({ useIsDesktop: () => false }));

beforeEach(() => {
  pathname = "/home";
  search = "";
  push.mockClear();
  useWallet.mockReset();
});

test("renders nav + children when connected", () => {
  useWallet.mockReturnValue({ isConnected: true, hydrated: true });
  render(
    <AppLayout>
      <p>home body</p>
    </AppLayout>,
  );
  expect(screen.getByText("home body")).toBeInTheDocument();
  expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
});

test("redirects to / when not connected", () => {
  useWallet.mockReturnValue({ isConnected: false, hydrated: true });
  render(
    <AppLayout>
      <p>home body</p>
    </AppLayout>,
  );
  expect(push).toHaveBeenCalledWith("/");
});

test("desktop chrome present: the desktop nav renders alongside the mobile bottom nav", () => {
  useWallet.mockReturnValue({ isConnected: true, hydrated: true });
  render(
    <AppLayout>
      <p>home body</p>
    </AppLayout>,
  );
  expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument(); // mobile BottomNav kept
  // The desktop brand, which opens the landing page (apps/landing), not Home.
  expect(screen.getByRole("link", { name: "Eldia" })).toHaveAttribute(
    "href",
    "http://localhost:3002",
  );

  // Both navs are landmarks in the DOM at once and CSS picks one per viewport, so every query here
  // is scoped to the desktop sidebar.
  const desktop = within(screen.getByRole("navigation", { name: "Primary" }));
  expect(desktop.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/home");
  expect(desktop.getByRole("link", { name: "Cards" })).toHaveAttribute("href", "/cards");
  // The account's history is on Portfolio, Lana's choice, so there is no Activity entry.
  expect(desktop.queryByRole("link", { name: "Activity" })).toBeNull();
  expect(desktop.getByRole("link", { name: "Portfolio" })).toHaveAttribute("href", "/portfolio");
});

test("the desktop nav marks the current route, and only it", () => {
  useWallet.mockReturnValue({ isConnected: true, hydrated: true });
  pathname = "/cards";
  render(
    <AppLayout>
      <p>credit body</p>
    </AppLayout>,
  );
  const desktop = within(screen.getByRole("navigation", { name: "Primary" }));
  expect(desktop.getByRole("link", { name: "Cards" })).toHaveAttribute("aria-current", "page");
  expect(desktop.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current");
});

test("on Portfolio the sidebar marks Portfolio, not Overview", () => {
  useWallet.mockReturnValue({ isConnected: true, hydrated: true });
  pathname = "/portfolio";
  render(
    <AppLayout>
      <p>portfolio body</p>
    </AppLayout>,
  );
  const desktop = within(screen.getByRole("navigation", { name: "Primary" }));
  expect(desktop.getByRole("link", { name: "Portfolio" })).toHaveAttribute("aria-current", "page");
  expect(desktop.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current");
});

test("mobile shell swipe moves between the three tab routes", () => {
  useWallet.mockReturnValue({ isConnected: true, hydrated: true });
  const { container, rerender } = render(
    <AppLayout>
      <p>home body</p>
    </AppLayout>,
  );
  const shell = container.firstElementChild as HTMLElement;

  fireEvent.touchStart(shell, { touches: [{ clientX: 320, clientY: 240 }] });
  fireEvent.touchEnd(shell, { changedTouches: [{ clientX: 180, clientY: 246 }] });
  expect(push).toHaveBeenCalledWith("/cards");

  pathname = "/cards";
  rerender(
    <AppLayout>
      <p>credit body</p>
    </AppLayout>,
  );
  fireEvent.touchStart(shell, { touches: [{ clientX: 120, clientY: 240 }] });
  fireEvent.touchEnd(shell, { changedTouches: [{ clientX: 260, clientY: 244 }] });
  expect(push).toHaveBeenCalledWith("/home");
});
