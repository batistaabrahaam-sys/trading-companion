/** 515 -> "08:35", 3723 -> "1:02:03" */
export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

/** "08:35" / "1:02:03" / "8:35.5" -> seconds; null if not a timestamp */
export function parseClock(v: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(v.trim());
  if (!m) return null;
  const [, h, mm, ss, ms] = m;
  if (Number(ss) > 59 || (h && Number(mm) > 59)) return null;
  return Number(h ?? 0) * 3600 + Number(mm) * 60 + Number(ss) + (ms ? Number(`0.${ms}`) : 0);
}

/** ISO 8601 duration from the YouTube API ("PT1H2M3S", "P1DT2H") -> seconds */
export function isoDurationToSec(iso: string | undefined | null): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso ?? "");
  if (!m) return 0;
  return Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
}

export function fmtDuration(sec: number): string {
  if (!sec) return "";
  return fmtTime(sec).replace(/^0(\d:)/, "$1");
}
