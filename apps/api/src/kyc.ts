import { env } from "./env";
import type { KycStatus } from "./shape";

/**
 * Identity lives in apps/kyc (Didit). Without KYC_URL nobody is checked, and the answer says so
 * in `unchecked` rather than pretending: a card can be issued, but there is no verified name.
 */
const UNCHECKED: KycStatus = {
  status: "Not checked",
  verified: true,
  sessionId: null,
  name: null,
  updatedAt: null,
  unchecked: true,
};

export async function kycStatus(wallet: string): Promise<KycStatus> {
  if (!env.kycUrl) return UNCHECKED;
  const res = await fetch(`${env.kycUrl}/kyc/status/${wallet}`);
  if (!res.ok) throw new Error(`kyc ${res.status}`);
  return (await res.json()) as KycStatus;
}

export async function kycStart(wallet: string): Promise<{ sessionId: string; url: string }> {
  if (!env.kycUrl) throw new Error("identity checks are not configured on this server");
  const res = await fetch(`${env.kycUrl}/kyc/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  if (!res.ok) throw new Error(`kyc ${res.status}`);
  return (await res.json()) as { sessionId: string; url: string };
}
