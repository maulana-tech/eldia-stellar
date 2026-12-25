/** Hand-written and small on purpose: a dozen routes do not justify a generator. */
const Address = {
  type: "string",
  pattern: "^[GC][A-Z2-7]{55}$",
  example: "CAUCTYBOXI7CUA23KH7RPIEXLTJW65URTWNHAH6L7O7ZA4CNDUKVKNWR",
} as const;
const Units = {
  type: "string",
  description: "USDC base units (7 decimals) as a decimal string",
} as const;
const address = { name: "address", in: "path", required: true, schema: Address } as const;
const id = { name: "id", in: "path", required: true, schema: { type: "string" } } as const;
const json = (description: string, schema: object = { type: "object" }) => ({
  description,
  content: { "application/json": { schema } },
});
const Call = {
  type: "object",
  required: ["contract", "fn", "args"],
  properties: {
    contract: Address,
    fn: { type: "string", example: "transfer" },
    args: { type: "array", items: { type: "string", description: "ScVal, base64 XDR" } },
  },
} as const;

export const openapi = {
  openapi: "3.0.3",
  info: {
    title: "Eldia API",
    version: "0.2.0",
    description:
      "Backend for the Eldia card app on Stellar. Reads card accounts and their cards off Soroban RPC, adds identity from the KYC service, and relays signed calls: it pays the fee and cannot move money, because every payment carries the account's own signature and the card policy checks it on chain.",
  },
  paths: {
    "/health": { get: { summary: "Liveness", responses: { "200": { description: "ok" } } } },
    "/config": {
      get: { summary: "Contracts and the fee payer", responses: { "200": json("Config") } },
    },
    "/merchants": {
      get: { summary: "Merchants in the registry", responses: { "200": json("Merchants") } },
    },
    "/accounts": {
      post: {
        summary: "Open or find the card account owned by a passkey or a device key",
        description:
          "Deterministic. A device key: salt sha256(owner). A passkey: its 65-byte public key, and its 32-byte user id as the salt, so the same passkey finds the same account on another device.",
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  owner: { type: "string", pattern: "^[0-9a-f]{64}$" },
                  passkey: { type: "string", pattern: "^04[0-9a-f]{128}$" },
                  salt: { type: "string", pattern: "^[0-9a-f]{64}$" },
                },
              },
            },
          },
        },
        responses: { "200": json("The account address and whether it was just created") },
      },
    },
    "/swap/quote": {
      get: {
        summary: "Soroswap's price for selling USDC for XLM or back, read from its router",
        parameters: [
          {
            name: "from",
            in: "query",
            required: true,
            schema: { type: "string", enum: ["usdc", "xlm"] },
          },
          { name: "amount", in: "query", required: true, schema: Units },
        ],
        responses: { "200": json("amountOut in base units of the other asset") },
      },
    },
    "/accounts/passkey/{salt}": {
      get: {
        summary: "The account a passkey's user id opens, and the passkey's public key read from it",
        parameters: [{ name: "salt", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": json("Address, whether it exists, and the owner's public key") },
      },
    },
    "/account/{address}": {
      get: {
        summary: "Balance, identity, the account's own card and every card it issued",
        parameters: [address],
        responses: {
          "200": json("Account", { $ref: "#/components/schemas/Account" }),
          "404": { description: "not a card account" },
        },
      },
    },
    "/account/{address}/card": {
      get: {
        summary: "The unmasked card number and CVV",
        parameters: [
          address,
          { name: "rule", in: "query", required: false, schema: { type: "integer" } },
        ],
        responses: { "200": json("Card"), "404": { description: "identity not verified" } },
      },
    },
    "/account/{address}/activity": {
      get: {
        summary:
          "USDC in and out, and what the owner did to each card, over the RPC's 7 day window",
        parameters: [address],
        responses: { "200": json("Activity") },
      },
    },
    "/account/{address}/kyc": {
      post: {
        summary: "Start identity verification",
        parameters: [address],
        responses: { "200": json("Session") },
      },
    },
    "/account/{address}/faucet": {
      post: {
        summary: "Testnet USDC, once every ten minutes",
        parameters: [address],
        responses: { "200": json("Sent"), "429": { description: "too soon" } },
      },
    },
    "/account/{address}/schedules": {
      get: {
        summary: "Standing orders, each with its latest attempts and how many were paid",
        parameters: [address],
        responses: { "200": json("Schedules") },
      },
      post: {
        summary: "Start a standing order with a card made for it, and pay the first one",
        description:
          "Body {account, ruleId, seed, to, amount, periodSecs}, signed by the owner over standingOrderDigest in x-eldia-at, x-eldia-key, x-eldia-signature. The card's rule must say exactly the order (that recipient alone, the amount per payment and per period, that period, no approvers, no expiry) or it is a 400.",
        parameters: [address],
        responses: {
          "200": json("The order and its first attempt"),
          "400": { description: "the card is not exactly the order" },
          "403": { description: "not the owner's signature" },
          "409": { description: "that card already carries an order" },
        },
      },
    },
    "/account/{address}/schedules/{id}/stop": {
      post: {
        summary: "Stop a standing order and forget its key, signed by the owner",
        parameters: [
          address,
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "200": json("The ended order"), "404": { description: "no such order" } },
      },
    },
    "/approvals": {
      post: {
        summary: "A card payment over its threshold, signed by the card, waiting for the owner",
        description:
          "The entry, its expiry, the rule id and the card key's signature over the digest. The signature is checked before the request is kept.",
        responses: { "200": json("The request id") },
      },
    },
    "/approvals/{id}": {
      get: {
        summary: "One request and its status",
        parameters: [id],
        responses: { "200": json("Approval") },
      },
    },
    "/approvals/{id}/approve": {
      post: {
        summary: "The owner's signature: combined with the card's into one entry, then sent",
        parameters: [id],
        responses: { "200": json("Sent"), "422": json("Refused, with the reason") },
      },
    },
    "/approvals/{id}/decline": {
      post: {
        summary: "Decline a waiting payment",
        parameters: [id],
        responses: { "200": json("ok") },
      },
    },
    "/account/{address}/approvals": {
      get: {
        summary: "Payments waiting for the owner, each with the digest to sign",
        parameters: [address],
        responses: { "200": json("Approvals") },
      },
    },
    "/account/{address}/recovery": {
      get: {
        summary: "Trusted contacts, threshold, wait, any recovery under way, and waiting requests",
        description:
          "Read from the chain: the recovery rule and recovery_policy's params and pending entry. Each waiting request carries the digest a contact signs.",
        parameters: [address],
        responses: { "200": json("Recovery") },
      },
    },
    "/recoveries": {
      post: {
        summary: "Ask the trusted contacts to start, or after the wait finish, a move to a new key",
        description:
          "Body {account, step: start | finish, newOwner: {verifier, publicKey}}. Checked against the chain before it is kept: finishing needs a started recovery for the same key.",
        responses: { "200": json("The request id"), "422": json("Refused in simulation") },
      },
    },
    "/recoveries/{id}": {
      get: {
        summary: "One request, who has signed, and its digest",
        parameters: [id],
        responses: { "200": json("Request") },
      },
    },
    "/recoveries/{id}/sign": {
      post: {
        summary: "A trusted contact's signature. Sent once the threshold is met",
        description:
          "Only a key on the recovery rule is accepted, and its ed25519 signature is checked here. Whether the call may happen at all (threshold, wait, key) is recovery_policy's decision on chain.",
        parameters: [id],
        responses: { "200": json("Signed, or sent"), "422": json("Refused, with the reason") },
      },
    },
    "/tx/prepare": {
      post: {
        summary: "Step one of a signed call: the auth entries to sign",
        requestBody: { content: { "application/json": { schema: Call } } },
        responses: { "200": json("Entries to sign"), "422": json("Refused in simulation") },
      },
    },
    "/tx/submit": {
      post: {
        summary: "Step two: send the call with the signed entries",
        description:
          "Simulated again in enforcing mode first, which runs the account's __check_auth and the card policy. A refusal is a 422 with the reason and nothing is broadcast.",
        requestBody: {
          content: {
            "application/json": {
              schema: {
                ...Call,
                properties: {
                  ...Call.properties,
                  auth: { type: "array", items: { type: "string" } },
                },
              },
            },
          },
        },
        responses: { "200": json("Sent, with its hash"), "422": json("Refused, with the reason") },
      },
    },
  },
  components: {
    schemas: {
      Account: {
        type: "object",
        properties: {
          address: Address,
          balance: { type: "object", properties: { units: Units, usdc: { type: "string" } } },
          xlm: { type: "object", properties: { units: Units, xlm: { type: "string" } } },
          eurc: { type: "object", properties: { units: Units, eurc: { type: "string" } } },
          kyc: { type: "object" },
          card: { type: "object" },
          cards: {
            type: "array",
            items: {
              type: "object",
              properties: {
                ruleId: { type: "integer" },
                policy: { ...Address, description: "The card policy its rule names" },
                name: { type: "string" },
                frozen: { type: "boolean" },
                spent: Units,
                available: Units,
                limits: { type: "object" },
                merchants: { type: "array", items: Address },
                categories: { type: "array", items: { type: "string" } },
              },
            },
          },
        },
      },
    },
  },
} as const;

export const docsHtml = (specUrl: string) => `<!doctype html><html><head>
<meta charset="utf-8"><title>${openapi.info.title}</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui.min.css">
</head><body><div id="ui"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-bundle.min.js"></script>
<script>SwaggerUIBundle({url:"${specUrl}",dom_id:"#ui"})</script>
</body></html>`;
