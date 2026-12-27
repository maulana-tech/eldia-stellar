import { Doto, Geist } from "next/font/google";

/**
 * The app's face is the landing's, Geist, so the two read as one product. Self-hosted by Next at
 * build time, like Doto below. Variable, so the landing's light display weight is there too.
 */
export const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

/**
 * The figures on the desktop tiles: a dot-matrix face, Lana's choice. Self-hosted by Next at build
 * time like any `next/font/google` face, so no request leaves for Google from a visitor's browser.
 */
export const doto = Doto({
  subsets: ["latin"],
  // The variable face: its weight axis is what makes the dots large enough to read at a tile's size.
  axes: ["ROND"],
  variable: "--font-doto",
  display: "swap",
});
