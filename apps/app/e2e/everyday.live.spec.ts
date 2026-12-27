import { expect, type Page, test } from "@playwright/test";

/**
 * The everyday story, from the landing's "Get Eldia Card" to every money screen the other live
 * specs leave out: a payment out, a standing order, Trade both ways, a pool added to and withdrawn
 * from, Fund and Portfolio. Every figure is the chain's, read back through the API.
 *
 * LANDING_URL is the landing to start from, built or served with NEXT_PUBLIC_APP_URL pointing at
 * this app (http://localhost:3101). Without it the story starts at the app's own way in.
 *
 * The recipient is a testnet account with a USDC trustline that the project controls.
 */
const RECIPIENT = "GDS22OJXRVDVSDREX722LHWC6CTMDEQ3D7MB4HCTCZM3B76V4IOUIK3R";

const home = (page: Page) => page.getByTestId("home-mobile");

async function balanceIs(page: Page, figure: string) {
  await page.goto("/home");
  await expect(home(page).getByText(`${figure} USDC`, { exact: true })).toBeVisible({
    timeout: 60_000,
  });
}

test("from Get Eldia Card to paying, a standing order, Trade, a pool, Fund and Portfolio", async ({
  page: first,
}) => {
  let page = first;
  test.setTimeout(900_000);

  // The landing's call to action opens the app's way in.
  const landing = process.env.LANDING_URL;
  if (landing) {
    await page.goto(landing);
    // On a phone the call to action is in the menu, as a person would find it.
    await page.getByRole("button", { name: "Toggle menu" }).click();
    // It opens the app in a new tab; the rest of the story happens there.
    const [tab] = await Promise.all([
      page.context().waitForEvent("page"),
      page.getByRole("link", { name: "Get Eldia Card" }).first().click({ timeout: 30_000 }),
    ]);
    await tab.waitForLoadState();
    expect(tab.url()).toMatch(/localhost:3101\/?$/);
    await page.close();
    page = tab;
  } else {
    await page.goto("/");
  }
  await expect(page.getByRole("heading", { name: "Open your account" })).toBeVisible();

  // A new account, and test money in it.
  await page.getByRole("button", { name: "Open account" }).first().click();
  await page.waitForURL(/\/home$/);
  await home(page).getByRole("button", { name: "Add money" }).click();
  await page.getByRole("button", { name: "Get test USDC" }).click();
  await expect(page.getByText("20.00 USDC arrived")).toBeVisible({ timeout: 60_000 });
  await balanceIs(page, "20.00");

  // Send 1 USDC to a Stellar address.
  await page.goto("/send");
  await page.getByPlaceholder("C… or G…").fill(RECIPIENT);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.keyboard.type("1");
  await page.getByRole("button", { name: "Pay 1.00 USDC" }).click();
  await expect(page.getByText(/1\.00 USDC paid to/)).toBeVisible({ timeout: 60_000 });
  await balanceIs(page, "19.00");

  // A standing order: the API pays the first one at once, then it is stopped.
  await page.goto("/scheduled");
  await page.getByLabel("Amount in USDC").fill("1");
  await page.getByLabel("What it is for").fill("Rent");
  await page.getByLabel("Recipient's Stellar address").fill(RECIPIENT);
  await page.getByRole("button", { name: /^Start 1\.00 USDC/ }).click();
  await expect(page.getByText("The first payment went through.")).toBeVisible({
    timeout: 120_000,
  });
  await page.getByRole("button", { name: "Stop" }).first().click();
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0, { timeout: 90_000 });
  await balanceIs(page, "18.00");

  // Trade: buy XLM for 2 USDC, then sell 1 XLM back.
  await page.goto("/trade");
  await page.getByLabel("Amount in USDC").fill("2");
  await page.getByRole("button", { name: /for 2\.00 USDC$/ }).click();
  await page.getByRole("button", { name: "Confirm and buy" }).click();
  await expect(page.getByText(/Bought XLM for 2\.00 USDC/)).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "New order" }).click();
  await page.getByRole("tab", { name: /^Sell/ }).click();
  await page.getByLabel("Amount in XLM").fill("1");
  await page.getByRole("button", { name: /for 1\.00 XLM$/ }).click();
  await page.getByRole("button", { name: "Confirm and sell" }).click();
  await expect(page.getByText(/Sold XLM for 1\.00 XLM/)).toBeVisible({ timeout: 90_000 });

  // A pool: add 1 USDC with its XLM, then withdraw all of the share.
  await page.goto("/pools/usdc-xlm");
  await page.getByLabel("Amount of USDC").fill("1");
  await page.getByRole("button", { name: "Add to the pool" }).click();
  await expect(page.getByRole("heading", { name: "Review deposit" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm deposit" }).click();
  await expect(page.getByText("Added to the pool.")).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("tab", { name: "Decrease" }).click();
  await page.getByRole("region", { name: "Withdraw" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: "Withdraw 100%" }).click();
  await page.getByRole("button", { name: "Confirm withdrawal" }).click();
  await expect(page.getByText("Withdrawn from the pool.")).toBeVisible({ timeout: 90_000 });

  // Fund lists every way in; bringing USDC from another chain needs a browser EVM wallet.
  await page.goto("/fund");
  await expect(page.getByRole("heading", { name: "Bring USDC to Stellar" })).toBeVisible();
  await expect(page.getByRole("button", { name: "No wallet in this browser" })).toBeDisabled();
  await expect(page.getByText("From a bank")).toBeVisible();

  // Portfolio has the trades and the pool moves, from the chain's events.
  await page.goto("/portfolio");
  await page.getByRole("tab", { name: "Swaps and pools" }).click();
  const history = page.getByRole("table");
  for (const row of [
    /^Withdrew/,
    /^Added 1\.00 USDC/,
    /^XLM to USDC 1\.0000 XLM/,
    /^USDC to XLM 2\.0000 USDC/,
  ]) {
    await expect(history.getByRole("row", { name: row })).toBeVisible({ timeout: 120_000 });
  }
});
