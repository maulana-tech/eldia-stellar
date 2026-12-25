import { expect, test } from "@playwright/test";

/**
 * Two agent cards and a person's card on one account. Each agent pays the Data API; the Agents
 * screen lists both agents and not the person, and shows the service's total across them, read
 * from the chain's events.
 */
test("the agents screen adds up every agent card, and only agent cards", async ({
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

  const issue = async (template: RegExp, name: string) => {
    await page.goto("/cards/new");
    await page.getByRole("button", { name: template }).click();
    await page.getByPlaceholder("Ibu, Agent, Budi").fill(name);
    await page.getByRole("button", { name: "Issue card" }).click();
    await expect(page.getByText("Card issued")).toBeVisible();
    return (await page.locator("code").first().textContent()) ?? "";
  };
  const researcher = await issue(/^AI agent/, "Researcher");
  const writer = await issue(/^AI agent/, "Writer");
  await issue(/^Family/, "Ibu");

  const payApi = async (link: string, amount: string) => {
    const ctx = await browser.newContext();
    const holder = await ctx.newPage();
    await holder.goto(link);
    await holder.getByRole("button", { name: "Pay", exact: true }).click();
    await holder.getByRole("button", { name: /Data API/ }).click();
    await holder.keyboard.type(amount);
    await holder.getByRole("button", { name: `Pay ${amount}.00 USDC` }).click();
    await expect(holder.getByText(`${amount}.00 USDC paid to Data API.`)).toBeVisible();
    await ctx.close();
  };
  // The AI agent template pays at most 1 USDC at a time.
  await payApi(researcher, "1");
  await payApi(researcher, "1");
  await payApi(writer, "1");

  await page.goto("/agents");
  // Each agent's row in the table; the chart's split below names them too.
  await expect(page.getByRole("link", { name: /^Researcher/ })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole("link", { name: /^Writer/ })).toBeVisible();
  await expect(page.getByText("Ibu")).toHaveCount(0);
  // The service row adds both agents up: 2 + 1.
  const row = page.getByRole("row", { name: /Data API/ });
  await expect(row.getByRole("cell").last()).toHaveText("3.00", { timeout: 90_000 });

  // The chart's column for today is both agents stacked, 2 + 1, and the split names each.
  const today = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  await expect(page.getByRole("button", { name: `${today}: 3.00 USDC` })).toBeVisible();
  await expect(page.getByText("Daily limits together", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "30 days" }).click();
  await expect(page.getByRole("button", { name: `${today}: 3.00 USDC` })).toBeVisible();
  await page.screenshot({ path: "test-results/agents-daily-phone.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await expect(page.getByRole("button", { name: `${today}: 3.00 USDC` })).toBeVisible({
    timeout: 90_000,
  });
  await page.screenshot({ path: "test-results/agents-daily-desktop.png", fullPage: true });
});
