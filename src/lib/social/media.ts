"use client";

import { useEffect, useState } from "react";
import { downscaleImage } from "@/lib/image-tools";
import { sb } from "./account";

export const SOCIAL_BUCKET = "social";

/* ----------------------------- signed URLs ----------------------------- */
// Files live in a private bucket. Paths are signed in batches (one request for a
// whole feed page) and cached until shortly before they expire.

const TTL = 3600;
const cache = new Map<string, { url: string; exp: number }>();
const queue = new Map<string, ((u: string | null) => void)[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

function peek(path: string) {
  const hit = cache.get(path);
  return hit && hit.exp > Date.now() ? hit.url : null;
}

async function flush() {
  timer = null;
  const batch = new Map(queue);
  queue.clear();
  const paths = [...batch.keys()];
  for (let i = 0; i < paths.length; i += 100) {
    const part = paths.slice(i, i + 100);
    let signed: { path: string | null; signedUrl: string | null }[] = [];
    try {
      const { data } = await sb()
        .storage.from(SOCIAL_BUCKET)
        .createSignedUrls(part, TTL);
      signed = data ?? [];
    } catch {
      signed = [];
    }
    const byPath = new Map(signed.map((s) => [s.path, s.signedUrl]));
    for (const p of part) {
      const url = byPath.get(p) ?? null;
      if (url) cache.set(p, { url, exp: Date.now() + (TTL - 300) * 1000 });
      batch.get(p)?.forEach((cb) => cb(url));
    }
  }
}

export function signedUrl(path: string): Promise<string | null> {
  const hit = peek(path);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    queue.set(path, [...(queue.get(path) ?? []), resolve]);
    if (!timer) timer = setTimeout(flush, 30);
  });
}

/** Signed URL for a storage path (null while loading or when not allowed). */
export function useSignedUrl(path: string | null | undefined) {
  const [state, setState] = useState<{
    path: string;
    url: string | null;
  } | null>(null);
  const cached = path ? peek(path) : null;
  useEffect(() => {
    if (!path || cached) return;
    let alive = true;
    void signedUrl(path).then((url) => alive && setState({ path, url }));
    return () => {
      alive = false;
    };
  }, [path, cached]);
  if (!path) return null;
  return cached ?? (state?.path === path ? state.url : null);
}

/* ------------------------------- uploads ------------------------------- */

export type MediaKind = "image" | "video" | "audio" | "file";

export interface UploadedMedia {
  path: string;
  kind: MediaKind;
  mime: string;
  size: number;
  name?: string;
  width?: number;
  height?: number;
  duration?: number;
}

const LIMITS: Record<MediaKind, { types: string[]; max: number }> = {
  image: {
    types: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    max: 20 * 1024 * 1024,
  },
  video: {
    types: ["video/mp4", "video/webm", "video/quicktime"],
    max: 50 * 1024 * 1024,
  },
  audio: {
    types: ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg"],
    max: 10 * 1024 * 1024,
  },
  file: { types: ["application/pdf"], max: 20 * 1024 * 1024 },
};

export const ACCEPT: Record<MediaKind, string> = {
  image: LIMITS.image.types.join(","),
  video: LIMITS.video.types.join(","),
  audio: LIMITS.audio.types.join(","),
  file: LIMITS.file.types.join(","),
};

export class MediaError extends Error {}

const baseMime = (t: string) => t.split(";")[0].trim().toLowerCase();

export function kindOf(file: Blob): MediaKind | null {
  const t = baseMime(file.type);
  for (const k of Object.keys(LIMITS) as MediaKind[])
    if (LIMITS[k].types.includes(t)) return k;
  return null;
}

function mediaSize(url: string, kind: "video" | "audio") {
  return new Promise<{ width?: number; height?: number; duration?: number }>(
    (resolve) => {
      const el = document.createElement(kind);
      el.preload = "metadata";
      el.onloadedmetadata = () => {
        const v = el as HTMLVideoElement;
        resolve({
          width: kind === "video" ? v.videoWidth : undefined,
          height: kind === "video" ? v.videoHeight : undefined,
          duration: Number.isFinite(el.duration) ? el.duration : undefined,
        });
      };
      el.onerror = () => resolve({});
      el.src = url;
    },
  );
}

/**
 * Validates and uploads a file under `folder` (for example `posts/<uid>`).
 * Photos are downscaled to 2048 px WebP; GIFs keep their animation.
 */
export async function uploadSocialMedia(
  folder: string,
  file: File | Blob,
  allowed: MediaKind[],
): Promise<UploadedMedia> {
  const kind = kindOf(file);
  if (!kind || !allowed.includes(kind))
    throw new MediaError("Ese tipo de archivo no está permitido.");
  if (file.size > LIMITS[kind].max)
    throw new MediaError(
      `El archivo supera el máximo de ${Math.round(LIMITS[kind].max / 1048576)} MB.`,
    );
  let body: Blob = file;
  let mime = baseMime(file.type);
  const meta: Partial<UploadedMedia> = {};
  if (kind === "image" && mime !== "image/gif") {
    const img = await downscaleImage(file, 2048, { webp: 0.85, jpeg: 0.86 });
    if (!img) throw new MediaError("No se pudo leer la imagen.");
    body = img.blob;
    mime = img.blob.type;
    meta.width = img.width;
    meta.height = img.height;
  } else if (kind === "video" || kind === "audio") {
    const url = URL.createObjectURL(file);
    try {
      Object.assign(meta, await mediaSize(url, kind));
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const ext =
    {
      "image/webp": "webp",
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/gif": "gif",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/quicktime": "mov",
      "audio/webm": "webm",
      "audio/ogg": "ogg",
      "audio/mp4": "m4a",
      "audio/mpeg": "mp3",
      "application/pdf": "pdf",
    }[mime] ?? "bin";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb()
    .storage.from(SOCIAL_BUCKET)
    .upload(path, body, { contentType: mime, upsert: false });
  if (error)
    throw new MediaError("No se pudo subir el archivo. Vuelve a intentarlo.");
  return {
    path,
    kind,
    mime,
    size: body.size,
    name: file instanceof File ? file.name.slice(0, 120) : undefined,
    ...meta,
  };
}

export async function removeSocialMedia(paths: string[]) {
  if (paths.length) await sb().storage.from(SOCIAL_BUCKET).remove(paths);
}
