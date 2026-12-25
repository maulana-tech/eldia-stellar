import { expect, test } from "@playwright/test";
import { connectWallet, expectDesktopHome, shot } from "./support/journey";

test("desktop Overview renders and the mobile bottom nav is hidden", async ({ page }) => {
  await connectWallet(page); // stubbed wallet → /home
  await expectDesktopHome(page);
  await shot(page, "desktop-01-overview");
});

test("desktop flow screens keep the sidebar, and it marks where you are", async ({ page }) => {
  await connectWallet(page);
  await expectDesktopHome(page);
  const sidebar = page.getByRole("navigation", { name: "Primary" });
  for (const [link, heading] of [
    ["Trusted contacts", "Trusted contacts"],
    ["Get paid", "Get paid"],
    ["Report", "Report"],
    ["Swap", "Swap"],
    ["Other chains", "Other chains"],
    ["Settings", "Settings"],
    ["Agent map", "Agent map"],
  ] as const) {
    await sidebar.getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole("link", { name: link })).toHaveAttribute("aria-current", "page");
  }
  // A screen opened from a button on Overview, not from the sidebar, keeps it too.
  await sidebar.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Swap" }).click();
  await expect(page.getByRole("heading", { name: "Swap", level: 1 })).toBeVisible();
  await expect(sidebar).toBeVisible();
});
