import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header } from "../components/Header";
import { Nav } from "../components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Eldia docs", template: "%s · Eldia docs" },
  description: "A USDC account that hands out cards, each with rules the network enforces.",
};

/** The header across the top, the sidebar on the left, and the page. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <Header />
        <div className="mx-auto grid max-w-[1400px] lg:grid-cols-[15.5rem_minmax(0,1fr)]">
          <aside className="hidden border-r border-line lg:block">
            <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto px-3 py-8">
              <Nav />
            </div>
          </aside>
          <main id="main" className="min-w-0 px-5 py-10 sm:px-10 lg:px-14 lg:py-12">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
