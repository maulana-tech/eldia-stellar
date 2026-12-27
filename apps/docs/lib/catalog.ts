/**
 * The docs, in order. One list decides the sidebar, the routes, the previous and next links and the
 * search index, so none of them can disagree with the others.
 *
 * A page is made of markdown pieces. Pages written for a reader live in `apps/docs/content/`. Pages
 * about running, deploying and the project's own record are read straight from the files those
 * already live in (`README.md`, `DEMO.md`, `docs/stellar/HACKATHON.md`), cut at their `## `
 * headings, so the site and the repository cannot say different things.
 *
 * `CLAUDE.md` is deliberately not a source. It carries instructions for whoever is working on the
 * code, which is an internal document even where its architecture writing is good. What a reader
 * needs from it is written for them in `content/`.
 */

export type Source = {
  /** From the repository root. */
  file: string;
  /** The text before the first `## `, without the file's own `# ` title. */
  preamble?: boolean;
  /** `## ` headings to include, exactly as written, in this order. `*` is every one. */
  sections?: string[];
};

export type DocPage = {
  /** The URL path; "" is the index. */
  slug: string;
  title: string;
  /** One line under the title, the page's description and its search result. */
  summary: string;
  sources: Source[];
};

export type DocGroup = { title: string; pages: DocPage[] };

/** A page written for this site, every section of it. */
const own = (name: string): Source[] => [
  { file: `apps/docs/content/${name}.md`, preamble: true, sections: ["*"] },
];
const README = "README.md";

export const DOCS: DocGroup[] = [
  {
    title: "Getting started",
    pages: [
      {
        slug: "",
        title: "Introduction",
        summary: "A USDC account that hands out cards, each with rules the network enforces.",
        sources: own("introduction"),
      },
      {
        slug: "quickstart",
        title: "Quickstart",
        summary: "Open an account on testnet, add test USDC, issue a card and pay with it.",
        sources: own("quickstart"),
      },
      {
        slug: "concepts",
        title: "Core concepts",
        summary: "The account, its rules, cards, pockets, keys and amounts.",
        sources: own("concepts"),
      },
    ],
  },
  {
    title: "Using Eldia",
    pages: [
      {
        slug: "account",
        title: "Your account",
        summary: "Open it with a passkey or your own Stellar wallet, and find it again anywhere.",
        sources: own("account"),
      },
      {
        slug: "cards",
        title: "Cards and limits",
        summary: "Templates, limits, shops, expiry, freezing, and a card with its own balance.",
        sources: own("cards"),
      },
      {
        slug: "approvals",
        title: "Approvals",
        summary: "Larger payments that wait for the owner, signed from two devices.",
        sources: own("approvals"),
      },
      {
        slug: "moving-money",
        title: "Moving money",
        summary: "Add money, send, bring USDC from another chain, cash out to a bank.",
        sources: own("moving-money"),
      },
      {
        slug: "markets",
        title: "Markets",
        summary: "Trade, swap and the pools: six assets on Soroswap, owner only.",
        sources: own("markets"),
      },
      {
        slug: "getting-paid",
        title: "Getting paid and paying shops",
        summary: "A code on the counter, a shop paid in XLM, subscriptions and standing orders.",
        sources: own("getting-paid"),
      },
      {
        slug: "agents",
        title: "AI agents",
        summary: "A card an agent holds, paying per request over x402, stopped by the network.",
        sources: own("agents"),
      },
      {
        slug: "recovery",
        title: "Recovery",
        summary: "Trusted contacts who can move the account to a new device, and nothing else.",
        sources: own("recovery"),
      },
      {
        slug: "activity",
        title: "Activity, alerts and reports",
        summary: "What every card did, refusals included, and a read-only report to share.",
        sources: own("activity"),
      },
    ],
  },
  {
    title: "How it works",
    pages: [
      {
        slug: "architecture",
        title: "Architecture",
        summary: "The browser signs, the relayer pays the fee, the account decides.",
        sources: [
          ...own("architecture"),
          { file: README, sections: ["How it works under the hood"] },
        ],
      },
      {
        slug: "security",
        title: "Security model",
        summary: "Which keys exist, where each lives, and what each can and cannot do.",
        sources: own("security"),
      },
      {
        slug: "refusals",
        title: "Refusals",
        summary: "Every reason the network can refuse a payment, and what the app says.",
        sources: own("refusals"),
      },
      {
        slug: "contracts",
        title: "Contracts and ids",
        summary: "The Soroban contracts and every id on testnet.",
        sources: [...own("contracts"), { file: README, sections: ["Live on testnet"] }],
      },
    ],
  },
  {
    title: "Developers",
    pages: [
      {
        slug: "api",
        title: "API reference",
        summary: "Every route the relayer and read API serve, and what each returns.",
        sources: own("api"),
      },
      {
        slug: "signing",
        title: "Signing a call",
        summary: "Prepare, sign and submit from your own code with @eldia/stellar.",
        sources: own("signing"),
      },
      {
        slug: "x402",
        title: "Paid APIs over x402",
        summary: "The 402 exchange an agent card pays through, and how to serve one.",
        sources: own("x402"),
      },
      {
        slug: "run",
        title: "Run it locally",
        summary: "Install, start the API and the app, and run every check on testnet.",
        sources: [{ file: README, sections: ["How to run"] }],
      },
      {
        slug: "deploying",
        title: "Deploying",
        summary: "The web apps on Vercel, the API and identity service on a server.",
        sources: [{ file: README, sections: ["Deploying"] }],
      },
    ],
  },
  {
    title: "Project",
    pages: [
      {
        slug: "limits",
        title: "What it does not do yet",
        summary: "The honest list, and what each item depends on.",
        sources: [{ file: README, sections: ["What it does not do yet"] }],
      },
      {
        slug: "demo",
        title: "Demo runbook",
        summary: "The sequence, the commands, and what not to claim.",
        sources: [{ file: "DEMO.md", preamble: true, sections: ["*"] }],
      },
      {
        slug: "hackathon",
        title: "Facts and decisions",
        summary: "Deployed ids, checked facts about Stellar and OpenZeppelin, and what is open.",
        sources: [{ file: "docs/stellar/HACKATHON.md", preamble: true, sections: ["*"] }],
      },
    ],
  },
];

export const ALL_PAGES: DocPage[] = DOCS.flatMap((g) => g.pages);

export const pageFor = (slug: string): DocPage | undefined =>
  ALL_PAGES.find((p) => p.slug === slug);

export const hrefOf = (slug: string) => `/${slug}`;

export const groupOf = (page: DocPage) => DOCS.find((g) => g.pages.includes(page));

/** The pages either side, for the links at the foot of a page. */
export function neighbours(slug: string) {
  const i = ALL_PAGES.findIndex((p) => p.slug === slug);
  return {
    previous: i > 0 ? (ALL_PAGES[i - 1] ?? null) : null,
    next: i >= 0 && i < ALL_PAGES.length - 1 ? (ALL_PAGES[i + 1] ?? null) : null,
  };
}

/** Where a link to a whole repository file goes on this site, when a page shows it. */
export const LINKS: Record<string, string> = {
  "README.md": "/",
  "DEMO.md": "/demo",
  "docs/stellar/HACKATHON.md": "/hackathon",
};

/**
 * Where repository files live on the web: NEXT_PUBLIC_REPO_URL is the repository's address
 * (`https://github.com/<owner>/<repo>`; a `/blob/main` ending is accepted too). Unset, a link to a
 * file this site does not show stays plain text rather than pointing at somebody else's repository.
 */
export const REPO = (process.env.NEXT_PUBLIC_REPO_URL ?? "").replace(/\/blob\/main\/?$/, "");
export const blob = (file: string) => (REPO ? `${REPO}/blob/main/${file}` : "");

/** The cardholder app, for the header. Unset hides the link. */
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "";
