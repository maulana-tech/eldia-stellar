import { expect, test } from "@playwright/test";

/**
 * A shop asks for a payment with a code, a buyer on another phone pays it, and the shop's screen
 * sees it arrive from the chain. Then the shop converts part of its USDC to XLM through Soroswap,
 * and Home shows the XLM. Both balances come from the chain, not from what the screens expected.
 */
test("a shop is paid from its code, and converts USDC to XLM", async ({ browser, page }) => {
  const open = async (p: typeof page) => {
    await p.goto("/");
    await p.getByRole("button", { name: "Open account" }).first().click();
    await p.waitForURL(/\/home$/);
    await p.getByTestId("home-mobile").getByRole("button", { name: "Add money" }).click();
    await p.getByRole("button", { name: "Get test USDC" }).click();
    await expect(p.getByText("20.00 USDC arrived")).toBeVisible({ timeout: 60_000 });
  };

  // The shop.
  await open(page);
  await page.goto("/request");
  await page.keyboard.type("3");
  await page.getByLabel("Note").fill("Table 4");
  await page.getByRole("button", { name: "Ask for 3.00 USDC" }).click();
  await expect(page.getByText("Waiting for the payment.", { exact: false })).toBeVisible();
  const link = (await page.locator("code").first().textContent()) ?? "";
  expect(link).toContain("/pay#");

  // The buyer, on their own phone, with their own account.
  const ctx = await browser.newContext();
  const buyer = await ctx.newPage();
  await open(buyer);
  await buyer.goto(link);
  await expect(buyer.getByText("3.00 USDC", { exact: true })).toBeVisible();
  await expect(buyer.getByText("Table 4")).toBeVisible();
  await buyer.getByRole("button", { name: "My account" }).click();
  await expect(buyer.getByText(/3\.00 USDC paid to/)).toBeVisible({ timeout: 60_000 });

  // The shop's screen sees it in the chain's transfer events.
  await expect(page.getByText(/3\.00 USDC received/)).toBeVisible({ timeout: 90_000 });
  await page.goto("/home");
  await expect(
    page.getByTestId("home-mobile").getByText("23.00 USDC", { exact: true }),
  ).toBeVisible({ timeout: 30_000 });

  // Swap 2 USDC to XLM.
  await page.goto("/swap");
  await page.keyboard.type("2");
  await expect(page.getByText(/At least .* XLM, or nothing happens/)).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Swap 2.00 USDC" }).click();
  // Swap ends in a review that reads the price again before anything is signed.
  await page.getByRole("button", { name: "Confirm and swap" }).click();
  await expect(page.getByText("2.00 USDC swapped to XLM.")).toBeVisible({ timeout: 60_000 });
  await page.goto("/home");
  const home = page.getByTestId("home-mobile");
  await expect(home.getByText("21.00 USDC", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(home.getByText(/and \d+\.\d{2} XLM/)).toBeVisible();

  // The read-only report, as someone the shop sent it to sees it, and its CSV.
  await page.goto("/reports");
  const reportLink = (await page.locator("code").first().textContent()) ?? "";
  const viewer = await ctx.newPage();
  await viewer.goto(reportLink);
  await expect(viewer.getByText("21.00 USDC", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(viewer.getByText("+3.00 USDC")).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([
    viewer.waitForEvent("download"),
    viewer.getByRole("button", { name: "Download CSV" }).click(),
  ]);
  const csv = await (await download.createReadStream()).toArray();
  expect(Buffer.concat(csv).toString()).toMatch(/,in,3\.0000000,/);
  await ctx.close();
});
