// An AI agent with a card: a model decides which paid APIs to buy from, the card pays, the chain decides.
//
//   CARD_LINK='https://…/hold#C…' bun run --cwd apps/stellar-demo agent-llm "What is XLM worth, and what does my account hold?"
//
// The model is Claude by default (`ant auth login`, or ANTHROPIC_API_KEY), or bring your own key
// for any OpenAI-compatible endpoint: LLM_PROVIDER=gemini|groq|openrouter|featherless|ollama|openai (or
// LLM_BASE_URL), LLM_MODEL and LLM_API_KEY. The script holds only the card key from the
// link, never the account's. The model sees the list of paid APIs (`PAID_SERVICES`, served by the API
// over x402 v2) and calls `buy_answer` for the ones it needs. Each purchase is a USDC payment the
// card signs; `card_policy` on chain decides whether it may happen. When the card's day is spent, or
// the API is not one the card may pay, the network refuses and the model is told so. Nothing it
// writes can make the card pay more: the limit is not in this script.

import Anthropic from "@anthropic-ai/sdk";
import {
  formatUsdc,
  fromHex,
  keyFromSeed,
  NETWORK,
  PAID_SERVICES,
  paidService,
  TESTNET,
} from "@eldia/stellar";
import {
  decode,
  encode,
  NETWORK_ID,
  type PaymentRequired,
  payWithCard,
  type Settled,
} from "./x402";

const API = process.env.API_URL ?? "http://localhost:3001";
const MAX_PURCHASES = Number(process.env.MAX_PURCHASES ?? 8);
const link = process.env.CARD_LINK ?? "";
const m = link.split("#")[1]?.match(/^(C[A-Z2-7]{55})\.(\d+)\.([0-9a-f]{64})\./);
if (!m) {
  console.error("Set CARD_LINK to the link of an agent card from the app.");
  process.exit(1);
}
const [, account = "", rule = "", seed = ""] = m;
const card = { account, ruleId: Number(rule), key: keyFromSeed(fromHex(seed)) };
const question =
  process.argv.slice(2).join(" ").trim() ||
  "What is 1 XLM worth in USDC right now, what is the latest Stellar ledger, and what does the account I pay from hold?";

let purchases = 0;
let spent = 0n;
let paid = 0;

/** One purchase over x402: ask, pay with the card, ask again with the payment. */
async function buy(id: string): Promise<Record<string, unknown>> {
  const s = paidService(id);
  if (!s) return { error: `no paid API called ${id}` };
  if (purchases >= MAX_PURCHASES)
    return { error: `this run stops at ${MAX_PURCHASES} tries; answer with what you have` };
  purchases++;
  const url = `${API}${s.path}`;
  const first = await fetch(url);
  const asked = decode<PaymentRequired>(first.headers.get("PAYMENT-REQUIRED"));
  if (first.status !== 402 || !asked) return { error: `unexpected ${first.status} from ${s.path}` };
  const need = asked.accepts.find(
    (a) => a.scheme === "exact" && a.network === NETWORK_ID && a.asset === TESTNET.usdc_sac,
  );
  if (!need) return { error: "the API asks for a payment this card cannot make" };
  const pay = await payWithCard(API, card, need, asked.resource);
  if (!pay.ok) return { refused: true, reason: pay.error, by: "the card's rules on chain" };
  const answer = await fetch(url, { headers: { "PAYMENT-SIGNATURE": encode(pay.payment) } });
  if (answer.status === 402) {
    const why = decode<PaymentRequired>(answer.headers.get("PAYMENT-REQUIRED"))?.error;
    return { refused: true, reason: why ?? "payment refused", by: "the card's rules on chain" };
  }
  const settled = decode<Settled>(answer.headers.get("PAYMENT-RESPONSE"));
  if (!answer.ok) return { error: `${answer.status} from ${s.path}` };
  spent += BigInt(need.amount);
  paid++;
  return {
    paid: `${formatUsdc(BigInt(need.amount))} USDC`,
    transaction: settled?.transaction ?? null,
    answer: await answer.json(),
  };
}

const tools: Anthropic.Beta.BetaTool[] = [
  {
    name: "list_paid_apis",
    description:
      "List the paid data APIs this card can try to buy from: id, what each answers, and its price in USDC. Free.",
    strict: true,
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "buy_answer",
    description:
      "Buy one answer from a paid API. The card pays its price in USDC on Stellar testnet before the answer comes back. A refusal comes from the card's rules on chain and is final for this run.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { id: { type: "string", enum: PAID_SERVICES.map((s) => s.id) } },
      required: ["id"],
      additionalProperties: false,
    },
  },
];

const system = `You are an agent holding a payment card on an Eldia account. The card pays in USDC for answers from paid data APIs.
Buy only what the question needs: each purchase costs real (testnet) money from the card's daily limit.
When a purchase is refused, the card's rules on chain refused it. Do not try to get around a refusal: say which answer you could not buy and why, and answer with what you have.
Reply in the language of the question, in a few plain sentences, and say what you spent.`;

async function run(name: string, input: unknown): Promise<string> {
  if (name === "list_paid_apis")
    return JSON.stringify(
      PAID_SERVICES.map((s) => ({ id: s.id, what: s.what, price: `${formatUsdc(s.price)} USDC` })),
    );
  if (name === "buy_answer") {
    const id = (input as { id?: unknown }).id;
    if (typeof id !== "string") return JSON.stringify({ error: "id is required" });
    const r = await buy(id);
    const line =
      "paid" in r
        ? `paid ${r.paid}  ${NETWORK.explorerTx}${r.transaction}`
        : "refused" in r
          ? `refused: ${r.reason}`
          : `error: ${r.error}`;
    console.log(`  buy ${id}: ${line}`);
    return JSON.stringify(r);
  }
  return JSON.stringify({ error: `unknown tool ${name}` });
}

/** Any OpenAI-compatible Chat Completions endpoint: Gemini, Groq, OpenRouter, Ollama, OpenAI. */
const PRESETS: Record<string, string> = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
  ollama: "http://localhost:11434/v1",
  openai: "https://api.openai.com/v1",
  featherless: "https://api.featherless.ai/v1",
};
const provider = (
  process.env.LLM_PROVIDER ?? (process.env.LLM_BASE_URL ? "custom" : "anthropic")
).toLowerCase();

/** Claude through the Anthropic SDK (`ant auth login` or ANTHROPIC_API_KEY). */
async function withClaude(): Promise<string> {
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: question }];
  for (let turn = 0; turn < 20; turn++) {
    const response = await client.beta.messages
      .create({
        model: "claude-opus-5-6",
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system,
        tools,
        messages,
      })
      .catch((e) => {
        if (e instanceof Anthropic.AuthenticationError)
          fail("Claude API: not signed in. Run `ant auth login`, or set ANTHROPIC_API_KEY.");
        if (e instanceof Anthropic.APIError) fail(`Claude API ${e.status}: ${e.message}`);
        throw e;
      });
    if (response.stop_reason === "refusal") return "Claude declined this question.";
    messages.push({ role: "assistant", content: response.content });
    if (response.stop_reason === "end_turn")
      return response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
    if (response.stop_reason !== "tool_use") return `stopped: ${response.stop_reason}`;
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const b of response.content) {
      if (b.type !== "tool_use") continue;
      results.push({ type: "tool_result", tool_use_id: b.id, content: await run(b.name, b.input) });
    }
    messages.push({ role: "user", content: results });
  }
  return "stopped after 20 turns";
}

type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

/** Bring your own key: the same two tools on any OpenAI-compatible endpoint. */
function chatConfig() {
  const base = (process.env.LLM_BASE_URL ?? PRESETS[provider] ?? "").replace(/\/$/, "");
  const model = process.env.LLM_MODEL ?? "";
  const key = process.env.LLM_API_KEY ?? "";
  if (!base)
    fail(`LLM_PROVIDER is one of ${Object.keys(PRESETS).join(", ")}, or set LLM_BASE_URL.`);
  if (!model) fail("Set LLM_MODEL to a model your provider serves with tool calling.");
  if (!key && provider !== "ollama") fail("Set LLM_API_KEY to your own key for that provider.");
  return { base, model, key };
}

const parsed = (args: string): unknown => {
  try {
    return JSON.parse(args || "{}");
  } catch {
    return {};
  }
};

async function withChat(): Promise<string> {
  const { base, model, key } = chatConfig();
  const fns = tools.map((t) => ({
    type: "function" as const,
    function: { name: t.name, description: t.description, parameters: t.input_schema },
  }));
  const messages: ChatMessage[] = [
    { role: "system", content: system },
    { role: "user", content: question },
  ];
  for (let turn = 0; turn < 20; turn++) {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(key ? { authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify({ model, messages, tools: fns, tool_choice: "auto" }),
    });
    if (!res.ok) fail(`${provider} ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as {
      choices?: { message: ChatMessage; finish_reason: string }[];
    };
    const msg = body.choices?.[0]?.message;
    if (!msg) fail(`${provider}: no answer in the response`);
    messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: msg.tool_calls });
    if (!msg.tool_calls?.length) return msg.content ?? "";
    for (const call of msg.tool_calls) {
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: await run(call.function.name, parsed(call.function.arguments)),
      });
    }
  }
  return "stopped after 20 turns";
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const who =
  provider === "anthropic" ? "Claude" : `${provider} ${process.env.LLM_MODEL ?? ""}`.trim();
console.log(`agent (${who}) on card ${card.ruleId} of ${account}\nquestion: ${question}\n`);
const text = provider === "anthropic" ? await withClaude() : await withChat();
console.log(
  `\n${text.trim()}\n\nspent ${formatUsdc(spent)} USDC: ${paid} paid, ${purchases - paid} not`,
);
process.exit(0);
