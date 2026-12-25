import { expect, test } from "@playwright/test";

/**
 * A card with its own balance. The owner issues a family card with a 50 USDC limit and 5 USDC of
 * its own; the holder sees 5, pays 3, and is refused 3 more although the limit allows it, because
 * the pocket holds 2. The owner then moves the rest back. Balances are read from the chain.
 */
test("a card with its own balance spends only that", async ({ browser, page }) => {
  test.setTimeout(240_000);
  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Open account" }).first().click();
  await page.waitForURL(/\/home$/);
  const home = page.getByTestId("home-mobile");
  await home.getByRole("button", { name: "Add money" }).click();
  await page.getByRole("button", { name: "Get test USDC" }).click();
  await expect(page.getByText("20.00 USDC arrived")).toBeVisible();

  await page.goto("/cards/new");
  await page.getByRole("button", { name: /^Family/ }).click();
  await page.getByPlaceholder("Ibu, Agent, Budi").fill("Adik");
  await page.getByPlaceholder("50").fill("50");
  await page.getByLabel("Its own balance").fill("5");
  await page.getByRole("button", { name: "Issue card" }).click();
  await expect(page.getByText("Card issued")).toBeVisible({ timeout: 90_000 });
  const link = (await page.locator("code").first().textContent()) ?? "";

  // The main account gave 5 to the card's own balance.
  await page.goto("/home");
  await expect(
    page.getByTestId("home-mobile").getByText("15.00 USDC", { exact: true }),
  ).toBeVisible();

  const holderContext = await browser.newContext();
  const holder = await holderContext.newPage();
  await holder.goto(link);
  await expect(holder.getByText("5.00 USDC", { exact: true })).toBeVisible();

  await holder.getByRole("button", { name: "Pay", exact: true }).click();
  await holder.getByRole("button", { name: /Apotek Sehat/ }).click();
  await holder.keyboard.type("3");
  await holder.getByRole("button", { name: "Pay 3.00 USDC" }).click();
  await expect(holder.getByText("3.00 USDC paid to Apotek Sehat.")).toBeVisible();
  await holder.getByRole("button", { name: "Done" }).click();
  await expect(holder.getByText("2.00 USDC", { exact: true })).toBeVisible();

  await holder.getByRole("button", { name: "Pay", exact: true }).click();
  await holder.getByRole("button", { name: /Apotek Sehat/ }).click();
  await holder.keyboard.type("3");
  await holder.getByRole("button", { name: "Pay 3.00 USDC" }).click();
  await expect(holder.getByText("There is not enough money for this payment.")).toBeVisible();
  await holderContext.close();

  // The owner's card page: its own balance, and the main account untouched by the payments.
  await page.goto("/cards");
  await page.getByRole("link", { name: /Adik/ }).click();
  await expect(page.getByText("Its own balance")).toBeVisible();
  // Twice: the card's own balance, and "Left", which is held to that balance (48 is left on the
  // limit, but the card can only pay what its account holds).
  await expect(page.getByText("2.00 USDC", { exact: true })).toHaveCount(2);
  await page.getByRole("button", { name: "Move all back" }).click();
  await expect(page.getByText("0.00 USDC", { exact: true })).toHaveCount(2, { timeout: 60_000 });
  await page.goto("/home");
  await expect(
    page.getByTestId("home-mobile").getByText("17.00 USDC", { exact: true }),
  ).toBeVisible();
});
