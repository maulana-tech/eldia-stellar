import { TradeScreen } from "../../../components/market/TradeScreen";
import { SubHeader } from "../../../components/ui/SubHeader";

export default function TradePage() {
  return (
    <div className="flex flex-col">
      <SubHeader title="Trade" />
      <TradeScreen />
    </div>
  );
}
