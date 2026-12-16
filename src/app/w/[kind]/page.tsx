import { CompactWidget } from "@/components/widgets/compact-widget";
import type { StudioWidgetKind } from "@/lib/widgets/config";

export default async function Page({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  return <CompactWidget kind={kind as StudioWidgetKind} />;
}
