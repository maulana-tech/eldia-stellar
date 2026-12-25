import type { Metadata, Viewport } from "next";
import "./globals.css";
import { doto, switzer } from "../lib/fonts";
import { LanguageProvider } from "../providers/LanguageProvider";
import { QueryProvider } from "../providers/QueryProvider";
import { ToastProvider } from "../providers/ToastProvider";
import { WalletProvider } from "../providers/WalletProvider";

export const metadata: Metadata = {
  title: "Eldia",
  description:
    "A USDC account with cards that spend only where, and as much as, you allow. On Stellar.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${switzer.variable} ${doto.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <QueryProvider>
          <WalletProvider>
            <LanguageProvider>
              <ToastProvider>{children}</ToastProvider>
            </LanguageProvider>
          </WalletProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
