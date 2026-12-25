import { expect, test } from "@playwright/test";

/**
 * Recovery, clicked through on testnet, up to the point that matters most: the owner stopping it.
 *
 * The owner names three trusted contacts. Two of them open their links in their own browsers. A
 * fourth browser, standing in for a new phone, asks to take the account over; the two contacts
 * agree, and the chain starts the wait. The owner's Home then says so, and the owner stops it.
 * Finishing after the wait is covered end to end by `apps/api/test/recovery.live.ts`, which can
 * use a 30 second wait; this screen's shortest is five minutes.
 */
test("two contacts start a recovery from their links, and the owner stops it from Home", async ({
  browser,
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Open account" }).first().click();
  await page.waitForURL(/\/home$/);

  // Trusted contacts, from More.
  await page.goto("/contacts");
  await page.getByLabel("Contact 1").fill("Rina");
  await page.getByLabel("Contact 2").fill("Dewi");
  await page.getByLabel("Contact 3").fill("Agus");
  await page.getByRole("button", { name: "5 minutes" }).click();
  await page.getByRole("button", { name: "Save trusted contacts" }).click();
  await expect(page.getByText("Give this to Rina")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/2 of these 3 people/)).toBeVisible();
  const links = await page.locator("code").allTextContents();
  const [rina, dewi] = links.filter((l) => l.includes("/guard#"));
  expect(rina && dewi).toBeTruthy();

  // Each contact opens their link on their own phone.
  const open = async (link: string) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.goto(link);
    await expect(p.getByText("Nothing to agree to.")).toBeVisible();
    return { ctx, p };
  };
  const contactA = await open(rina ?? "");
  const contactB = await open(dewi ?? "");
  const account = (await contactA.p.locator("code").first().textContent()) ?? "";
  expect(account).toMatch(/^C[A-Z2-7]{55}$/);

  // The new phone asks.
  const phoneCtx = await browser.newContext();
  const phone = await phoneCtx.newPage();
  await phone.goto("/recover");
  await phone.getByLabel("Account address").fill(account);
  await phone.getByRole("button", { name: "Ask my trusted contacts" }).click();
  await expect(phone.getByText(/0 of 2 have agreed/)).toBeVisible({ timeout: 30_000 });

  // Two contacts agree; the chain starts the wait.
  await contactA.p.getByRole("button", { name: "Agree" }).click({ timeout: 30_000 });
  await expect(contactA.p.getByRole("button", { name: "You agreed" })).toBeVisible({
    timeout: 60_000,
  });
  await expect(phone.getByText(/1 of 2 have agreed/)).toBeVisible({ timeout: 30_000 });
  // The second agreement meets the threshold and goes to the chain, so that request is done.
  await contactB.p.getByRole("button", { name: "Agree" }).click({ timeout: 30_000 });
  await expect(
    contactB.p.getByText("Done. Enough of you agreed, so the wait has started."),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(contactA.p.getByText("A move to a new device is waiting.")).toBeVisible({
    timeout: 60_000,
  });
  await expect(phone.getByText("Started.")).toBeVisible({ timeout: 30_000 });

  // The owner sees it on Home, and stops it.
  await page.goto("/home");
  // Home renders the phone and desktop layouts together and CSS shows one: scope to the phone's.
  const home = page.getByTestId("home-mobile");
  const warning = home.getByText("Your account is being moved to a new device");
  await expect(warning).toBeVisible({ timeout: 30_000 });
  await home.getByRole("button", { name: "Stop it" }).click();
  await expect(warning).toBeHidden({ timeout: 60_000 });
  // Read back from the chain, from the contact's side: nothing is waiting any more.
  await contactA.p.reload();
  await expect(contactA.p.getByText("Nothing to agree to.")).toBeVisible({ timeout: 30_000 });
  await expect(contactA.p.getByText("A move to a new device is waiting.")).toBeHidden();

  for (const c of [contactA.ctx, contactB.ctx, phoneCtx]) await c.close();
});
