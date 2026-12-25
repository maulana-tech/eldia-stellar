import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DesktopSidebar } from "../DesktopSidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/request",
  useSearchParams: () => new URLSearchParams(),
}));

describe("DesktopSidebar", () => {
  it("keeps every place reachable by name when folded to icons", () => {
    const { rerender } = render(<DesktopSidebar />);
    const names = screen.getAllByRole("link").map((a) => a.textContent);
    rerender(<DesktopSidebar collapsed />);
    // The same links, by the same names, and the current one still marked.
    expect(screen.getAllByRole("link").map((a) => a.textContent)).toEqual(names);
    expect(screen.getByRole("link", { name: "Get paid" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Get paid" })).toHaveAttribute("title", "Get paid");
    expect(screen.queryByText("Stellar testnet")?.closest("dl")).toHaveClass("hidden");
  });
});
