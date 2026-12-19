"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarClock,
  Flag,
  Hand,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Mic,
  MicOff,
  Play,
  Radio,
  ShieldCheck,
  Square,
  Trash2,
  UserMinus,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import {
  type LiveParticipant,
  type LiveRole,
  type LiveRoom,
  VISIBILITY_LABEL,
  fetchLiveToken,
  liveKeys,
  pingRoom,
  useLiveActions,
  useLiveConfigured,
  useLiveParticipants,
  useLiveRoom,
  useRoomTopic,
} from "@/lib/social/live";
import { topicLabel } from "@/lib/social/topics";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { ReportDialog } from "../report-dialog";
import { SafetyNote } from "../safety-note";
import { LiveBadge, LiveSetup, whenLabel } from "./live-bits";
import type { GoneReason, MediaState } from "./voice-stage";

// the WebRTC client is only downloaded once someone enters a room
const VoiceStage = dynamic(() => import("./voice-stage"), {
  ssr: false,
  loading: () => (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
      <Loader2 className="size-3.5 motion-safe:animate-spin" /> Preparando el
      audio…
    </span>
  ),
});

const NO_MEDIA: MediaState = { speaking: [], micOn: [], connected: [] };
type Phase = "idle" | "joining" | "in" | "lost" | "removed";

export function RoomView({ id }: { id: string }) {
  const q = useLiveRoom(id);
  const cfg = useLiveConfigured();
  if (q.isPending || cfg.isPending)
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-48 rounded-3xl" />
        <Skeleton className="h-40 rounded-3xl" />
      </div>
    );
  if (q.isError)
    return (
      <ErrorState
        message={socialErrorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  if (!q.data)
    return (
      <div className="glass">
        <EmptyState
          icon={<Radio />}
          title="Esta sala no está disponible"
          description="Puede que se haya eliminado o que sea solo para seguidores o miembros de una comunidad."
          action={
            <Button size="sm" variant="ghost" asChild>
              <Link href="/app/social/live">Ver salas</Link>
            </Button>
          }
        />
      </div>
    );
  return <RoomBody room={q.data} configured={cfg.data === true} />;
}

function RoomBody({
  room,
  configured,
}: {
  room: LiveRoom;
  configured: boolean;
}) {
  const { userId, me } = useSocial();
  const router = useRouter();
  const qc = useQueryClient();
  const isHost = room.host_id === userId;
  const live = room.status === "live";
  const people = useLiveParticipants(room.id, live);
  const { join, leave, start, hand, moderate, remove } = useLiveActions(
    room.id,
  );
  const [phase, setPhase] = useState<Phase>("idle");
  const [conn, setConn] = useState<{ token: string; url: string } | null>(null);
  const [media, setMedia] = useState<MediaState>(NO_MEDIA);
  const [report, setReport] = useState(false);
  const [confirm, setConfirm] = useState<
    "end" | "delete" | LiveParticipant | null
  >(null);
  const joined = useRef<LiveRole | null>(null);
  const renewing = useRef(false);
  const fail = (e: unknown) => toast.error(socialErrorMessage(e));

  const inRoom = live && phase === "in" && !!conn;
  const list = people.data ?? [];
  const mine = list.find((p) => p.user_id === userId);
  const role: LiveRole | null = inRoom ? (mine?.role ?? null) : null;
  const canPublish = role === "host" || role === "speaker";
  const amHost = isHost && live;

  const stop = (next: Phase) => {
    joined.current = null;
    setConn(null);
    setMedia(NO_MEDIA);
    setPhase(next);
  };
  const refreshRoom = () => {
    void qc.invalidateQueries({ queryKey: liveKeys.room(room.id) });
    void qc.invalidateQueries({ queryKey: liveKeys.people(room.id) });
  };

  const renew = async () => {
    if (renewing.current) return;
    renewing.current = true;
    try {
      const t = await fetchLiveToken(room.id);
      setConn({ token: t.token, url: t.url });
      setPhase("in");
    } catch (e) {
      stop("idle");
      refreshRoom();
      fail(e);
    } finally {
      renewing.current = false;
    }
  };

  const gone = (r: GoneReason) => {
    if (r === "removed") {
      stop("removed");
      toast.error(socialErrorMessage(new Error("social:removed_from_room")));
    } else if (r === "ended") {
      stop("idle");
      refreshRoom();
    } else {
      setConn(null);
      setMedia(NO_MEDIA);
      setPhase("lost");
    }
  };

  useRoomTopic(room.id, userId, live, (e) => {
    if (e.type === "removed") gone("removed");
    else if (e.type === "ended") {
      if (joined.current) toast.info("La sala ha terminado.");
      gone("ended");
    } else if (joined.current)
      toast.info(
        e.role === "speaker"
          ? "Ya puedes hablar: activa tu micrófono cuando quieras."
          : "Has vuelto a escuchar.",
      );
  });

  // Presence: a ping every 45 s. Someone who stops pinging leaves after 2 minutes.
  const tick = useRef<() => void>(() => {});
  useEffect(() => {
    tick.current = () => {
      pingRoom(room.id)
        .then((s) => {
          if (s === "ended") gone("ended");
          else if (s === "left") {
            stop("idle");
            refreshRoom();
            toast.info("Has salido de la sala.");
          }
        })
        .catch(() => {});
    };
  });
  useEffect(() => {
    if (!inRoom) return;
    const t = window.setInterval(() => tick.current(), 45_000);
    return () => window.clearInterval(t);
  }, [inRoom]);

  // Leaving the page leaves the room. The host's room stays open 5 minutes so they can come back.
  useEffect(() => {
    const bye = () => {
      const r = joined.current;
      joined.current = null;
      if (!r || r === "host") return;
      const body = JSON.stringify({ room: room.id });
      // a beacon survives the page closing; fetch with keepalive is the fallback
      if (navigator.sendBeacon?.("/api/social/live/leave", body)) return;
      void fetch("/api/social/live/leave", {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body,
      }).catch(() => {});
    };
    window.addEventListener("pagehide", bye);
    return () => {
      window.removeEventListener("pagehide", bye);
      bye();
    };
  }, [room.id]);

  const enter = async () => {
    setPhase("joining");
    let r: LiveRole | null = null;
    try {
      r = await join.mutateAsync();
      joined.current = r;
      const t = await fetchLiveToken(room.id);
      setConn({ token: t.token, url: t.url });
      setPhase("in");
    } catch (e) {
      if (r && r !== "host") leave.mutate();
      joined.current = null;
      setPhase("idle");
      fail(e);
    }
  };

  const exit = () => {
    leave.mutate(undefined, { onError: fail });
    stop("idle");
  };

  const setRole = (p: LiveParticipant, next: "speaker" | "listener") =>
    moderate.mutate(
      { action: "role", user: p.user_id, role: next },
      {
        onSuccess: (r) => {
          if (r.livekit === "error")
            toast.warning(
              "Cambio guardado. El audio puede tardar unos segundos en aplicarse.",
            );
        },
        onError: fail,
      },
    );

  const hostMenu = (p: LiveParticipant): MenuItem[] => [
    {
      label: "Invitar a hablar",
      icon: <Mic />,
      hidden: p.role !== "listener",
      onSelect: () => setRole(p, "speaker"),
      testId: "room-invite",
    },
    {
      label: "Pasar a oyente",
      icon: <MicOff />,
      hidden: p.role !== "speaker",
      onSelect: () => setRole(p, "listener"),
      testId: "room-demote",
    },
    {
      label: "Sacar de la sala",
      icon: <UserMinus />,
      danger: true,
      onSelect: () => setConfirm(p),
      testId: "room-remove",
    },
  ];

  const speakers = list.filter((p) => p.role !== "listener");
  const listeners = list.filter((p) => p.role === "listener");
  const hands = listeners.filter((p) => p.hand_raised);
  const unseen = Math.max(0, room.participants_count - list.length);
  const speaking = new Set(media.speaking);
  const micOn = new Set(media.micOn);

  return (
    <div
      className="space-y-4"
      data-testid="room-view"
      data-status={room.status}
    >
      <Button variant="ghost" size="sm" asChild>
        <Link href="/app/social/live">
          <ArrowLeft /> Live Rooms
        </Link>
      </Button>

      <section className="glass space-y-3.5 !rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-2 text-[11.5px] text-muted">
          {live ? (
            <LiveBadge />
          ) : room.status === "scheduled" && room.scheduled_for ? (
            <span className="inline-flex items-center gap-1 font-medium text-fg/80">
              <CalendarClock className="size-3.5 text-accent" />
              {whenLabel(room.scheduled_for)}
            </span>
          ) : (
            <span className="rounded-full bg-white/6 px-2 py-0.5 font-medium">
              Terminada
            </span>
          )}
          <span className="truncate">
            {VISIBILITY_LABEL[room.visibility]}
            {room.community ? ` · ${room.community.name}` : ""}
          </span>
          <Menu
            className="ml-auto"
            testId="room-menu"
            items={[
              {
                label: "Copiar enlace",
                icon: <Link2 />,
                onSelect: () =>
                  void navigator.clipboard
                    ?.writeText(
                      `${window.location.origin}/app/social/live/${room.id}`,
                    )
                    .then(() => toast.success("Enlace copiado")),
              },
              {
                label: "Denunciar sala",
                icon: <Flag />,
                hidden: isHost,
                onSelect: () => setReport(true),
                testId: "room-report",
              },
              {
                label: "Eliminar sala",
                icon: <Trash2 />,
                danger: true,
                hidden: !isHost || live,
                onSelect: () => setConfirm("delete"),
                testId: "room-delete",
              },
            ]}
          />
        </div>
        <h1
          className="font-display text-xl font-semibold leading-snug tracking-tight"
          data-testid="room-title"
        >
          {room.title}
        </h1>
        {room.description ? (
          <p className="whitespace-pre-line text-[13px] text-fg/85">
            {room.description}
          </p>
        ) : null}
        <div className="flex items-center gap-2 text-[12.5px] text-muted">
          <Avatar profile={room.host} size={26} link />
          <span className="truncate">
            Anfitrión:{" "}
            <span className="text-fg">
              {room.host?.display_name ?? "Anfitrión"}
            </span>
          </span>
          {room.topic ? (
            <span className="ml-auto shrink-0 rounded-full bg-white/6 px-2 py-0.5 text-[11px]">
              {topicLabel(room.topic)}
            </span>
          ) : null}
        </div>
        <SafetyNote flags={room.flags} />

        {room.status === "ended" ? (
          <p
            className="glass-inset rounded-xl px-3 py-2.5 text-[12.5px] text-muted"
            data-testid="room-ended"
          >
            Esta sala terminó
            {room.ended_at ? ` el ${whenLabel(room.ended_at)}` : ""}. Las salas
            no se graban.
          </p>
        ) : !configured ? null : room.status === "scheduled" ? (
          <div className="flex flex-wrap items-center gap-2">
            {isHost ? (
              <Button
                variant="primary"
                size="sm"
                disabled={start.isPending || phase === "joining"}
                onClick={() =>
                  start.mutate(undefined, {
                    onSuccess: () => void enter(),
                    onError: fail,
                  })
                }
                data-testid="room-start"
              >
                {start.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Play />
                )}
                Empezar ahora
              </Button>
            ) : null}
            <p className="text-[12px] text-muted">
              {isHost
                ? "Al empezar se avisa a tu audiencia."
                : "Te avisaremos cuando empiece si sigues a quien la organiza."}
            </p>
          </div>
        ) : phase === "removed" ? (
          <p
            className="rounded-xl bg-danger/10 px-3 py-2.5 text-[12.5px] text-danger"
            data-testid="room-removed"
          >
            El anfitrión te ha sacado de esta sala.
          </p>
        ) : inRoom ? (
          <div
            className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-3"
            data-testid="room-controls"
          >
            <VoiceStage
              token={conn.token}
              url={conn.url}
              canPublish={canPublish}
              onMedia={setMedia}
              onGone={gone}
              onStale={() => void renew()}
            />
            {role === "listener" && !me.protected ? (
              <Button
                size="sm"
                variant={mine?.hand_raised ? "primary" : "glass"}
                disabled={hand.isPending}
                aria-pressed={!!mine?.hand_raised}
                onClick={() =>
                  hand.mutate(!mine?.hand_raised, { onError: fail })
                }
                data-testid="room-hand"
              >
                <Hand />{" "}
                {mine?.hand_raised ? "Bajar la mano" : "Pedir la palabra"}
              </Button>
            ) : null}
            {isHost ? (
              <Button
                size="sm"
                variant="danger"
                className="ml-auto"
                onClick={() => setConfirm("end")}
                data-testid="room-end"
              >
                <Square /> Terminar sala
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto"
                onClick={exit}
                data-testid="room-leave"
              >
                <LogOut /> Salir
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-3">
            <Button
              variant="primary"
              size="sm"
              disabled={phase === "joining"}
              onClick={() => void (phase === "lost" ? renew() : enter())}
              data-testid="room-join"
            >
              {phase === "joining" ? (
                <Loader2 className="animate-spin" />
              ) : phase === "lost" ? (
                <Volume2 />
              ) : (
                <LogIn />
              )}
              {phase === "lost"
                ? "Volver a conectar"
                : isHost
                  ? "Entrar como anfitrión"
                  : "Entrar a escuchar"}
            </Button>
            {isHost ? (
              <Button
                size="sm"
                variant="danger"
                className="ml-auto"
                onClick={() => setConfirm("end")}
                data-testid="room-end"
              >
                <Square /> Terminar sala
              </Button>
            ) : null}
            <p className="w-full text-[12px] text-muted">
              {phase === "lost"
                ? "Se perdió la conexión de audio."
                : isHost
                  ? "Si sales de esta página, la sala sigue abierta 5 minutos para que puedas volver."
                  : "Entras escuchando. Tu micrófono nunca se activa sin que lo pulses."}
            </p>
          </div>
        )}
        {live && me.protected ? (
          <p className="flex items-start gap-2 rounded-xl bg-accent/10 px-3 py-2 text-[12px] text-fg/85">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
            Tu cuenta está protegida: puedes escuchar, pero no hablar ni pedir
            la palabra, y no apareces en la lista de participantes.
          </p>
        ) : null}
      </section>

      {!configured && room.status !== "ended" ? <LiveSetup /> : null}

      {live && configured ? (
        <section
          className="glass space-y-4 !rounded-3xl p-4 sm:p-5"
          data-testid="room-stage"
        >
          {amHost && hands.length ? (
            <div className="space-y-2" data-testid="room-hands">
              <h2 className="flex items-center gap-1.5 text-[13px] font-semibold">
                <Hand className="size-4 text-accent" /> Piden la palabra (
                {hands.length})
              </h2>
              <ul className="space-y-1.5">
                {hands.map((p) => (
                  <li
                    key={p.user_id}
                    className="glass-inset flex items-center gap-2 rounded-xl px-2.5 py-2"
                  >
                    <Avatar profile={p.profile} size={28} />
                    <span className="min-w-0 flex-1 truncate text-[13px]">
                      {p.profile?.display_name ?? "Participante"}
                    </span>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={moderate.isPending}
                      onClick={() => setRole(p, "speaker")}
                      data-testid="hand-accept"
                    >
                      Invitar a hablar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={moderate.isPending}
                      onClick={() => setRole(p, "listener")}
                    >
                      Ahora no
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="space-y-2.5">
            <h2 className="text-[13px] font-semibold">
              Hablan ({speakers.length})
            </h2>
            {people.isPending ? (
              <Skeleton className="h-24 rounded-2xl" />
            ) : people.isError ? (
              <ErrorState
                message={socialErrorMessage(people.error)}
                onRetry={() => void people.refetch()}
              />
            ) : (
              <ul
                className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6"
                data-testid="room-speakers"
              >
                {speakers.map((p) => {
                  const talking = inRoom && speaking.has(p.user_id);
                  return (
                    <li
                      key={p.user_id}
                      className="flex min-w-0 flex-col items-center gap-1 text-center"
                      data-testid="room-speaker"
                      data-user={p.user_id}
                      data-speaking={talking}
                    >
                      <div
                        className={cn(
                          "relative rounded-full p-0.5 ring-2 transition-shadow motion-reduce:transition-none",
                          talking ? "ring-emerald" : "ring-transparent",
                        )}
                      >
                        <Avatar profile={p.profile} size={56} />
                        {inRoom ? (
                          <span
                            className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border border-white/10 bg-bg"
                            aria-label={
                              micOn.has(p.user_id)
                                ? "Micrófono abierto"
                                : "Micrófono cerrado"
                            }
                          >
                            {micOn.has(p.user_id) ? (
                              <Mic className="size-3 text-emerald" />
                            ) : (
                              <MicOff className="size-3 text-muted" />
                            )}
                          </span>
                        ) : null}
                      </div>
                      <span className="w-full truncate text-[12px] font-medium">
                        {p.user_id === userId
                          ? "Tú"
                          : (p.profile?.display_name ?? "Participante")}
                      </span>
                      <span className="text-[10.5px] text-muted">
                        {p.role === "host" ? "Anfitrión" : "Ponente"}
                      </span>
                      {amHost && p.user_id !== userId ? (
                        <Menu
                          label={`Opciones de ${p.profile?.display_name ?? "participante"}`}
                          testId="speaker-menu"
                          items={hostMenu(p)}
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="space-y-2.5">
            <h2 className="text-[13px] font-semibold">
              Escuchan ({listeners.length + unseen})
            </h2>
            {listeners.length || unseen ? (
              <ul className="flex flex-wrap gap-2" data-testid="room-listeners">
                {listeners.map((p) => (
                  <li
                    key={p.user_id}
                    className="glass-inset flex max-w-full items-center gap-2 rounded-full py-1 pl-1 pr-2"
                    data-testid="room-listener"
                    data-user={p.user_id}
                  >
                    <Avatar profile={p.profile} size={26} />
                    <span className="max-w-[9rem] truncate text-[12px]">
                      {p.user_id === userId
                        ? "Tú"
                        : (p.profile?.display_name ?? "Participante")}
                    </span>
                    {p.hand_raised ? (
                      <Hand
                        className="size-3.5 text-accent"
                        aria-label="Pide la palabra"
                      />
                    ) : null}
                    {amHost ? (
                      <Menu
                        label={`Opciones de ${p.profile?.display_name ?? "participante"}`}
                        testId="listener-menu"
                        items={hostMenu(p)}
                      />
                    ) : null}
                  </li>
                ))}
                {unseen ? (
                  <li className="flex items-center rounded-full px-2 text-[12px] text-muted">
                    +{unseen}
                  </li>
                ) : null}
              </ul>
            ) : (
              <p className="text-[12px] text-muted">
                Nadie escucha todavía. Comparte el enlace de la sala.
              </p>
            )}
          </div>
        </section>
      ) : null}

      <ReportDialog
        open={report}
        onOpenChange={setReport}
        target="live_room"
        id={room.id}
      />
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={
          confirm === "end"
            ? "¿Terminar la sala?"
            : confirm === "delete"
              ? "¿Eliminar la sala?"
              : "¿Sacar a esta persona de la sala?"
        }
        description={
          confirm === "end"
            ? "Se corta el audio para todos y la sala queda cerrada."
            : confirm === "delete"
              ? "Desaparece de la lista. No se puede deshacer."
              : "Sale ahora y no podrá volver a entrar en esta sala."
        }
        confirmLabel={
          confirm === "end"
            ? "Terminar"
            : confirm === "delete"
              ? "Eliminar"
              : "Sacar"
        }
        danger
        onConfirm={() => {
          const c = confirm;
          setConfirm(null);
          if (c === "end") {
            // hang up first, so the audio closes cleanly before the server deletes the room
            stop("idle");
            moderate.mutate(
              { action: "end" },
              {
                onSuccess: () => toast.success("Sala terminada"),
                onError: fail,
              },
            );
          } else if (c === "delete")
            remove.mutate(undefined, {
              onSuccess: () => {
                toast.success("Sala eliminada");
                router.push("/app/social/live");
              },
              onError: fail,
            });
          else if (c)
            moderate.mutate(
              { action: "remove", user: c.user_id },
              { onError: fail },
            );
        }}
      />
    </div>
  );
}
