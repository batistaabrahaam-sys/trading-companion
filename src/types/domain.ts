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
  /** "suspended" pauses the task (hidden from the day and from progress). Absent on older tasks = active. */
  status?: "active" | "suspended";
  /** Times the task has to be done to count as done (counter tasks). Absent or 1 = a plain task. */
  target?: number | null;
  /** Counter progress: per day for recurring tasks, under COUNT_ONCE for one-off tasks. */
  progress?: Record<string, number> | null;
  /** Free-form observations. */
  notes?: string | null;
}

/** What the user sees: En progreso, Hecho or Suspendido. */
export type TaskState = "progress" | "done" | "suspended";

export interface Rule extends BaseEntity {
  text: string;
  category: string;
  favorite: boolean;
}

export interface Note extends BaseEntity {
  content: string;
  tags: string[];
  /** reminder of this note; null or missing = none */
  reminder?: NoteReminder | null;
}

export interface NoteReminder {
  /** next time to notify */
  at: ISODateTime;
  /** once, or every `every` hours / days / weeks / months */
  repeat: "once" | "hours" | "days" | "weeks" | "months";
  every: number;
}

export interface ChecklistItem {
  id: ID;
  text: string;
}

export type SessionFeeling = "confident" | "doubt" | "over" | "fear";
export interface SessionLogEntry {
  done: boolean;
  feeling: SessionFeeling | null;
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
  /** sessions done and how they felt, keyed by day in market tz; missing until the first one */
  log?: Record<ISODate, SessionLogEntry> | null;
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

/* ------------------------------ Music Studio ------------------------------ */
/** A YouTube video as stored in the music library (public metadata from the Data API). */
export interface MusicTrack {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string | null;
  /** seconds; 0 when YouTube did not report it */
  durationSec: number;
}

/** Favorite song. id = stableId("music-fav:" + videoId), so it is unique per video. */
export interface MusicFavorite extends BaseEntity, MusicTrack {}

export interface MusicPlaylist extends BaseEntity {
  name: string;
  description: string;
  tracks: MusicTrack[];
}

/** Last time a video was played. id = stableId("music-hist:" + videoId). */
export interface MusicHistory extends BaseEntity, MusicTrack {
  playedAt: ISODateTime;
  playCount: number;
}

/* -------------------------------- Gym Zone -------------------------------- */
export type MuscleGroup = "chest" | "back" | "shoulders" | "biceps" | "triceps" | "legs" | "abs" | "cardio";

/** Cardio block (only on entries whose muscle is "cardio"). Every field is optional. */
export interface GymCardio {
  minutes: number | null;
  distanceKm: number | null;
  /** 1 easy, 2 moderate, 3 hard */
  intensity: 1 | 2 | 3 | null;
}

export interface GymSet {
  reps: number;
  /** kg; null for bodyweight / calisthenics */
  weightKg: number | null;
}

export interface GymExerciseEntry {
  id: string;
  name: string;
  muscle: MuscleGroup;
  calisthenics: boolean;
  sets: GymSet[];
  /** self-rated technique / control, 1 (poor) … 5 (perfect) */
  technique: number;
  notes: string;
  /** cardio data; absent on strength entries and on entries saved before cardio existed */
  cardio?: GymCardio | null;
}

export interface GymWorkout extends BaseEntity {
  date: ISODate;
  title: string;
  notes: string;
  /** minutes; null when not recorded */
  durationMin: number | null;
  exercises: GymExerciseEntry[];
}

export type GymGoalKind = "weekly-workouts" | "exercise-reps" | "exercise-weight" | "technique" | "custom";

export interface GymGoal extends BaseEntity {
  title: string;
  kind: GymGoalKind;
  /** exercise name for exercise-* / technique goals */
  exercise: string | null;
  target: number;
  achievedAt: ISODateTime | null;
}

/** Training profile. Body measurements are never stored here (they stay on the device). */
export interface GymProfile extends BaseEntity {
  username: string;
  goals: string;
  experience: "new" | "intermediate" | "advanced";
  trainingType: "gym" | "calisthenics" | "mixed";
  preferences: string;
  /** highest level already celebrated (level-up animation shows once) */
  celebratedLevel: number;
  /** achievement ids already celebrated */
  celebratedAchievements: string[];
}

/* ----------------------------- Book Companion ----------------------------- */
export type BookFormat = "pdf" | "epub";
export type BookStatus = "pending" | "reading" | "finished";
export type BookCategory = "psicologia" | "estrategia" | "finanzas" | "desarrollo" | "otros";

/** One entry of the book's index. PDF: page (1-based). EPUB: href inside the book. */
export interface BookTocItem {
  title: string;
  page: number | null;
  href: string | null;
  level: number;
}

/**
 * A book the user imported (PDF or EPUB). The file itself is never stored here:
 * it lives on the device (IndexedDB) and, when signed in, in the private Supabase
 * Storage bucket `books` at `storagePath`.
 */
export interface Book extends BaseEntity {
  title: string;
  author: string;
  category: BookCategory;
  description: string;
  format: BookFormat;
  fileName: string;
  fileSize: number;
  /** SHA-256 of the file (hex): detects duplicates and re-linked files */
  fileHash: string;
  /** PDF pages, or EPUB sections */
  pageCount: number;
  /** small JPEG data URL rendered from the file, or chosen by the user */
  coverDataUrl: string | null;
  status: BookStatus;
  favorite: boolean;
  /** 0..1 */
  progress: number;
  /** last page read (PDF, 1-based) or section (EPUB) */
  lastPage: number;
  /** EPUB position (CFI) */
  lastLocation: string | null;
  lastChapter: string | null;
  /** furthest page reached (PDF) */
  furthestPage: number;
  lastOpenedAt: ISODateTime | null;
  /** active reading time measured in the reader (visible tab + recent activity) */
  readingSeconds: number;
  /** measured reading seconds per calendar day (feeds the monthly progress). Absent on older books. */
  readingLog?: Record<ISODate, number>;
  finishedAt: ISODateTime | null;
  storagePath: string | null;
  /** the file has a text layer the assistant can read */
  hasText: boolean;
  toc: BookTocItem[];
}

/** Bookmark or highlighted passage. Highlight rects are relative to the PDF page (0..1). */
export interface BookMark extends BaseEntity {
  bookId: ID;
  kind: "bookmark" | "highlight";
  page: number;
  cfi: string | null;
  text: string;
  color: string;
  rects: { x: number; y: number; w: number; h: number }[];
}

export type BookNoteKind = "note" | "idea" | "concept" | "quote" | "reflection";

export interface BookNote extends BaseEntity {
  bookId: ID;
  page: number | null;
  chapter: string | null;
  cfi: string | null;
  kind: BookNoteKind;
  content: string;
  /** passage of the book the note is about (copied from the file) */
  quote: string | null;
}

export interface BookReaderPrefs {
  /** PDF zoom over fit-width (1 = fit) */
  zoom: number;
  /** EPUB font size, percent */
  fontScale: number;
  theme: "dark" | "sepia" | "light";
}

export type AccentName = "blue" | "emerald" | "cyan" | "violet" | "orange" | "gold";
/** "light" is the Claro mode, "graphite" the Gris mode; the rest are tones of the Oscuro mode. */
export type ThemeName = "carbon" | "midnight" | "graphite" | "ocean" | "forest" | "wine" | "light";
export type ThemeMode = "dark" | "gray" | "light";

export type WidgetId =
  | "pet"
  | "next-session"
  | "session-clocks"
  | "tasks"
  | "goals"
  | "notes"
  | "reminders"
  | "rule"
  | "companion"
  | "habits"
  | "activity";

/** A text of its own, or a task or note of the user. */
export type Pinned = { type: "text"; text: string } | { type: "task" | "note"; id: ID };

export interface Settings {
  displayName: string;
  timezone: string;
  theme: ThemeName;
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
  /** the Studio desk of Station */
  station: StationPrefs;
  /** Book Companion reader preferences */
  bookReader: BookReaderPrefs;
  /** What the monthly progress measures */
  monthly: MonthlySettings;
  /** Days traded and the monthly goal */
  trading: TradingLog;
  /** Gym Zone: water drunk per day and the daily goal */
  water: WaterLog;
  /** Mascot: name, adoption day and pages read (its state is computed, see lib/pet/life.ts) */
  pet: PetSettings;
  /** false hides every trading page, widget and figure (see lib/trading-mode.ts) */
  showTrading: boolean;
  /** what the user wants to keep in sight at the top of Inicio; null = nothing */
  pinned: Pinned | null;
  /** plain background of Social Hub "#rrggbb", to read the posts better; null = the wallpaper of the app */
  socialBg: string | null;
  /** pages of the bottom menu on phones, in order; null = the usual ones (see dock in lib/nav.ts) */
  dock: string[] | null;
  /** id of the last "Novedades" card the user closed (synced, so it shows once) */
  seenUpdate: string;
  /** Backgrounds, cards and colors */
  appearance: AppearanceSettings;
  updatedAt: ISODateTime;
}

/** take profit, stop loss or break even */
export type TradeOutcome = "tp" | "sl" | "be";
export interface TradeResult {
  outcome: TradeOutcome | null;
  /** dollars, negative for a loss */
  profit: number | null;
}

export interface TradingLog {
  /** calendar days the user marked as traded */
  days: ISODate[];
  /** days the user wants to trade per month; null = no goal yet */
  goal: number | null;
  /** how each traded day ended; days without a note are absent */
  results: Record<ISODate, TradeResult>;
}

export interface PetSettings {
  name: string;
  /** adoption day; null = not adopted yet */
  since: ISODate | null;
  /** orange beak and feet instead of grey */
  orange: boolean;
  /** pages read per day, counted by the reader or typed by hand */
  pages: Record<ISODate, number>;
}

export interface WaterLog {
  /** daily base: reference for a man or a woman, or the user's own amount */
  base: "man" | "woman" | "own";
  ownMl: number;
  /** per day: ml drunk, the goal that day had and its maximum temperature (°C) when known */
  days: Record<ISODate, { ml: number; goal: number; temp: number | null }>;
}

export type ProgressArea = "tasks" | "goals" | "gym" | "reading" | "journal";

export interface MonthlySettings {
  /** areas counted in the monthly score */
  areas: Record<ProgressArea, boolean>;
  /** training days per week that make 100% in the Gym area */
  gymPerWeek: number;
  /** workouts per month the user set as their own goal; null = derived from gymPerWeek */
  gymPerMonth: number | null;
  /** reading days per week that make 100% in the Reading area */
  readingDaysPerWeek: number;
}

/** "wallpaper" = an image from the built-in gallery; "photo" = the user's own image (kept on the device unless they opt in to cloud). */
export type BackgroundStyle = "wallpaper" | "photo" | "ambient" | "aurora" | "mesh" | "nebula" | "solid";
export type PerfProfile = "performance" | "balanced" | "ultra";
export type CardStyle = "glass" | "frosted" | "solid" | "outline";

export type FontName = "inter" | "system" | "poppins" | "nunito" | "grotesk" | "lora" | "mono";

export interface AppearanceSettings {
  background: BackgroundStyle;
  /** subtle grid over the background */
  grid: boolean;
  /** film grain over the background */
  noise: boolean;
  card: CardStyle;
  /** card fill opacity 0.2-1 */
  cardOpacity: number;
  /** card blur in px 0-40 */
  cardBlur: number;
  /** corner radius in rem */
  radius: number;
  /** colored rim around cards */
  glow: "off" | "soft" | "strong";
  /** custom accent colors "#rrggbb" (null = use the named accent) */
  accentHex: string | null;
  accent2Hex: string | null;
  /** text color "#rrggbb" (null = the theme's own) */
  textHex: string | null;
  /** typeface of the whole app */
  font: FontName;
  /** 0-1: lifts dark surfaces and clears the wallpaper dimming when the screen looks too dark */
  brightness: number;
  /** base font size in px */
  fontSize: 14 | 15 | 16 | 17 | 18;
  /** wallpaper/photo dimming 0-0.9 (the photo itself stays on this device unless wallpaperCloud) */
  photoDim: number;
  /** gallery wallpaper id, or "auto" for the default of the current mode */
  wallpaperId: string;
  /** show the wallpaper image (off = only the ambient gradient) */
  wallpaperOn: boolean;
  /** wallpaper blur in px 0-24 */
  wpBlur: number;
  /** wallpaper opacity 0.2-1 */
  wpIntensity: number;
  /** wallpaper focal point in % 0-100 */
  wpPosX: number;
  wpPosY: number;
  /** wallpaper zoom 1-2 */
  wpScale: number;
  wpFit: "cover" | "contain";
  /** user opted in to keep their own photo in their private cloud storage */
  wallpaperCloud: boolean;
  /** Liquid Glass: reflections 0-1.5, shadows 0-1.5, lighting (accent rim) 0-1.7 */
  reflections: number;
  shadows: number;
  lighting: number;
  /** motion */
  animations: boolean;
  animIntensity: number;
  pageTransitions: boolean;
  hoverEffects: boolean;
  cursorEffects: boolean;
  perfProfile: PerfProfile;
  /** settings format revision (2 = Liquid Glass) */
  rev: number;
}

/* -------------------------------- Station -------------------------------- */

export type StationKind = "personal" | "trading" | "gym" | "study" | "other";

/** A folder lying on the Studio desk. */
export interface StationFolder extends BaseEntity {
  name: string;
  kind: StationKind;
  /** hex */
  color: string;
  /** place on the desk, in desk units */
  x: number;
  y: number;
}

export type BoardFont = "sans" | "display" | "serif" | "mono" | "round" | "hand";
export type BoardPattern = "plain" | "dots" | "grid" | "lines";
export type BoardShape = "rect" | "ellipse" | "diamond" | "line" | "arrow";
export type BoardMark = "pin" | "star" | "check" | "alert" | "heart" | "flag" | "up" | "down";

interface BoardItemBase {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** day it was written or drawn (moving it does not count) */
  at: ISODate;
}
export interface BoardTextStyle {
  text: string;
  color: string;
  font: BoardFont;
  size: number;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
}
export type BoardNoteItem = BoardItemBase & BoardTextStyle & { t: "note"; paper: string };
export type BoardTextItem = BoardItemBase & BoardTextStyle & { t: "text" };
/** Freehand line. `d` holds tenths of a unit, each point relative to the one before; `ow`/`oh` is the size it was drawn at. */
export type BoardPenItem = BoardItemBase & { t: "pen"; d: string; ow: number; oh: number; color: string; width: number; hl?: boolean };
/** `fx`/`fy`: the line starts at the right / at the bottom */
export type BoardShapeItem = BoardItemBase & { t: "shape"; shape: BoardShape; color: string; width: number; fill?: boolean; fx?: boolean; fy?: boolean };
export type BoardImageItem = BoardItemBase & { t: "image"; img: ID; name: string };
export type BoardLinkItem = BoardItemBase & { t: "link"; url: string; title: string };
export type BoardVideoItem = BoardItemBase & { t: "video"; yt: string };
export type BoardMarkItem = BoardItemBase & { t: "mark"; mark: BoardMark; color: string };
export type BoardItem = BoardNoteItem | BoardTextItem | BoardPenItem | BoardShapeItem | BoardImageItem | BoardLinkItem | BoardVideoItem | BoardMarkItem;

export type PadPaper = "white" | "cream" | "lined" | "night";
/** A node of the text of a notepad, as the editor (Tiptap) saves it. */
export interface PadNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: PadNode[];
}
export interface PadContent {
  text: PadNode | null;
  paper: PadPaper;
  font: BoardFont;
  /** letters at the start and at the end of each of the last days with changes */
  days: Record<ISODate, [number, number]>;
}

/** A whiteboard or, with `format: "pad"`, a notepad. It lies on the desk, or inside a folder. */
export interface StationBoard extends BaseEntity {
  /** missing on the boards made before notepads existed */
  format?: "board" | "pad";
  pad?: PadContent | null;
  title: string;
  kind: StationKind;
  folderId: ID | null;
  x: number;
  y: number;
  background: { color: string; pattern: BoardPattern };
  /** back to front */
  items: BoardItem[];
}

export type DeskMaterial = "wood" | "marble" | "leather" | "matte";
/** How the Studio desk looks. */
export interface StationPrefs {
  material: DeskMaterial;
  /** hex */
  color: string;
  lamp: boolean;
  plant: boolean;
  coffee: boolean;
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
  musicFavorites: MusicFavorite;
  musicPlaylists: MusicPlaylist;
  musicHistory: MusicHistory;
  gymWorkouts: GymWorkout;
  gymGoals: GymGoal;
  gymProfiles: GymProfile;
  books: Book;
  bookMarks: BookMark;
  bookNotes: BookNote;
  stationFolders: StationFolder;
  stationBoards: StationBoard;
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
  "musicFavorites",
  "musicPlaylists",
  "musicHistory",
  "gymWorkouts",
  "gymGoals",
  "gymProfiles",
  "books",
  "bookMarks",
  "bookNotes",
  "stationFolders",
  "stationBoards",
];
