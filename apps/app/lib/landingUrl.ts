/**
 * The marketing site, `apps/landing`, which the sidebar's logo opens. The app's own `/` is the way
 * in (open an account, connect a wallet); the story of the product lives over there. Inlined at
 * build time like every `NEXT_PUBLIC_` value. Unset means the landing's dev server.
 */
export const LANDING_URL = process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:3002";
