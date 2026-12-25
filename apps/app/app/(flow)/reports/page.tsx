"use client";
import { ReportView } from "../../../components/report/ReportView";
import { SubHeader } from "../../../components/ui/SubHeader";
import { useWallet } from "../../../hooks/useWallet";

/** The owner's own report, inside the app, with the link to send. */
export default function ReportsPage() {
  const { address } = useWallet();
  return (
    <div className="pb-8">
      <SubHeader title="Report" />
      {address ? <ReportView address={address} /> : null}
    </div>
  );
}
