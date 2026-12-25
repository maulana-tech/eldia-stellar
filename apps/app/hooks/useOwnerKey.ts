"use client";
import { useEffect, useState } from "react";
import { loadOwnerKey, type OwnerKey } from "../lib/device";

/**
 * The owner's signer on this device, a passkey or a browser key, read after mount: localStorage
 * does not exist during server rendering.
 */
export function useOwnerKey(): OwnerKey | null {
  const [key, setKey] = useState<OwnerKey | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setKey(loadOwnerKey()));
    return () => cancelAnimationFrame(frame);
  }, []);
  return key;
}
