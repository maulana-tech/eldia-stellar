import { MERCHANTS, USDC_UNIT } from "@eldia/stellar";

/**
 * The starting points New card offers. Each is only a set of defaults for the form: every field
 * stays editable, and what is issued is whatever the form holds when the owner signs.
 */
export type CardDraft = {
  name: string;
  limit: string;
  periodSecs: number;
  perTx: string;
  /** Payments above this need the owner's approval. Empty means never. */
  approvalAbove: string;
  categories: string[];
  merchants: string[];
  /** Days until the card expires. 0 means never. */
  expiresInDays: number;
};

export type Template = { id: string; title: string; description: string; draft: CardDraft };

const dataApi = MERCHANTS.find((m) => m.category === "software")?.address;

/** Every template's expiry is one the New card screen offers, so picking one never shows a blank. */
export const EXPIRY_CHOICES = [0, 14, 30, 90] as const;

export const TEMPLATES: Template[] = [
  {
    id: "family",
    title: "Family",
    description: "A weekly budget for someone at home, only at the pharmacy and for food",
    draft: {
      name: "Family",
      limit: "50",
      periodSecs: 604_800,
      perTx: "",
      approvalAbove: "",
      categories: ["health", "food"],
      merchants: [],
      expiresInDays: 0,
    },
  },
  {
    id: "agent",
    title: "AI agent",
    description: "A small daily budget for software that pays for itself, at one provider",
    draft: {
      name: "Agent",
      limit: "5",
      periodSecs: 86_400,
      perTx: "1",
      approvalAbove: "",
      categories: [],
      merchants: dataApi ? [dataApi] : [],
      expiresInDays: 30,
    },
  },
  {
    id: "staff",
    title: "Staff",
    description: "A monthly budget for work spending, with your approval on anything large",
    draft: {
      name: "Staff",
      limit: "500",
      periodSecs: 2_592_000,
      perTx: "",
      approvalAbove: "50",
      categories: ["office", "electro", "software"],
      merchants: [],
      expiresInDays: 90,
    },
  },
  {
    id: "travel",
    title: "Trip",
    description: "One budget for a trip that does not refill, and stops working after two weeks",
    draft: {
      name: "Trip",
      limit: "200",
      periodSecs: 0,
      perTx: "",
      approvalAbove: "",
      categories: [],
      merchants: [],
      expiresInDays: 14,
    },
  },
  {
    id: "subscription",
    title: "Subscription",
    description: "One service, up to its monthly price, so a forgotten plan cannot charge more",
    draft: {
      name: "Subscription",
      limit: "20",
      periodSecs: 2_592_000,
      perTx: "20",
      approvalAbove: "",
      categories: [],
      merchants: dataApi ? [dataApi] : [],
      expiresInDays: 0,
    },
  },
  {
    id: "aid",
    title: "Aid",
    description:
      "A monthly allowance for food and medicine, ending with the programme, with a public report",
    draft: {
      name: "Aid",
      limit: "100",
      periodSecs: 2_592_000,
      perTx: "",
      approvalAbove: "",
      categories: ["food", "health"],
      merchants: [],
      expiresInDays: 90,
    },
  },
  {
    id: "custom",
    title: "Start from scratch",
    description: "Set every rule yourself",
    draft: {
      name: "",
      limit: "",
      periodSecs: 604_800,
      perTx: "",
      approvalAbove: "",
      categories: [],
      merchants: [],
      expiresInDays: 0,
    },
  },
];

export const toUnits = (text: string): bigint => {
  const t = text.trim();
  if (!/^\d+(\.\d{0,7})?$/.test(t)) return 0n;
  const [w = "0", f = ""] = t.split(".");
  return BigInt(w) * USDC_UNIT + BigInt(f.padEnd(7, "0") || "0");
};

/** Why a draft cannot be issued yet, or null. Mirrors `card_policy`'s own `InvalidParams` checks so
 *  the owner hears it before signing, not from the network after. */
export function draftProblem(d: CardDraft): string | null {
  if (!d.name.trim()) return "Give the card a name.";
  if (d.name.length > 20) return "Keep the name under 20 characters.";
  if (toUnits(d.limit) <= 0n) return "Set how much the card can spend.";
  const perTx = toUnits(d.perTx);
  if (perTx > toUnits(d.limit)) return "One payment cannot be more than the whole limit.";
  if (d.categories.length + d.merchants.length > 20) return "Twenty places at most.";
  return null;
}
