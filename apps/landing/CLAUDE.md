# @eldia/landing

Next.js 16 (App Router, Turbopack) + React 18 + Tailwind 3. Marketing site for
Eldia: a USDC account that hands out cards with rules the network enforces.

```bash
bun run dev        # localhost:3002 (the app has :3000)
bun run build
bun run typecheck
```

Next 16 still accepts React 18 as a peer, which is why this app is on 18 while
the rest of the ecosystem has moved. Do not bump React without checking
`useInView` in `src/App.tsx`: React 19 changes what `useRef<T>(null)` returns and
that signature breaks first.

## Shape of the page

`src/app/page.tsx` is a `"use client"` shell that renders `src/App.tsx`. Almost
everything lives in that one file; only the newer sections are split out under
`src/components/`.

The page opens on a **scroll-locked hero**. There is no document scroll until an
intro video has played: a wheel/touch state machine runs `idle → playing → done`,
and `Content` is not mounted at all until then (`{unlocked && <Content />}`).

**This is the thing that will waste your time.** Every section below the hero is
absent from the DOM and from the server-rendered HTML until the intro finishes.
Do not conclude a section is broken because `curl` cannot find it. To reach it in
a browser, scroll once on the hero and wait about five seconds.

Order once unlocked:

```
ChatDemoSection    typed transcript, buying a coffee
SpendSection       pinned: a hand raises a phone paying a shop's QR code (QrPhoneSection), Eldia's notices around it
ReachSection       pinned while it scrolls through 8 places in a curved WebGL carousel (`ui/curved-lens-carousel.tsx`, photos in `public/places/`); the page scroll sets the slide
FeaturesSection    four columns, hairline rule, icon card each
MoreSection        what else the account does (MORE): sticky heading, numbered hairline rows
StartSection       "How it works": three steps on testnet (STEPS), and the button to the app
InsightsSection    "The short version": three stat tiles on a 2x2 grid (`ui/fluid-expanding-grid.tsx`), the full width under the title, one takes its row when pressed
AgentSection       an AI agent paying per request (x402): plays once in view, "Run it again"
ClosingFooter      the FAQ as a split panel (`ui/split-faq.tsx`): numbered questions, the open one's picture beside it (hidden on a phone), then the closing card and the footer
```

## Copy

Plain, second person, concrete. Say what happens to the reader's money and stop.
Two rules that are not negotiable:

**No em dashes.** Use a full stop when it is two sentences, a comma for a pause,
a colon when the second half explains the first. This started here and now applies
to anything written for this project, comments included.

**No technical talk in the marketing copy.** Contracts, proofs, attestation and
test counts belong in the README, not on this page. A visitor cares what happens
to their money, not how it is proved.

**There are no testimonials.** The placeholder quotes are gone, replaced by
`AgentSection`. Do not bring back an invented quote: a quote goes on this page only
with the real person and company who said it.

**`AgentSection` shows what the API really does.** The API names and prices are
`PAID_SERVICES` in `@eldia/stellar` (Data API 0.50, Ledger API 0.10); the 2.00
budget is the sample's own. What it plays is what `bun run --cwd apps/api live:x402`
checks: paid until the budget is used, then refused, and an API not on the card
refused outright. If the API's names or prices change, change them here too. The "402" on each call and "Paid over x402" are the one place this page names
a protocol, on purpose: it is the agent feature's whole point.

Marketing copy is free to be warm, but a number on this page should be one a
reader could go and check. The counter's headline is the six Stellar wallets the app
lists; it used to be an invented payment count.

**The "Get Eldia Card" buttons open the app** at `NEXT_PUBLIC_APP_URL` (`src/app-url.ts`), in a new
tab. The footer's GitHub link appears only when `NEXT_PUBLIC_REPO_URL` is set.

## Things that will bite you

**Assets are remote and hardcoded.** Hero imagery comes from a Higgs CDN. (The stat
cards and the FAQ use pictures from `public/` only.) There is no local fallback: offline, or
the day those URLs move, those sections render empty. Everything under `public/`
is ours and safe.

**Video needs `muted` set through a ref**, not only as a JSX prop. React does not
reliably reflect it as a DOM attribute, and an unmuted video is blocked from
autoplaying. Any new `<video>` that autoplays needs it.

**The counter's globe is our own canvas** (`ui/geo-globe.tsx`): the land is
`ui/geo-globe-land.ts`, dots generated once from `dotted-map`, and the routes in
`CounterSection.tsx` are illustrative, not traffic. The carousel's photos are
Unsplash, kept locally; its slides' copy is in `PLACES_SLIDES` in `App.tsx`.

**The QR section's phone screen is HTML, not a picture** (`components/QrPhoneSection.tsx`).
`public/hand-phone.webp` is an Unsplash photo (Airalo, Unsplash License) cut out, with its screen
painted black; the screen is laid over it at `SCREEN` (percent of the picture) and scaled from a
345px layout. Scroll picks the step (scan, price, paying, paid), each arriving by a short
transition. The notices use the API's own sentences (`apps/api/src/notices.ts`) and the
registry's shop names; the amounts and the shop are an illustration. `public/sample-qr.svg`
reads "Eldia sample QR. Not a payment code." Changing the photo means measuring `SCREEN` again.

**On Vercel this site holds the app too.** `next.config.ts` passes every `/app/...` request to the
app's own Vercel project (`APP_ZONE_URL`), which is built with `basePath: "/app"`, so the domain
https://eldia-money.vercel.app is both. Unset locally: nothing is passed on, and the app runs on
:3000. `NEXT_PUBLIC_APP_URL` (the "Get Eldia Card" buttons) is `https://eldia-money.vercel.app/app`.

**File extensions must match the bytes.** Next sets `Content-Type` from the
extension. Two icons arrived as WebP named `.avif` and were renamed; check with
`file` before adding an asset, not by trusting the name.

**Biome lints this workspace.** `bun run lint` runs from the repo root and it is
strict: no `any`, no unused anything, `type` required on every button, a11y rules
on. `noUnknownAtRules` is switched off for this app's CSS only, because Tailwind
3 directives are not at-rules Biome knows.

**There is no local webfont.** `.font-helvetica-neue` is a system stack only.
An earlier `@font-face` pointed at a `/fonts/` file that was never in the repo
and 404'd on every load; it was removed and nothing about the rendering changed.

**Global `* { font-family: Geist }` beats Tailwind font classes** on child
elements. That is why `.font-helvetica-neue` in `index.css` uses a descendant
selector rather than living in `tailwind.config.js`.

**This app runs on :3002, `apps/app` on :3000.** They used to share :3000, and the
one that lost started elsewhere or died. The app's sidebar logo opens this site at
`NEXT_PUBLIC_LANDING_URL` (default `http://localhost:3002`). If a page you expect looks like a
different product entirely, check which server actually holds the port before
debugging the page, `lsof -nP -iTCP:3000 -sTCP:LISTEN` and read the process cwd.
Pass `--port` explicitly when running both.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
