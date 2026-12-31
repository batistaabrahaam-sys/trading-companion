"use client";

import { VOICE_MAX } from "./actions";

const RATE = 16_000;
/** Silence that ends an order, and how long to wait for the first word. */
const QUIET_MS = 1600;
const WAIT_MS = 8000;

export class MicError extends Error {}

export interface Recording {
  /** ends the order and gives the audio; null when nobody spoke */
  done: Promise<Blob | null>;
  stop: () => void;
  cancel: () => void;
}

const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

/** A 16 kHz mono WAV: small, and every phone records in a different format. */
async function toWav(blob: Blob, ctx: AudioContext): Promise<Blob> {
  const src = await ctx.decodeAudioData(await blob.arrayBuffer());
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(Math.min(src.duration, VOICE_MAX) * RATE)), RATE);
  const node = off.createBufferSource();
  node.buffer = src;
  node.connect(off.destination);
  node.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const tag = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  tag(0, "RIFF");
  out.setUint32(4, 36 + pcm.length * 2, true);
  tag(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, RATE, true);
  out.setUint32(28, RATE * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  tag(36, "data");
  out.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return new Blob([out], { type: "audio/wav" });
}

/** Opens the microphone (only while the order lasts) and stops by itself when the person stops talking. Call it from a tap. */
export async function record(onLevel: (level: number) => void): Promise<Recording> {
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) throw new MicError("Este navegador no permite usar el micrófono.");
  // iOS only lets sound start from the tap itself, before any wait
  const ctx = new AudioContext();
  void ctx.resume().catch(() => {});
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    void ctx.close();
    const name = (e as DOMException)?.name;
    throw new MicError(
      name === "NotAllowedError" || name === "SecurityError"
        ? "Permite el micrófono para Penguin en los ajustes de tu navegador o teléfono."
        : name === "NotFoundError"
          ? "No se encontró ningún micrófono."
          : "No se pudo abrir el micrófono.",
    );
  }

  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };

  const ear = ctx.createAnalyser();
  ear.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(ear);
  const wave = new Float32Array(ear.fftSize);
  const from = performance.now();
  let floor = 0.02;
  let loud = 0;
  let last = 0;
  let spoke = false;
  let heard = false;
  let cancelled = false;
  const end = () => {
    if (rec.state !== "inactive") rec.stop();
  };
  const timer = setInterval(() => {
    const t = performance.now() - from;
    if (t > VOICE_MAX * 1000) return end();
    ear.getFloatTimeDomainData(wave);
    const rms = Math.sqrt(wave.reduce((n, v) => n + v * v, 0) / wave.length);
    if (rms > 0) heard = true;
    onLevel(Math.min(1, rms * 7));
    // the room noise goes down at once and up slowly
    floor = rms < floor ? rms : floor + (rms - floor) * 0.01;
    if (rms > Math.max(0.012, floor * 3)) {
      if (++loud >= 2) spoke = true;
      last = t;
    } else loud = 0;
    // without a meter (some phones keep it asleep) only the button or the limit end it
    if (heard && (spoke ? t - last > QUIET_MS : t > WAIT_MS)) end();
  }, 80);

  const done = new Promise<Blob | null>((resolve, reject) => {
    rec.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      const raw = new Blob(chunks, { type: rec.mimeType || type || "audio/webm" });
      const finish =
        cancelled || !raw.size || (heard && !spoke)
          ? Promise.resolve(null)
          : toWav(raw, ctx).catch(() => raw);
      finish.then(resolve, reject).finally(() => void ctx.close().catch(() => {}));
    };
  });
  rec.start();
  return {
    done,
    stop: end,
    cancel: () => {
      cancelled = true;
      end();
    },
  };
}
