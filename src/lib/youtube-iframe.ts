"use client";

/* Minimal typing of the official YouTube IFrame Player API, shared by the ICT Knowledge player and Music Studio. */
export interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  getPlaybackRate(): number;
  loadVideoById(videoId: string, startSeconds?: number): void;
  cueVideoById(videoId: string, startSeconds?: number): void;
  setVolume(volume: number): void;
  getVolume(): number;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  destroy(): void;
}
export interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId?: string;
      host?: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (e: { data: number }) => void;
        onPlaybackRateChange?: (e: { data: number }) => void;
        onError?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
}
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** Privacy-enhanced embed host. */
export const YT_HOST = "https://www.youtube-nocookie.com";

/** Player error codes documented by YouTube. */
export const YT_ERRORS: Record<number, string> = {
  2: "ID de vídeo no válido.",
  5: "El navegador no puede reproducir este vídeo.",
  100: "El vídeo no existe o es privado.",
  101: "El creador no permite reproducir este vídeo fuera de YouTube.",
  150: "El creador no permite reproducir este vídeo fuera de YouTube.",
};

let apiP: Promise<YTNamespace> | null = null;
/** Loads https://www.youtube.com/iframe_api once and resolves with window.YT. */
export function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiP ??= new Promise<YTNamespace>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      if (window.YT) resolve(window.YT);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      apiP = null;
      reject(new Error("No se pudo cargar el reproductor de YouTube."));
    };
    document.head.appendChild(s);
  });
  return apiP;
}
