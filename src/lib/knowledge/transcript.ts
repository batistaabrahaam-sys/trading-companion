import { parseClock } from "./time";

/** One timed line of a transcript (seconds). */
export interface Segment {
  start: number;
  end: number;
  text: string;
}

/** A retrieval unit: consecutive segments, ~1 minute / ~700 characters. */
export interface Chunk {
  i: number;
  start: number;
  end: number;
  text: string;
}

export type TranscriptSource = "youtube-panel" | "srt" | "vtt" | "youtube-official";

export interface Transcript {
  videoId: string;
  source: TranscriptSource;
  language: string | null;
  segments: Segment[];
  importedAt: string;
}

export const SOURCE_LABEL: Record<TranscriptSource, string> = {
  "youtube-panel": "Transcripción de YouTube (importada)",
  srt: "Archivo SRT",
  vtt: "Archivo VTT",
  "youtube-official": "Subtítulos oficiales (API de YouTube)",
};

export class TranscriptParseError extends Error {}

const CUE = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})/;

const clean = (t: string) =>
  t
    .replace(/<\d{1,2}:\d{2}:\d{2}[.,]\d{3}>/g, "") // VTT word timings
    .replace(/<\/?[a-z][^>]*>/gi, "") // <c>, <i>, <b>, <font>
    .replace(/\{\\[^}]*\}/g, "") // SSA tags inside SRT
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

function parseCues(text: string): Segment[] {
  const out: Segment[] = [];
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  for (const b of blocks) {
    const lines = b.split("\n");
    const at = lines.findIndex((l) => CUE.test(l));
    if (at < 0) continue;
    const m = CUE.exec(lines[at])!;
    const start = parseClock(m[1]);
    const end = parseClock(m[2]);
    if (start == null || end == null) continue;
    const body = clean(lines.slice(at + 1).join(" "));
    if (body) out.push({ start, end, text: body });
  }
  return dedupeRolling(out);
}

/**
 * YouTube auto-captions in VTT repeat the previous line at the start of each cue
 * ("rolling" captions). Keep only the new words.
 */
function dedupeRolling(segs: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const s of segs) {
    const prev = out[out.length - 1];
    if (prev && s.text === prev.text) {
      prev.end = Math.max(prev.end, s.end);
      continue;
    }
    if (prev && s.text.startsWith(prev.text + " ")) {
      const rest = s.text.slice(prev.text.length + 1).trim();
      if (rest) out.push({ ...s, text: rest });
      continue;
    }
    out.push({ ...s });
  }
  return out;
}

// accessibility lines some copies of the YouTube panel include ("1 minuto, 5 segundos")
const SPOKEN_TIME = /^\d+\s+(segundos?|minutos?|horas?|seconds?|minutes?|hours?)(,?\s+\d+\s+(segundos?|minutos?|horas?|seconds?|minutes?|hours?))*$/i;

/** Text copied from YouTube's "Show transcript" panel: a timestamp line, then the text. */
function parsePanel(text: string): Segment[] {
  const lines = text.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
  const out: Segment[] = [];
  let cur: { start: number; parts: string[] } | null = null;
  const flush = () => {
    if (cur && cur.parts.length) out.push({ start: cur.start, end: cur.start, text: clean(cur.parts.join(" ")) });
  };
  for (const line of lines) {
    // "0:00" alone, or "0:00 text" on the same line
    const m = /^((?:\d{1,2}:)?\d{1,2}:\d{2})(?:\s+(.*))?$/.exec(line);
    const t = m ? parseClock(m[1]) : null;
    if (t != null) {
      flush();
      cur = { start: t, parts: m![2] ? [m![2]] : [] };
      continue;
    }
    if (SPOKEN_TIME.test(line)) continue;
    if (cur) cur.parts.push(line);
  }
  flush();
  out.sort((a, b) => a.start - b.start);
  for (let i = 0; i < out.length; i++) out[i].end = out[i + 1]?.start ?? out[i].start + 5;
  return out.filter((s) => s.text);
}

/**
 * Parses what the user imports. Only real, timed text is accepted: input
 * without timestamps is rejected rather than guessed.
 */
export function parseTranscript(raw: string, filename = ""): { source: TranscriptSource; segments: Segment[] } {
  const text = raw.replace(/^\uFEFF/, "").trim();
  if (!text) throw new TranscriptParseError("El texto está vacío.");
  let source: TranscriptSource;
  let segments: Segment[];
  if (/^WEBVTT/.test(text) || /\.vtt$/i.test(filename)) {
    source = "vtt";
    segments = parseCues(text);
  } else if (CUE.test(text.split("\n").slice(0, 6).join("\n")) || /\.srt$/i.test(filename)) {
    source = "srt";
    segments = parseCues(text);
  } else {
    source = "youtube-panel";
    segments = parsePanel(text);
  }
  if (segments.length < 2) {
    throw new TranscriptParseError(
      "No se encontraron marcas de tiempo. Copia la transcripción desde YouTube (con los minutos) o sube un archivo .srt / .vtt.",
    );
  }
  for (let i = 1; i < segments.length; i++) {
    if (segments[i].start + 1 < segments[i - 1].start) throw new TranscriptParseError("Las marcas de tiempo no están en orden.");
  }
  return { source, segments };
}

/** Groups segments into ~60 s / ~700 character chunks, never splitting a segment. */
export function chunkSegments(segments: Segment[], maxSec = 60, maxChars = 700): Chunk[] {
  const chunks: Chunk[] = [];
  let cur: Chunk | null = null;
  for (const s of segments) {
    if (cur && (s.start - cur.start >= maxSec || cur.text.length + s.text.length > maxChars)) {
      chunks.push(cur);
      cur = null;
    }
    if (!cur) cur = { i: chunks.length, start: s.start, end: s.end, text: s.text };
    else {
      cur.text += " " + s.text;
      cur.end = Math.max(cur.end, s.end);
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export const transcriptChars = (segments: Segment[]) => segments.reduce((n, s) => n + s.text.length + 1, 0);
