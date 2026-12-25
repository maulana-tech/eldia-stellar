import { MERCHANTS } from "@eldia/stellar";
import { expect, test } from "@playwright/test";

const API = process.env.NEXT_PUBLIC_ELDIA_API_URL ?? "http://localhost:3001";

/**
 * A trip card: one budget that does not refill and ends in two weeks. The holder pays at three
 * places, one of them a shop paid in XLM through merchant_pay; the owner's card page shows both payees and the week's bars from the chain's events,
 * then the owner lowers the limit below what was already spent, and the holder's next payment is
 * refused by the card policy.
 */
test("a trip card's spending, read back, and a lowered limit the chain enforces", async ({
  browser,
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Open account" }).first().click();
  await page.waitForURL(/\/home$/);
  await page.getByTestId("home-mobile").getByRole("button", { name: "Add money" }).click();
  await page.getByRole("button", { name: "Get test USDC" }).click();
  await expect(page.getByText("20.00 USDC arrived")).toBeVisible();

  await page.goto("/cards/new");
  await page.getByRole("button", { name: /^Trip/ }).click();
  await page.getByPlaceholder("Ibu, Agent, Budi").fill("Bali");
  await page.getByPlaceholder("50").fill("15");
  await page.getByRole("button", { name: "Issue card" }).click();
  await expect(page.getByText("Card issued")).toBeVisible();
  const link = (await page.locator("code").first().textContent()) ?? "";

  const ctx = await browser.newContext();
  const holder = await ctx.newPage();
  await holder.goto(link);
  const pay = async (shop: RegExp, amount: string) => {
    await holder.getByRole("button", { name: "Pay", exact: true }).click();
    await holder.getByRole("button", { name: shop }).click();
    await holder.keyboard.type(amount);
    await holder.getByRole("button", { name: `Pay ${amount}.00 USDC` }).click();
  };
  await pay(/Warung Bu Sri/, "4");
  await expect(holder.getByText("4.00 USDC paid to Warung Bu Sri.")).toBeVisible();
  await holder.getByRole("button", { name: "Done" }).click();
  await pay(/Apotek Sehat/, "2");
  await expect(holder.getByText("2.00 USDC paid to Apotek Sehat.")).toBeVisible();
  await holder.getByRole("button", { name: "Done" }).click();
  // A shop that is paid in XLM: the card spends USDC, converted on Soroswap in the same payment.
  // Its XLM is read from the chain before and after, so a plain USDC transfer would not pass.
  const kopi = MERCHANTS.find((m) => m.name === "Kopi Canggu")?.address ?? "";
  const shopXlm = async () =>
    BigInt((await (await page.request.get(`${API}/account/${kopi}`)).json()).xlm.units);
  const xlmBefore = await shopXlm();
  await holder.getByRole("button", { name: "Pay", exact: true }).click();
  await holder.getByRole("button", { name: /Kopi Canggu/ }).click();
  await holder.keyboard.type("2");
  await expect(holder.getByText(/Kopi Canggu is paid in XLM\. It gets about \d/)).toBeVisible();
  await holder.getByRole("button", { name: "Pay 2.00 USDC" }).click();
  await expect(holder.getByText("2.00 USDC paid to Kopi Canggu.")).toBeVisible();
  expect((await shopXlm()) - xlmBefore).toBeGreaterThan(40_000_000n); // about 4.4 XLM for 2 USDC
  await holder.getByRole("button", { name: "Done" }).click();

  // The owner's card page: the rules, the end date, and where the money went.
  await page.goto("/cards/1");
  await expect(page.getByText("Up to 15.00 USDC in total")).toBeVisible();
  await expect(page.getByText(/Expires around/)).toBeVisible();
  await expect(page.getByText("Warung Bu Sri")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText("Apotek Sehat")).toBeVisible();
  await expect(page.getByText("Kopi Canggu")).toBeVisible();
  await expect(page.getByText("4.00 USDC", { exact: true })).toBeVisible();

  // Lower the limit to 5, under the 8 already spent.
  await page.getByRole("button", { name: "Change limits" }).click();
  await page.getByLabel("How much it can spend (USDC)").fill("5");
  await page.getByRole("button", { name: "Save limits" }).click();
  await expect(page.getByText("Up to 5.00 USDC in total")).toBeVisible({ timeout: 60_000 });
  // The card's history, from the policy's own events: issued, then the new limit.
  await expect(page.getByText("Limit set to 5.00 USDC in total")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Issued", { exact: true })).toBeVisible();

  // The holder's next payment is refused by the policy, under the new limit.
  await pay(/Warung Bu Sri/, "1");
  await expect(holder.getByText("This card's limit is used up for now.")).toBeVisible();

  // One tap adds 10 to the limit; the same payment then goes through.
  await page.getByRole("button", { name: "+10 USDC" }).click();
  await expect(page.getByText("Up to 15.00 USDC in total")).toBeVisible({ timeout: 60_000 });
  await holder.getByRole("button", { name: "Pay 1.00 USDC" }).click();
  await expect(holder.getByText("1.00 USDC paid to Warung Bu Sri.")).toBeVisible();
  await ctx.close();
});
