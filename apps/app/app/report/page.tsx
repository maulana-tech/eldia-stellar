"use client";
import { isStellarAddress } from "@eldia/stellar";
import { useEffect, useState } from "react";
import { ReportView } from "../../components/report/ReportView";
import { SubHeader } from "../../components/ui/SubHeader";

/**
 * The report as someone the owner sent it to sees it: `/report#<account>`, no sign-in. The link
 * carries no key, so nobody can spend with it; everything on it could be read off the chain anyway.
 */
export default function ReportPage() {
  const [address, setAddress] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const fromLink = window.location.hash.replace(/^#/, "");
      setAddress(isStellarAddress(fromLink) ? fromLink : null);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-[640px] flex-col bg-bg px-5 pb-10 pt-[52px] lg:max-w-[1200px] lg:px-10">
      <SubHeader title="Account report" />
      {address === null ? (
        <p className="mx-1 lg:mx-0 text-[13.5px] text-muted">This link does not name an account.</p>
      ) : address ? (
        <ReportView address={address} />
      ) : null}
    </main>
  );
}
