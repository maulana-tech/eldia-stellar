"use client";
import { ReceivePanel } from "../deposit/ReceivePanel";
import { Drawer } from "../ui/Drawer";

export function ReceiveDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Drawer open={open} onClose={onClose} label="Add money">
      <div className="flex items-center justify-between border-b border-line px-[22px] pb-3.5 pt-5">
        <span className="text-[17px] font-semibold">Add money</span>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="grid h-[34px] w-[34px] place-items-center rounded-[8px] bg-pill text-ink-2"
        >
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="flex-1 overflow-auto px-[22px] py-5">
        <ReceivePanel />
      </div>
    </Drawer>
  );
}
