import type { Chunk } from "./transcript";
import { norm } from "./text";

/**
 * Retrieval for the AI Video Companion (the "R" in RAG). Lexical BM25 over the
 * transcript chunks, with ICT acronym expansion and a boost for the moment the
 * user is watching. Runs on the device, so it also works without a database.
 */

const STOP = new Set(
  (
    "a al algo algun alguna algunas alguno algunos ante antes aqui asi aun bien cada como con contra cual cuales cuando de del desde donde dos e el ella ellas ellos en entre era eres es esa esas ese eso esos esta estaba estan estar estas este esto estos fue fueron ha habia han hasta hay la las le les lo los mas me mi mis mucho muy nada ni no nos nosotros o os otra otro para pero poco por porque que quien se sea segun ser si sin sobre solo son su sus tambien tan te tener tengo ti tiene todo todos tu tus un una uno unos usted vez y ya yo " +
    "about after all also an and any are as at be because been but by can could did do does for from had has have how i if in into is it its just like more my no not of on or our out so some than that the their them then there these they this to up us was we were what when which who will with would you your " +
    "explica explicame explicar entiendo entendi quiso decir dice dijo parte video micho creador puedes podrias hablar habla"
  ).split(" "),
);

const SYN: Record<string, string[]> = {
  fvg: ["fair", "value", "gap", "imbalance", "desequilibrio"],
  ifvg: ["inverse", "inversion", "invertido", "fvg"],
  mss: ["market", "structure", "shift", "cambio", "estructura"],
  bos: ["break", "structure", "ruptura", "estructura"],
  ob: ["order", "block", "bloque", "orden"],
  po3: ["power", "three", "acumulacion", "manipulacion", "distribucion"],
  amd: ["acumulacion", "manipulacion", "distribucion"],
  bsl: ["buyside", "liquidity", "liquidez"],
  ssl: ["sellside", "liquidity", "liquidez"],
  dol: ["draw", "liquidity", "liquidez"],
  liquidez: ["liquidity"],
  liquidity: ["liquidez"],
  temporalidad: ["timeframe", "fractal"],
  temporalidades: ["timeframe", "fractal"],
  fractal: ["temporalidad", "timeframe"],
  killzone: ["kill", "zone", "sesion"],
};

function stem(w: string) {
  if (w.length > 5 && w.endsWith("es")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

export function tokenize(text: string): string[] {
  return norm(text)
    .split(" ")
    .filter((w) => w && !STOP.has(w) && (w.length > 1 || /\d/.test(w)))
    .map(stem);
}

export interface Index {
  chunks: Chunk[];
  tf: Map<string, number>[];
  len: number[];
  df: Map<string, number>;
  avg: number;
}

export function buildIndex(chunks: Chunk[]): Index {
  const tf: Map<string, number>[] = [];
  const len: number[] = [];
  const df = new Map<string, number>();
  for (const c of chunks) {
    const m = new Map<string, number>();
    const toks = tokenize(c.text);
    for (const t of toks) m.set(t, (m.get(t) ?? 0) + 1);
    for (const t of m.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    tf.push(m);
    len.push(toks.length);
  }
  const avg = len.reduce((a, b) => a + b, 0) / Math.max(1, len.length);
  return { chunks, tf, len, df, avg };
}

function queryTerms(q: string): Map<string, number> {
  const terms = new Map<string, number>();
  for (const t of tokenize(q)) {
    terms.set(t, (terms.get(t) ?? 0) + 1);
    for (const s of SYN[t] ?? []) {
      const st = stem(s);
      if (!terms.has(st)) terms.set(st, 0.5);
    }
  }
  return terms;
}

export function score(index: Index, query: string): number[] {
  const terms = queryTerms(query);
  const N = index.chunks.length;
  const k1 = 1.2;
  const b = 0.75;
  return index.chunks.map((_, i) => {
    let s = 0;
    for (const [t, w] of terms) {
      const f = index.tf[i].get(t);
      if (!f) continue;
      const n = index.df.get(t) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += w * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * index.len[i]) / (index.avg || 1))));
    }
    return s;
  });
}

const HERE = /\b(esta parte|este momento|aqui|ahora|en este minuto|lo que acaba de|justo|this part|right now|here)\b/;

export interface Retrieval {
  /** chunks sent to the model, in time order */
  chunks: Chunk[];
  /** at least one chunk matched the question's words */
  matched: boolean;
  strategy: "full" | "search" | "window" | "sample";
}

export interface RetrieveOptions {
  mode?: "ask" | "simple" | "deeper" | "summary";
  /** current player position (seconds) */
  atSec?: number | null;
  /** max characters of transcript sent to the model */
  budget?: number;
  /** transcripts at or under this size are sent whole */
  fullUnder?: number;
  k?: number;
}

const total = (cs: Chunk[]) => cs.reduce((n, c) => n + c.text.length, 0);

export function retrieve(index: Index, query: string, opts: RetrieveOptions = {}): Retrieval {
  const { mode = "ask", atSec = null, budget = 14_000, fullUnder = 12_000, k = 6 } = opts;
  const { chunks } = index;
  if (!chunks.length) return { chunks: [], matched: false, strategy: "search" };
  const scores = score(index, query);
  const matched = scores.some((s) => s > 0);
  if (total(chunks) <= fullUnder) return { chunks, matched, strategy: "full" };

  const near = (sec: number, span: number) => chunks.filter((c) => c.end >= sec - span && c.start <= sec + span);
  const picked = new Map<number, number>(); // chunk index -> priority
  const add = (c: Chunk, p: number) => picked.set(c.i, Math.max(picked.get(c.i) ?? 0, p));

  if (mode === "summary") {
    if (atSec != null) near(atSec, 150).forEach((c) => add(c, 100));
    else {
      // whole-video overview: evenly spaced chunks up to the budget
      const step = Math.max(1, Math.ceil(total(chunks) / budget));
      chunks.forEach((c, i) => i % step === 0 && add(c, 1));
      return { chunks: trim(chunks, picked, budget), matched, strategy: "sample" };
    }
  }
  if (atSec != null && (HERE.test(norm(query)) || mode !== "ask")) near(atSec, 75).forEach((c) => add(c, 50));

  scores
    .map((s, i) => [s, i] as const)
    .filter(([s]) => s > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, k)
    .forEach(([s, i]) => {
      add(chunks[i], 10 + s);
      if (chunks[i - 1]) add(chunks[i - 1], s / 3);
      if (chunks[i + 1]) add(chunks[i + 1], s / 3);
    });

  const strategy = picked.size && [...picked.values()].some((p) => p >= 50) && !matched ? "window" : "search";
  return { chunks: trim(chunks, picked, budget), matched, strategy };
}

function trim(chunks: Chunk[], picked: Map<number, number>, budget: number): Chunk[] {
  const order = [...picked.entries()].sort((a, b) => b[1] - a[1]);
  const keep: Chunk[] = [];
  let used = 0;
  for (const [i] of order) {
    const c = chunks[i];
    if (used + c.text.length > budget && keep.length) continue;
    keep.push(c);
    used += c.text.length;
  }
  return keep.sort((a, b) => a.start - b.start);
}
