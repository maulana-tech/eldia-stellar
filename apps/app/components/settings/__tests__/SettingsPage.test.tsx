import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { LANG_KEY, LanguageProvider } from "../../../providers/LanguageProvider";
import { DesktopSidebar } from "../../ui/DesktopSidebar";
import { SettingsPage } from "../SettingsPage";

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

beforeEach(() => localStorage.clear());

const app = () =>
  render(
    <LanguageProvider>
      <DesktopSidebar />
      <SettingsPage />
    </LanguageProvider>,
  );

it("choosing a language changes the menus, and this device keeps it", async () => {
  const user = userEvent.setup();
  app();
  expect(screen.getByRole("link", { name: "Overview" })).toBeInTheDocument();

  await user.click(screen.getByRole("radio", { name: "日本語" }));
  expect(screen.getByRole("link", { name: "概要" })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "日本語" })).toBeChecked();
  expect(document.documentElement.lang).toBe("ja");
  expect(localStorage.getItem(LANG_KEY)).toBe("ja");
  // Said once a language other than English is on: the rest of the app is not translated yet.
  expect(screen.getByText(/その他の画面はまだ英語です/)).toBeInTheDocument();
});

it("opens in the language this device chose before", async () => {
  localStorage.setItem(LANG_KEY, "fr");
  app();
  // Read after mount, so the first paint is English and the stored language follows a frame later.
  await act(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  expect(await screen.findByRole("link", { name: "Vue d'ensemble" })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Français" })).toBeChecked();
});
