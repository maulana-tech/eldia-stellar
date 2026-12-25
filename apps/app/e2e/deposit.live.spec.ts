import { expect, test } from "@playwright/test";

/**
 * A deposit from a bank on testnet, through Stellar's test anchor: sign in with this device
 * (SEP-45), say how much on the anchor's own screen (SEP-24), and see the USDC the anchor sends
 * arrive in the account. The account's balance is read back on Home.
 */
test("add money from a bank through the test anchor", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Open account" }).first().click();
  await page.waitForURL(/\/home$/);
  const home = page.getByTestId("home-mobile");
  await expect(home.getByText("0.00 USDC", { exact: true })).toBeVisible();
  await home.getByRole("button", { name: "Add money" }).click();

  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Start with the anchor" }).click();
  const anchor = await popup;
  // 2 USD at the pretend bank; the test anchor keeps 0.20 as its fee and sends 1.80 USDC.
  await anchor.locator('input[name="amount"]').fill("2");
  for (const [name, value] of [
    ["name", "Test"],
    ["surname", "Holder"],
    ["email", "test@example.com"],
  ] as const) {
    await anchor.locator(`input[name="${name}"]`).fill(value);
  }
  await anchor.getByRole("button", { name: "Submit" }).click();

  await expect(page.getByText("1.80 USDC arrived from the bank")).toBeVisible({
    timeout: 120_000,
  });

  await page.goto("/home");
  await expect(
    page.getByTestId("home-mobile").getByText("1.80 USDC", { exact: true }),
  ).toBeVisible();
});
