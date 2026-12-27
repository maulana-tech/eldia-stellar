import { fromHex, keyFromSeed } from "@eldia/stellar";
import { beforeEach, expect, test } from "vitest";
import { addHeldCard, rememberIssued } from "../../device";
import { seedFor, seedFromLink } from "../agentRun";

const ACCOUNT = "CCIXCAXGI7UGKRFCTQ7XNYAUKQZKZLJCP3MPXEQ6ZNYU44SZVVMBXIP2";
const POCKET = "CDO7QTUK3Q2UVHVWJD7NSQDYNWAEHGFKAV7HTQX2OGB54AONHG4DVOK7";
const SEED = "ab".repeat(32);
const OTHER = "cd".repeat(32);
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const card = { ruleId: 4, cardKey: hex(keyFromSeed(fromHex(SEED)).publicKey) };

beforeEach(() => localStorage.clear());

test("a card issued here or held here finds its key, and only on its own account", () => {
  expect(seedFor(ACCOUNT, card)).toBeNull();
  rememberIssued(ACCOUNT, 4, fromHex(SEED));
  expect(seedFor(ACCOUNT, card)).toBe(SEED);
  expect(seedFor(POCKET, card)).toBeNull();
  localStorage.clear();
  addHeldCard({ account: POCKET, ruleId: 4, seed: SEED, name: "Agent" });
  expect(seedFor(POCKET, card)).toBe(SEED);
});

test("a kept seed that does not make the card's key is not used", () => {
  rememberIssued(ACCOUNT, 4, fromHex(OTHER));
  expect(seedFor(ACCOUNT, card)).toBeNull();
});

test("a pasted link is taken only when it is this card's", () => {
  const link = `https://eldia.example/app/hold#${ACCOUNT}.4.${SEED}.Agent`;
  expect(seedFromLink(link, ACCOUNT, card)).toEqual({ seed: SEED });
  expect(seedFromLink(`#${ACCOUNT}.4.${SEED}.Agent`, ACCOUNT, card)).toEqual({ seed: SEED });
  expect(seedFromLink("hello", ACCOUNT, card)).toEqual({
    error: "That isn't a card link. Copy it whole, from https to the end.",
  });
  expect(seedFromLink(`#${ACCOUNT}.5.${SEED}.Agent`, ACCOUNT, card)).toEqual({
    error: "That link is for a different card.",
  });
  expect(seedFromLink(`#${POCKET}.4.${SEED}.Agent`, ACCOUNT, card)).toEqual({
    error: "That link is for a different card.",
  });
  expect("error" in seedFromLink(`#${ACCOUNT}.4.${OTHER}.Agent`, ACCOUNT, card)).toBe(true);
});
