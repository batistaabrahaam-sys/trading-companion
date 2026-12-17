import type { WidgetStudioConfig } from "@/lib/widgets/config";

export type ID = string;
export type ISODate = string; // YYYY-MM-DD (calendar day in user timezone)
export type ISODateTime = string; // full ISO instant

export interface BaseEntity {
  id: ID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  deletedAt: ISODateTime | null;
}

export type Priority = "high" | "medium" | "low";

export type Recurrence =
  | { type: "none" }
  | { type: "daily" }
  | { type: "weekdays" }
  | { type: "weekly"; days: number[] }; // 0=Sun … 6=Sat

export interface Task extends BaseEntity {
  title: string;
  priority: Priority;
  category: string;
  scope: "daily" | "weekly";
  dueDate: ISODate | null;
  recurrence: Recurrence;
  /** one-off completion instant */
  completedAt: ISODateTime | null;
  /** recurring completions keyed by day */
  completions: ISODate[];
}

export interface Rule extends BaseEntity {
  text: string;
  category: string;
  favorite: boolean;
}

export interface Note extends BaseEntity {
  content: string;
  tags: string[];
}

export interface ChecklistItem {
  id: ID;
  text: string;
}

export interface TradingSession extends BaseEntity {
  name: string;
  timezone: string; // IANA zone of the market
  start: string; // HH:mm in market tz
  end: string; // HH:mm in market tz (may cross midnight)
  days: number[]; // 0=Sun … 6=Sat, in market tz
  color: AccentName;
  checklist: ChecklistItem[];
  /** checklist progress keyed by day → item ids done */
  checklistDone: Record<ISODate, ID[]>;
  reminderMinutes: number | null;
  enabled: boolean;
}

export interface Reminder extends BaseEntity {
  title: string;
  /** HH:mm in user timezone */
  time: string;
  repeat: "once" | "daily" | "weekdays";
  /** only for once */
  date: ISODate | null;
  enabled: boolean;
  lastFiredOn: ISODate | null;
}

export interface DailyGoal extends BaseEntity {
  date: ISODate;
  text: string;
  done: boolean;
}

export interface Recap extends BaseEntity {
  date: ISODate;
  reflection: string;
  wins: string;
  lessons: string;
  mood: 1 | 2 | 3 | 4 | 5 | null;
}

/* ------------------------------ ICT Knowledge ------------------------------ */

/** A YouTube creator registered in ICT Knowledge Engine (profile data always comes from YouTube). */
export interface Creator extends BaseEntity {
  /** what the user registered: @handle, channel URL or UC… id */
  input: string;
  /** resolved by the YouTube Data API; null until first resolved */
  channelId: string | null;
  handle: string | null;
  title: string | null;
  thumbnailUrl: string | null;
}

/** Per-user state of one video: progress, watched, favourite, category overrides. One row per video. */
export interface VideoState extends BaseEntity {
  videoId: string;
  channelId: string;
  videoTitle: string;
  progressSec: number;
  durationSec: number;
  watched: boolean;
  lastWatchedAt: ISODateTime | null;
  favorite: boolean;
  /** user-chosen categories; null = automatic classification */
  categories: string[] | null;
}

/** A note or bookmark tied to a moment of a video. */
export interface VideoNote extends BaseEntity {
  videoId: string;
  channelId: string;
  videoTitle: string;
  kind: "note" | "bookmark";
  content: string;
  /** seconds into the video; null = general note */
  timeSec: number | null;
}

/** One turn of the AI Video Companion conversation. */
export interface VideoMessage extends BaseEntity {
  videoId: string;
  channelId: string;
  role: "user" | "assistant";
  /** user text, or a plain-text rendering of the answer */
  content: string;
  /** structured answer (assistant only) */
  answer: unknown | null;
  mode: string;
}

export type AccentName = "blue" | "emerald" | "cyan" | "violet" | "orange";

export type WidgetId =
  | "next-session"
  | "session-clocks"
  | "tasks"
  | "goals"
  | "notes"
  | "reminders"
  | "rule"
  | "companion"
  | "habits"
  | "activity"
  | "volatility";

export interface Settings {
  displayName: string;
  timezone: string;
  theme: "carbon" | "midnight";
  accent: AccentName;
  notifications: boolean;
  widgets: { id: WidgetId; visible: boolean }[];
  focusMinutes: number;
  weekStartsOn: 0 | 1;
  reduceMotion: boolean;
  /** welcome tour finished or skipped (synced, so it is not shown again on other devices) */
  tourDone: boolean;
  /** Widget Studio (home-screen / desktop widgets) preferences */
  widgetStudio: WidgetStudioConfig;
  updatedAt: ISODateTime;
}

export type EntityCollections = {
  tasks: Task;
  rules: Rule;
  notes: Note;
  sessions: TradingSession;
  reminders: Reminder;
  goals: DailyGoal;
  recaps: Recap;
  creators: Creator;
  videoStates: VideoState;
  videoNotes: VideoNote;
  videoMessages: VideoMessage;
};

export type CollectionName = keyof EntityCollections;
export const COLLECTIONS: CollectionName[] = [
  "tasks",
  "rules",
  "notes",
  "sessions",
  "reminders",
  "goals",
  "recaps",
  "creators",
  "videoStates",
  "videoNotes",
  "videoMessages",
];
