import type { Metadata } from "next";
import { TradingDaysView } from "@/components/modules/trading/trading-days-view";

export const metadata: Metadata = { title: "Días tradeados" };
export default function Page() {
  return <TradingDaysView />;
}
