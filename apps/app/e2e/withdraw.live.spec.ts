import { expect, test } from "@playwright/test";

/**
 * Cash out on testnet, through Stellar's test anchor: sign in with this device (SEP-45), type the
 * pretend bank details on the anchor's own screen (SEP-24), send the USDC it asks for, and see the
 * anchor report it paid out. The account's balance is read back.
 */
test("cash out to a bank through the test anchor", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Open account" }).first().click();
  await page.waitForURL(/\/home$/);
  const home = page.getByTestId("home-mobile");
  await home.getByRole("button", { name: "Add money" }).click();
  await page.getByRole("button", { name: "Get test USDC" }).click();
  await expect(page.getByText("20.00 USDC arrived")).toBeVisible();

  await page.goto("/withdraw");
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Start with the anchor" }).click();
  const anchor = await popup;
  await anchor.locator('input[name="amount"]').fill("2");
  for (const [name, value] of [
    ["name", "Test"],
    ["surname", "Holder"],
    ["email", "test@example.com"],
    ["bank", "Test Bank"],
    ["account", "12345678"],
  ] as const) {
    await anchor.locator(`input[name="${name}"]`).fill(value);
  }
  await anchor.getByRole("button", { name: "Submit" }).click();

  await page.getByRole("button", { name: "Send 2.00 USDC" }).click({ timeout: 60_000 });
  await expect(page.getByText("The anchor paid it out.")).toBeVisible({ timeout: 120_000 });

  await page.goto("/home");
  await expect(
    page.getByTestId("home-mobile").getByText("18.00 USDC", { exact: true }),
  ).toBeVisible();
});
