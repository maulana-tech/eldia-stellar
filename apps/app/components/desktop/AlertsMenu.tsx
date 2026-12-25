"use client";
import { useState } from "react";
import { useT } from "../../providers/LanguageProvider";
import { Notices } from "../home/Notices";
import { Dropdown } from "../ui/Dropdown";

/**
 * The alerts in the desktop top bar: a bell that opens what the cards did lately and the switch
 * for this device's notifications. On a phone the alerts stay on Home.
 */
export function AlertsMenu() {
  const [open, setOpen] = useState(false);
  const t = useT();
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={t("Alerts")}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`grid h-8 w-8 place-items-center rounded-[8px] border border-line bg-card text-ink-2 transition-colors hover:bg-pill ${
          open ? "bg-pill" : ""
        }`}
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      </button>
      <Dropdown
        open={open}
        onClose={() => setOpen(false)}
        label={t("Alerts")}
        role="dialog"
        width="w-[380px]"
      >
        <h2 className="px-3.5 pb-2 pt-3 text-[14px] font-semibold">{t("Alerts")}</h2>
        <div className="max-h-[420px] overflow-y-auto rounded-[8px] border border-line">
          {open ? <Notices bare /> : null}
        </div>
      </Dropdown>
    </div>
  );
}
