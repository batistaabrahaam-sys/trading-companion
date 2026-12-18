/**
 * Shared image helpers (browser only): decode with EXIF orientation, downscale and
 * re-encode. Used by the Wallpaper Studio and by Social Hub uploads.
 */

export interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

export async function decodeImage(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(blob, {
        imageOrientation: "from-image",
      });
      return {
        source: bmp,
        width: bmp.width,
        height: bmp.height,
        close: () => bmp.close(),
      };
    } catch {
      /* fall back to <img> */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      close: () => {},
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function canvasFor(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** A tiny blurred placeholder (about 1 KB) as a data URL. */
export function makeLqip(src: CanvasImageSource, w: number, h: number): string {
  const tw = 32;
  const th = Math.max(1, Math.round((h / w) * tw));
  const c = canvasFor(tw, th);
  c.getContext("2d")?.drawImage(src, 0, 0, tw, th);
  return c.toDataURL("image/jpeg", 0.6);
}

export const canvasToBlob = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob | null>((r) => c.toBlob(r, type, q));

export interface DownscaledImage {
  blob: Blob;
  width: number;
  height: number;
  lqip?: string;
}

/**
 * Orients, downsizes to `maxSide` and re-encodes as WebP (JPEG where the browser
 * cannot encode WebP). Returns null when the image cannot be decoded.
 */
export async function downscaleImage(
  input: Blob,
  maxSide: number,
  opts: { webp?: number; jpeg?: number; lqip?: boolean } = {},
): Promise<DownscaledImage | null> {
  let img: DecodedImage;
  try {
    img = await decodeImage(input);
  } catch {
    return null;
  }
  try {
    const k = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k));
    const h = Math.max(1, Math.round(img.height * k));
    const c = canvasFor(w, h);
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img.source, 0, 0, w, h);
    let blob = await canvasToBlob(c, "image/webp", opts.webp ?? 0.86);
    if (!blob || blob.type !== "image/webp")
      blob = await canvasToBlob(c, "image/jpeg", opts.jpeg ?? 0.88);
    if (!blob) return null;
    return {
      blob,
      width: w,
      height: h,
      lqip: opts.lqip ? makeLqip(c, w, h) : undefined,
    };
  } finally {
    img.close();
  }
}
