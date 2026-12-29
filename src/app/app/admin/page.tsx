import type { Metadata } from "next";
import { AdminView } from "@/components/modules/admin/admin-view";

export const metadata: Metadata = { title: "Panel de administrador" };
export default function Page() {
  return <AdminView />;
}
