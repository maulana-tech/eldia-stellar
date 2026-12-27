import { PortfolioScreen } from "../../../components/market/PortfolioScreen";
import { SubHeader } from "../../../components/ui/SubHeader";

export default function PortfolioPage() {
  return (
    <div className="flex flex-col">
      <SubHeader title="Portfolio" />
      <PortfolioScreen />
    </div>
  );
}
