import { Doto } from "next/font/google";
import localFont from "next/font/local";

export const switzer = localFont({
  src: [
    { path: "../public/fonts/Switzer-Regular.woff2", weight: "400", style: "normal" },
    { path: "../public/fonts/Switzer-Medium.woff2", weight: "500", style: "normal" },
    { path: "../public/fonts/Switzer-Semibold.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-switzer",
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
