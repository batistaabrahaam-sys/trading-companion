"use client";

import { allow } from "@/lib/iglu/membership";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useAppStore, alive, uid, nowISO } from "@/lib/store";
import { inMonth, isDoneOn, isRecurring } from "@/lib/store/hooks";
import { dayKey } from "@/lib/time";
import type { AIAction, AIRequest, AIResponse, AISnapshot } from "./types";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  actions?: string[];
  error?: boolean;
  at: string;
}

interface ChatState {
  messages: ChatMessage[];
  pending: boolean;
  send: (text: string) => Promise<void>;
  clear: () => void;
}

export function buildSnapshot(): AISnapshot {
  const s = useAppStore.getState();
  const tz = s.settings.timezone;
  const now = new Date();
  const today = dayKey(now, tz);
  return {
    today,
    timezone: tz,
    now: now.toISOString(),
    tasks: alive(s.tasks)
      .filter((t) => inMonth(t, today.slice(0, 7), tz) || (!isRecurring(t) && !!t.dueDate && t.dueDate >= today))
      .filter((t) => isRecurring(t) || !t.completedAt || dayKey(new Date(t.completedAt), tz) >= today)
      .slice(0, 120)
      .map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        category: t.category,
        dueDate: t.dueDate,
        recurring: isRecurring(t),
        doneToday: isDoneOn(t, today, s.settings.weekStartsOn),
        completedAt: t.completedAt,
      })),
    rules: alive(s.rules).slice(0, 100).map((r) => ({ id: r.id, text: r.text, category: r.category, favorite: r.favorite })),
    notes: alive(s.notes)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 60)
      .map((n) => ({ id: n.id, content: n.content.slice(0, 1200), tags: n.tags, createdAt: n.createdAt })),
    sessions: alive(s.sessions).map((x) => ({
      id: x.id,
      name: x.name,
      timezone: x.timezone,
      start: x.start,
      end: x.end,
      days: x.days,
      checklist: x.checklist.map((c) => c.text),
      // the checklist is kept by day of the market, not of the user
      checklistDoneToday: (x.checklistDone[dayKey(now, x.timezone)] ?? []).filter((id) => x.checklist.some((c) => c.id === id)).length,
    })),
    goals: alive(s.goals)
      .filter((g) => g.date === today)
      .map((g) => ({ text: g.text, done: g.done })),
    recaps: alive(s.recaps)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 7)
      .map((r) => ({ date: r.date, reflection: r.reflection, wins: r.wins, lessons: r.lessons, mood: r.mood })),
  };
}

/** Single write path: the model proposes, the client store applies (and sync propagates). */
export function applyActions(actions: AIAction[]): string[] {
  const s = useAppStore.getState();
  const tz = s.settings.timezone;
  const today = dayKey(new Date(), tz);
  const out: string[] = [];
  for (const a of actions) {
    switch (a.type) {
      case "create_note":
        s.create("notes", { content: a.content, tags: a.tags });
        out.push("Nota creada");
        break;
      case "create_task":
        if (!allow("tasks")) break;
        s.create("tasks", {
          title: a.title,
          priority: a.priority,
          category: a.category || "General",
          scope: "daily",
          dueDate: a.dueDate,
          recurrence: a.recurrence,
          completedAt: null,
          completions: [],
        });
        out.push(`Tarea: ${a.title}`);
        break;
      case "create_checklist": {
        const session = a.sessionId ? s.sessions[a.sessionId] : null;
        if (session && !session.deletedAt) {
          s.update("sessions", session.id, {
            checklist: [...session.checklist, ...a.items.map((text) => ({ id: uid(), text }))],
          });
          out.push(`Checklist añadido a ${session.name}`);
        } else {
          for (const text of a.items) s.create("goals", { date: today, text, done: false });
          out.push(`${a.items.length} objetivos de hoy`);
        }
        break;
      }
      case "tag_note": {
        const n = s.notes[a.noteId];
        if (n && !n.deletedAt) {
          s.update("notes", n.id, { tags: Array.from(new Set(a.tags.map((t) => t.toLowerCase()))) });
          out.push("Nota etiquetada");
        }
        break;
      }
      case "save_recap": {
        const existing = alive(s.recaps).find((r) => r.date === a.date);
        if (existing) {
          s.update("recaps", existing.id, {
            reflection: existing.reflection ? `${existing.reflection}\n\n${a.reflection}` : a.reflection,
          });
        } else {
          s.create("recaps", { date: a.date, reflection: a.reflection, wins: "", lessons: "", mood: null });
        }
        out.push(`Recap ${a.date} guardado`);
        break;
      }
    }
  }
  return out;
}

export const useChat = create<ChatState>()(
  persist(
    (set, get) => ({
      messages: [],
      pending: false,
      clear: () => set({ messages: [] }),
      send: async (text) => {
        const content = text.trim();
        if (!content || get().pending) return;
        const userMsg: ChatMessage = { id: uid(), role: "user", content, at: nowISO() };
        set((s) => ({ messages: [...s.messages, userMsg], pending: true }));
        try {
          const history = get()
            .messages.filter((m) => !m.error)
            .slice(-16)
            .map((m) => ({ role: m.role, content: m.content }));
          const body: AIRequest = { messages: history, snapshot: buildSnapshot() };
          const res = await fetch("/api/ai", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          });
          const data = (await res.json().catch(() => ({}))) as Partial<AIResponse> & { error?: string };
          if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
          const applied = applyActions(data.actions ?? []);
          set((s) => ({
            messages: [...s.messages, { id: uid(), role: "assistant", content: data.reply || "…", actions: applied, at: nowISO() }],
          }));
        } catch (e) {
          set((s) => ({
            messages: [
              ...s.messages,
              {
                id: uid(),
                role: "assistant",
                content: e instanceof Error ? e.message : "No se pudo contactar con el asistente.",
                error: true,
                at: nowISO(),
              },
            ],
          }));
        } finally {
          set({ pending: false });
        }
      },
    }),
    {
      name: "trading-companion-chat",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ messages: s.messages.slice(-60) }),
      skipHydration: true,
    },
  ),
);
