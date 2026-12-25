import { expect, test } from "@playwright/test";

/**
 * The migrant worker's story, clicked through on testnet.
 *
 * The owner opens an account in one browser, gets test USDC, issues a family card that only pays
 * for health and food, and hands it over as a link. A second browser, with no account of its own,
 * opens the link and pays: the pharmacy goes through, the electronics shop is refused by the card
 * policy on chain. Every figure checked is one the app read back after the fact.
 */
test("issue a family card, pay with it from a second device, get refused where it is not allowed", async ({
  browser,
  page,
}) => {
  // Owner: onboarding, then the account.
  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Open account" }).first().click();
  await page.waitForURL(/\/home$/);
  const home = page.getByTestId("home-mobile");
  await expect(home.getByText("0.00 USDC", { exact: true })).toBeVisible();

  // Test USDC from the faucet.
  await home.getByRole("button", { name: "Add money" }).click();
  await page.getByRole("button", { name: "Get test USDC" }).click();
  await expect(page.getByText("20.00 USDC arrived")).toBeVisible();
  await page.goto("/home");
  await expect(
    page.getByTestId("home-mobile").getByText("20.00 USDC", { exact: true }),
  ).toBeVisible();

  // A family card, from the template, with a 10 USDC weekly limit.
  await page.goto("/cards/new");
  await page.getByRole("button", { name: /^Family/ }).click();
  await page.getByPlaceholder("Ibu, Agent, Budi").fill("Ibu");
  await page.getByPlaceholder("50").fill("10");
  await page.getByRole("button", { name: "Issue card" }).click();
  await expect(page.getByText("Card issued")).toBeVisible();
  const link = await page.locator("code").first().textContent();
  expect(link).toContain("/hold#");

  // The holder: a different browser, no account, only the link.
  const holderContext = await browser.newContext();
  const holder = await holderContext.newPage();
  await holder.goto(link ?? "");
  await expect(holder.getByText("10.00 USDC", { exact: true })).toBeVisible();
  await expect(holder.getByText("Only at Health, Food")).toBeVisible();

  // Pharmacy: allowed.
  await holder.getByRole("button", { name: "Pay", exact: true }).click();
  await holder.getByRole("button", { name: /Apotek Sehat/ }).click();
  await holder.keyboard.type("4");
  await holder.getByRole("button", { name: "Pay 4.00 USDC" }).click();
  await expect(holder.getByText("4.00 USDC paid to Apotek Sehat.")).toBeVisible();
  await holder.getByRole("button", { name: "Done" }).click();
  await expect(holder.getByText("6.00 USDC", { exact: true })).toBeVisible();

  // Electronics: refused by the card policy, nothing moves.
  await holder.getByRole("button", { name: "Pay", exact: true }).click();
  await holder.getByRole("button", { name: /Toko Elektronik/ }).click();
  await holder.keyboard.type("1");
  await holder.getByRole("button", { name: "Pay 1.00 USDC" }).click();
  await expect(holder.getByText("This card cannot pay here.")).toBeVisible();

  // Back on the owner's side, the chain's figures: 16 left in the account, 4 spent on the card.
  await page.goto("/cards");
  await expect(page.getByText("4.00 of 10.00 USDC a week")).toBeVisible();
  await page.goto("/home");
  await expect(
    page.getByTestId("home-mobile").getByText("16.00 USDC", { exact: true }),
  ).toBeVisible();

  // The owner was told: the payment, and the refusal, which only the relayer ever saw.
  const alerts = page.getByTestId("home-mobile");
  await expect(alerts.getByText("Ibu paid")).toBeVisible();
  await expect(alerts.getByText("4.00 USDC to Apotek Sehat.")).toBeVisible();
  await expect(alerts.getByText("Ibu was refused")).toBeVisible();
  await expect(
    alerts.getByText("1.00 USDC to Toko Elektronik: the card cannot pay there."),
  ).toBeVisible();

  await holderContext.close();
});

/**
 * The staff story: a card that needs the owner's approval above a threshold. The holder is refused,
 * asks, and the owner approves from Home on their own device. Two signatures from two browsers end
 * up in one payment, and the policy checks both.
 */
test("a staff payment over the threshold waits for the owner, who approves it from Home", async ({
  browser,
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Open account" }).first().click();
  await page.waitForURL(/\/home$/);
  await page.goto("/deposit");
  await page.getByRole("button", { name: "Get test USDC" }).click();
  await expect(page.getByText("20.00 USDC arrived")).toBeVisible();

  await page.goto("/cards/new");
  await page.getByRole("button", { name: /^Staff/ }).click();
  await page.getByPlaceholder("Ibu, Agent, Budi").fill("Budi");
  await page.getByPlaceholder("50").fill("10");
  await page.getByPlaceholder("Never ask").fill("2");
  await page.getByRole("button", { name: "Issue card" }).click();
  await expect(page.getByText("Card issued")).toBeVisible();
  const link = (await page.locator("code").first().textContent()) ?? "";

  const holderContext = await browser.newContext();
  const holder = await holderContext.newPage();
  await holder.goto(link);
  await expect(holder.getByText("Payments over 2.00 USDC need your approval")).toBeVisible();
  await holder.getByRole("button", { name: "Pay", exact: true }).click();
  await holder.getByRole("button", { name: /Toko Kantor/ }).click();
  await holder.keyboard.type("3");
  await holder.getByRole("button", { name: "Pay 3.00 USDC" }).click();
  await expect(holder.getByText("A payment this large needs the owner's approval.")).toBeVisible();
  await holder.getByRole("button", { name: "Ask the owner to approve" }).click();
  await expect(holder.getByText("Waiting for approval")).toBeVisible();

  // The owner's Home shows the request; approving sends it.
  await page.goto("/home");
  const home = page.getByTestId("home-mobile");
  await expect(home.getByText("Budi wants to pay 3.00 USDC")).toBeVisible();
  await home.getByRole("button", { name: "Approve" }).click();
  await expect(home.getByText("Budi wants to pay 3.00 USDC")).toHaveCount(0);
  await expect(home.getByText("17.00 USDC", { exact: true })).toBeVisible();

  await expect(holder.getByText("Approved and paid.")).toBeVisible();
  await holderContext.close();
});
