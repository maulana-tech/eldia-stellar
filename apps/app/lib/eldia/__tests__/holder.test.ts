import { compactHolder } from "../holder";

test("keeps a name that already fits", () => {
  expect(compactHolder("Siti Rahmawati")).toBe("Siti Rahmawati");
});

test("collapses middle names to initials rather than cutting the surname off", () => {
  // The real case: CSS truncation gave "Siti Nurhaliza Ra…", losing the one part of a name that
  // identifies anybody.
  expect(compactHolder("Siti Nurhaliza Rahmawati")).toBe("Siti N. Rahmawati");
});

test("falls back to an initial for the given name when initials are not enough", () => {
  expect(compactHolder("Bartholomew Fitzwilliam Cholmondeley")).toBe("B. Cholmondeley");
});

test("keeps the family name when nothing else fits", () => {
  expect(compactHolder("Maximilian Vandersteenwinckelberg")).toBe("Vandersteenwinckelberg");
});

test("leaves a single long name to the ellipsis, since there is nothing to abbreviate", () => {
  expect(compactHolder("Vandersteenwinckelberg")).toBe("Vandersteenwinckelberg");
});

test("survives the blank name an unissued card carries", () => {
  expect(compactHolder("")).toBe("");
  expect(compactHolder("   ")).toBe("");
});
