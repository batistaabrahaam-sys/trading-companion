"use client";

import { useEffect, useRef, useState } from "react";
import {
  ConnectionState,
  DisconnectReason,
  type Participant,
  Room,
  RoomEvent,
  Track,
} from "livekit-client";
import {
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Volume2,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** What the room view needs from the audio connection, by user id (LiveKit identity). */
export interface MediaState {
  speaking: string[];
  micOn: string[];
  connected: string[];
}

export type GoneReason = "removed" | "ended" | "lost";

/**
 * The real-time audio of a live room, on LiveKit. Loaded only once the user has entered a room,
 * so the WebRTC client is never part of other pages. The microphone always starts off: it is only
 * turned on when the person presses the button, and only if their role allows it.
 */
export default function VoiceStage({
  token,
  url,
  canPublish,
  onMedia,
  onGone,
  onStale,
}: {
  token: string;
  url: string;
  canPublish: boolean;
  onMedia: (m: MediaState) => void;
  onGone: (reason: GoneReason) => void;
  /** The connection no longer matches the user's role, or it failed: fetch a new token. */
  onStale: () => void;
}) {
  const audioRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<Room | null>(null);
  const cbs = useRef({ onMedia, onGone, onStale });
  useEffect(() => {
    cbs.current = { onMedia, onGone, onStale };
  });
  const [state, setState] = useState<ConnectionState>(
    ConnectionState.Connecting,
  );
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [mic, setMic] = useState(false);
  const [micBusy, setMicBusy] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  useEffect(() => {
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    roomRef.current = room;
    let alive = true;
    const emit = () => {
      if (!alive) return;
      const all: Participant[] = [
        room.localParticipant,
        ...room.remoteParticipants.values(),
      ];
      setMic(room.localParticipant.isMicrophoneEnabled);
      cbs.current.onMedia({
        speaking: room.activeSpeakers.map((p) => p.identity),
        micOn: all.filter((p) => p.isMicrophoneEnabled).map((p) => p.identity),
        connected: all.map((p) => p.identity),
      });
    };
    room
      .on(RoomEvent.ConnectionStateChanged, (s) => {
        if (!alive) return;
        setState(s);
        emit();
      })
      .on(RoomEvent.ActiveSpeakersChanged, emit)
      .on(RoomEvent.ParticipantConnected, emit)
      .on(RoomEvent.ParticipantDisconnected, emit)
      .on(RoomEvent.TrackMuted, emit)
      .on(RoomEvent.TrackUnmuted, emit)
      .on(RoomEvent.LocalTrackPublished, emit)
      .on(RoomEvent.LocalTrackUnpublished, emit)
      .on(RoomEvent.ParticipantPermissionsChanged, emit)
      .on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
          const el = track.attach();
          el.dataset.lkAudio = "";
          audioRef.current?.appendChild(el);
        }
        emit();
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => el.remove());
        emit();
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => {
        if (alive) setBlocked(!room.canPlaybackAudio);
      })
      .on(RoomEvent.Disconnected, (reason) => {
        if (!alive) return;
        if (reason === DisconnectReason.CLIENT_INITIATED) return;
        cbs.current.onGone(
          reason === DisconnectReason.PARTICIPANT_REMOVED
            ? "removed"
            : reason === DisconnectReason.ROOM_DELETED
              ? "ended"
              : "lost",
        );
      });
    room
      .connect(url, token)
      .then(() => {
        if (!alive) return;
        setBlocked(!room.canPlaybackAudio);
        emit();
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    const box = audioRef.current;
    return () => {
      alive = false;
      roomRef.current = null;
      room.removeAllListeners();
      void room.disconnect();
      box?.replaceChildren();
    };
  }, [token, url]);

  // The host changed this person's role: LiveKit applies it within a moment. If it does not,
  // the room view asks for a new token that carries the new permission.
  useEffect(() => {
    if (state !== ConnectionState.Connected) return;
    const room = roomRef.current;
    if (!canPublish && room?.localParticipant.isMicrophoneEnabled) {
      void room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
    }
    const t = window.setTimeout(() => {
      const has = Boolean(
        roomRef.current?.localParticipant.permissions?.canPublish,
      );
      if (has !== canPublish) cbs.current.onStale();
    }, 4000);
    return () => window.clearTimeout(t);
  }, [canPublish, state]);

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room || !canPublish) return;
    setMicBusy(true);
    setMicError(null);
    try {
      await room.localParticipant.setMicrophoneEnabled(!mic);
    } catch (e) {
      const name = (e as { name?: string } | null)?.name;
      setMicError(
        name === "NotAllowedError"
          ? "Permite el micrófono en el navegador para poder hablar."
          : name === "NotFoundError"
            ? "No se ha encontrado ningún micrófono en este dispositivo."
            : "No se pudo activar el micrófono.",
      );
    } finally {
      setMicBusy(false);
      setMic(room.localParticipant.isMicrophoneEnabled);
    }
  };

  const micOn = mic && canPublish;
  const label = failed
    ? "Sin conexión de audio"
    : state === ConnectionState.Connected
      ? "Audio conectado"
      : state === ConnectionState.Reconnecting ||
          state === ConnectionState.SignalReconnecting
        ? "Reconectando…"
        : state === ConnectionState.Disconnected
          ? "Desconectado"
          : "Conectando…";

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      data-testid="voice-stage"
    >
      <div ref={audioRef} hidden aria-hidden />
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium",
          state === ConnectionState.Connected && !failed
            ? "bg-emerald/12 text-emerald"
            : "bg-white/6 text-muted",
        )}
        role="status"
        data-testid="voice-state"
        data-state={failed ? "failed" : state}
      >
        {failed ? (
          <WifiOff className="size-3.5" />
        ) : state === ConnectionState.Connected ? (
          <span className="size-1.5 rounded-full bg-emerald" />
        ) : (
          <Loader2 className="size-3.5 motion-safe:animate-spin" />
        )}
        {label}
      </span>
      {failed ? (
        <Button size="sm" variant="glass" onClick={() => cbs.current.onStale()}>
          <RefreshCw /> Reintentar
        </Button>
      ) : null}
      {blocked ? (
        <Button
          size="sm"
          variant="primary"
          onClick={() => void roomRef.current?.startAudio()}
          data-testid="voice-start-audio"
        >
          <Volume2 /> Activar audio
        </Button>
      ) : null}
      {canPublish ? (
        <Button
          size="sm"
          variant={micOn ? "primary" : "glass"}
          disabled={micBusy || state !== ConnectionState.Connected}
          onClick={() => void toggleMic()}
          aria-pressed={micOn}
          data-testid="voice-mic"
        >
          {micBusy ? (
            <Loader2 className="motion-safe:animate-spin" />
          ) : micOn ? (
            <Mic />
          ) : (
            <MicOff />
          )}
          {micOn ? "Micrófono abierto" : "Activar micrófono"}
        </Button>
      ) : null}
      {micError ? (
        <p className="w-full text-[12px] text-danger" role="alert">
          {micError}
        </p>
      ) : null}
    </div>
  );
}
