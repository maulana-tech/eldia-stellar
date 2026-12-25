import { type BrowserContext, expect, type Page, test } from "@playwright/test";

/**
 * The owner as a passkey, on testnet. Chromium's virtual authenticator stands in for Face ID: it
 * holds a real P-256 key, verifies the "user", and signs real WebAuthn assertions, so every
 * signature here goes through `verifier_webauthn` on chain exactly as a phone's would.
 *
 * Covers: opening an account with a passkey, a staff card whose large payments the passkey
 * approves, and signing in on a second device that has only the synced passkey.
 */

async function authenticator(context: BrowserContext, page: Page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return { cdp, authenticatorId };
}

test("a passkey opens the account, approves a staff payment, and signs in on a second device", async ({
  browser,
}) => {
  const ownerContext = await browser.newContext();
  const page = await ownerContext.newPage();
  const owner = await authenticator(ownerContext, page);

  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Open account" }).first().click();
  await page.waitForURL(/\/home$/);
  // The account is owned by the passkey, not a browser key.
  expect(await page.evaluate(() => localStorage.getItem("eldia.passkey.v1"))).toBeTruthy();
  expect(await page.evaluate(() => localStorage.getItem("eldia.device.v1"))).toBeNull();

  await page.goto("/deposit");
  await page.getByRole("button", { name: "Get test USDC" }).click();
  await expect(page.getByText("20.00 USDC arrived")).toBeVisible();

  // Issuing a card is signed by the passkey.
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
  await holder.getByRole("button", { name: "Pay", exact: true }).click();
  await holder.getByRole("button", { name: /Toko Kantor/ }).click();
  await holder.keyboard.type("3");
  await holder.getByRole("button", { name: "Pay 3.00 USDC" }).click();
  await holder.getByRole("button", { name: "Ask the owner to approve" }).click();
  await expect(holder.getByText("Waiting for approval")).toBeVisible();

  // The passkey approves: card signature from the holder, passkey assertion from the owner.
  await page.goto("/home");
  const home = page.getByTestId("home-mobile");
  await home.getByRole("button", { name: "Approve" }).click();
  await expect(home.getByText("Budi wants to pay 3.00 USDC")).toHaveCount(0);
  await expect(home.getByText("17.00 USDC", { exact: true })).toBeVisible();
  await expect(holder.getByText("Approved and paid.")).toBeVisible();

  // A second device with the same (synced) passkey and nothing else.
  const { credentials } = await owner.cdp.send("WebAuthn.getCredentials", {
    authenticatorId: owner.authenticatorId,
  });
  const secondContext = await browser.newContext();
  const second = await secondContext.newPage();
  const synced = await authenticator(secondContext, second);
  for (const credential of credentials) {
    await synced.cdp.send("WebAuthn.addCredential", {
      authenticatorId: synced.authenticatorId,
      credential,
    });
  }
  await second.goto("/");
  await second.getByRole("button", { name: "Skip" }).click();
  await second.getByRole("button", { name: "I already have an account" }).click();
  await second.waitForURL(/\/home$/);
  await expect(
    second.getByTestId("home-mobile").getByText("17.00 USDC", { exact: true }),
  ).toBeVisible();

  // And it can sign: send 1 USDC from the second device with the synced passkey.
  await second.goto("/send");
  await second
    .getByPlaceholder("C… or G…")
    .fill("GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
  await second.getByRole("button", { name: "Continue" }).click();
  await second.keyboard.type("1");
  await second.getByRole("button", { name: "Pay 1.00 USDC" }).click();
  await expect(second.getByText(/1\.00 USDC paid to/)).toBeVisible();
  await second.goto("/home");
  await expect(
    second.getByTestId("home-mobile").getByText("16.00 USDC", { exact: true }),
  ).toBeVisible();

  await Promise.all([ownerContext.close(), holderContext.close(), secondContext.close()]);
});
