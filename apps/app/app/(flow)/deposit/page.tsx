import { ReceivePanel } from "../../../components/deposit/ReceivePanel";
import { SubHeader } from "../../../components/ui/SubHeader";

export default function DepositPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="Add money" />
      <ReceivePanel />
    </div>
  );
}
