/**
 * A request for payment, as a link or a QR code: `/pay#<to>.<units>.<note>`.
 *
 * Nothing in it is secret: who is asking, how much in USDC base units, and a short note. It is a
 * fragment anyway, like a card link, so the note does not end up in a server log. Whoever opens it
 * pays with whatever this device holds (a card given to it, or the owner's own account), and the
 * card policy on chain decides whether that card may pay this payee at all.
 */
export type PayRequest = { to: string; amount: bigint; note: string };

const ADDRESS = /^[CG][A-Z2-7]{55}$/;

export function payLink(origin: string, r: PayRequest): string {
  return `${origin}/pay#${r.to}.${r.amount}.${encodeURIComponent(r.note)}`;
}

/** Reads a link, a bare fragment, or a scanned QR's text. Null for anything else. */
export function parsePayLink(text: string): PayRequest | null {
  const at = text.indexOf("/pay#");
  const frag = at >= 0 ? text.slice(at + 5) : text.replace(/^#/, "");
  const m = frag.match(/^([CG][A-Z2-7]{55})\.([1-9]\d{0,18})(?:\.(.*))?$/);
  if (!m) return null;
  const [, to = "", units = "", note = ""] = m;
  if (!ADDRESS.test(to)) return null;
  let decoded = note;
  try {
    decoded = decodeURIComponent(note);
  } catch {
    // A malformed note still names a payee and an amount.
  }
  return { to, amount: BigInt(units), note: decoded.slice(0, 80) };
}
