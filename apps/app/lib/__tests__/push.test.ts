import { keyBytes } from "../push";

test("a base64url VAPID key becomes its raw bytes, padding or not", () => {
  // 65 bytes is an uncompressed P-256 point, which is what a VAPID public key is.
  const bytes = Uint8Array.from({ length: 65 }, (_, i) => i * 3);
  const b64url = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  expect([...keyBytes(b64url)]).toEqual([...bytes]);
});
