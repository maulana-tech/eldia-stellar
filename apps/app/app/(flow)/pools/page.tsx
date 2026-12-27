import { PoolsScreen } from "../../../components/market/PoolsScreen";
import { SubHeader } from "../../../components/ui/SubHeader";

export default function PoolsPage() {
  return (
    <div className="flex flex-col">
      <SubHeader title="Pools" />
      <PoolsScreen />
    </div>
  );
}
