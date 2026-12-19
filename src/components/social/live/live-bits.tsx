"use client";

import Link from "next/link";
import { CalendarClock, Headphones, Radio } from "lucide-react";
import { GlassPanel } from "@/components/ui/panel";
import { type LiveRoom, VISIBILITY_LABEL } from "@/lib/social/live";
import { compact } from "@/lib/social/format";
import { topicLabel } from "@/lib/social/topics";
import { Avatar } from "../avatar";

export function whenLabel(iso: string) {
  return new Date(iso).toLocaleString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-danger/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-danger">
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full rounded-full bg-danger opacity-70 motion-safe:animate-ping" />
        <span className="relative inline-flex size-1.5 rounded-full bg-danger" />
      </span>
      En directo
    </span>
  );
}

export function RoomCard({ room }: { room: LiveRoom }) {
  return (
    <li>
      <Link
        href={`/app/social/live/${room.id}`}
        className="glass glass-lift flex h-full flex-col gap-2 !rounded-2xl p-4"
        data-testid="room-card"
        data-status={room.status}
      >
        <div className="flex items-center gap-2 text-[11.5px] text-muted">
          {room.status === "live" ? (
            <LiveBadge />
          ) : room.scheduled_for ? (
            <span className="inline-flex items-center gap-1 font-medium text-fg/80">
              <CalendarClock className="size-3.5 text-accent" />
              {whenLabel(room.scheduled_for)}
            </span>
          ) : null}
          <span className="truncate">
            {VISIBILITY_LABEL[room.visibility]}
            {room.community ? ` · ${room.community.name}` : ""}
          </span>
          {room.status === "live" ? (
            <span
              className="ml-auto inline-flex shrink-0 items-center gap-1"
              aria-label={`${room.participants_count} personas`}
            >
              <Headphones className="size-3.5" />
              {compact(room.participants_count)}
            </span>
          ) : null}
        </div>
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">
          {room.title}
        </h3>
        {room.description ? (
          <p className="line-clamp-2 text-[12.5px] text-muted">
            {room.description}
          </p>
        ) : null}
        <div className="mt-auto flex items-center gap-2 pt-1 text-[12px] text-muted">
          <Avatar profile={room.host} size={22} />
          <span className="truncate">
            {room.host?.display_name ?? "Anfitrión"}
          </span>
          {room.topic ? (
            <span className="ml-auto shrink-0 rounded-full bg-white/6 px-2 py-0.5 text-[11px]">
              {topicLabel(room.topic)}
            </span>
          ) : null}
        </div>
      </Link>
    </li>
  );
}

/** Shown instead of rooms when the server has no LiveKit: nothing is simulated. */
export function LiveSetup() {
  return (
    <GlassPanel
      level="premium"
      className="space-y-4 p-6 sm:p-7"
      data-testid="live-setup"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl border border-white/10 bg-accent/10 text-accent">
          <Radio className="size-5" />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold">
            Las salas de voz necesitan LiveKit
          </h2>
          <p className="text-[12.5px] text-muted">
            Todavía no están activadas en este servidor.
          </p>
        </div>
      </div>
      <p className="text-[13px] leading-relaxed text-fg/85">
        Live Rooms usa LiveKit (WebRTC) para el audio en tiempo real. Sin un
        servidor de LiveKit no se pueden crear ni abrir salas: no simulamos
        llamadas ni participantes.
      </p>
      <ol className="list-decimal space-y-1.5 pl-5 text-[12.5px] text-fg/85">
        <li>
          Crea un proyecto en LiveKit Cloud o instala tu propio servidor
          LiveKit.
        </li>
        <li>
          Añade <code className="text-accent">LIVEKIT_URL</code> (wss://…),{" "}
          <code className="text-accent">LIVEKIT_API_KEY</code> y{" "}
          <code className="text-accent">LIVEKIT_API_SECRET</code> como variables
          secretas del servidor en Cloudflare (Settings → Variables and
          Secrets), nunca con el prefijo NEXT_PUBLIC_.
        </li>
        <li>
          Vuelve a desplegar. Las claves se quedan en el servidor: el navegador
          solo recibe un permiso temporal para cada sala.
        </li>
      </ol>
    </GlassPanel>
  );
}
