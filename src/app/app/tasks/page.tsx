import type { Metadata } from "next";
import { TasksView } from "@/components/modules/tasks/tasks-view";

export const metadata: Metadata = { title: "Task Manager" };
export default function Page() {
  return <TasksView />;
}
