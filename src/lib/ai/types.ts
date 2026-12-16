import type { Priority, Recurrence } from "@/types/domain";

export type AIAction =
  | { type: "create_note"; content: string; tags: string[] }
  | { type: "create_task"; title: string; priority: Priority; category: string; dueDate: string | null; recurrence: Recurrence }
  | { type: "create_checklist"; title: string; items: string[]; sessionId: string | null }
  | { type: "tag_note"; noteId: string; tags: string[] }
  | { type: "save_recap"; date: string; reflection: string };

export interface AISnapshot {
  today: string;
  timezone: string;
  now: string;
  tasks: { id: string; title: string; priority: Priority; category: string; dueDate: string | null; recurring: boolean; doneToday: boolean; completedAt: string | null }[];
  rules: { id: string; text: string; category: string; favorite: boolean }[];
  notes: { id: string; content: string; tags: string[]; createdAt: string }[];
  sessions: { id: string; name: string; timezone: string; start: string; end: string; days: number[]; checklist: string[]; checklistDoneToday: number }[];
  goals: { text: string; done: boolean }[];
  recaps: { date: string; reflection: string; wins: string; lessons: string; mood: number | null }[];
}

export interface AIRequest {
  messages: { role: "user" | "assistant"; content: string }[];
  snapshot: AISnapshot;
}

export interface AIResponse {
  reply: string;
  actions: AIAction[];
}
