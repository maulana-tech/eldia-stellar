import { TESTNET } from "@eldia/stellar";
import { loadPayees, removePayee, savePayee } from "../payees";
import { STORAGE } from "../storage";

const A = TESTNET.card_policy;
const B = TESTNET.merchant_registry;

beforeEach(() => window.localStorage.clear());

test("a saved payee is kept, and saving the address again renames it", () => {
  savePayee({ name: "Budi", address: A });
  savePayee({ name: "Rina", address: B });
  expect(loadPayees().map((p) => p.name)).toEqual(["Budi", "Rina"]);
  savePayee({ name: "Pak Budi", address: A });
  expect(loadPayees()).toEqual([
    { name: "Pak Budi", address: A },
    { name: "Rina", address: B },
  ]);
});

test("a blank name or a bad address is not saved", () => {
  savePayee({ name: "  ", address: A });
  savePayee({ name: "X", address: "not an address" });
  expect(loadPayees()).toEqual([]);
});

test("removing one leaves the others, and junk in storage reads as nothing", () => {
  savePayee({ name: "Budi", address: A });
  savePayee({ name: "Rina", address: B });
  expect(removePayee(A)).toEqual([{ name: "Rina", address: B }]);
  window.localStorage.setItem(STORAGE.payees, "{not json");
  expect(loadPayees()).toEqual([]);
});
