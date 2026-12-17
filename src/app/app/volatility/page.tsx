import type { Metadata } from "next";
import { VolatilityView } from "@/components/modules/volatility/volatility-view";

export const metadata: Metadata = { title: "NQ Volatility Monitor" };
export default function Page() {
  return <VolatilityView />;
}
