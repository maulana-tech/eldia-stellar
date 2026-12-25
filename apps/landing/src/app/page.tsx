"use client";

import App from "@/App";
import { LangProvider } from "@/i18n";

export default function Page() {
  return (
    <LangProvider>
      <App />
    </LangProvider>
  );
}
