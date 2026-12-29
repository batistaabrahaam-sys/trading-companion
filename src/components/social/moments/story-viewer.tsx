"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as D from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flag,
  Pause,
  Play,
  SendHorizontal,
  Star,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Menu } from "@/components/ui/menu";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { Avatar } from "../avatar";
import { ReportDialog } from "../report-dialog";
import { sb, useSocial } from "@/lib/social/account";
import { signedUrl, useSignedUrl } from "@/lib/social/media";
import { timeAgo } from "@/lib/social/format";
import { canMessage, replyToStory } from "@/lib/social/messages";
import { useRelationship } from "@/lib/social/people";
import { socialErrorMessage } from "@/lib/social/errors";
import {
  STORY_EMOJIS,
  type Story,
  markStoryViewed,
  reactToStory,
  storyKeys,
  useStoryActions,
} from "@/lib/social/stories";
import type { SocialProfile } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { HighlightDialog } from "./highlight-dialog";
import { ViewersDialog } from "./viewers-dialog";

const IMAGE_SECONDS = 6;

/** One run of Moments in the viewer: a person's active Moments or a highlight. */
export interface StoryGroup {
  key: string;
  profile: SocialProfile | null;
  title?: string;
  load: () => Promise<Story[]>;
}

type Sheet = null | "viewers" | "highlight" | "delete" | "report";

export function StoryViewer({
  groups,
  start = 0,
  startStory = 0,
  onClose,
}: {
  groups: StoryGroup[];
  start?: number;
  /** Index of the first Moment to show inside the starting group. */
  startStory?: number;
  onClose: () => void;
}) {
  const { userId, me } = useSocial();
  const qc = useQueryClient();
  const router = useRouter();
  const [pos, setPos] = useState({ g: start, s: startStory });
  const [holding, setHolding] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [muted, setMuted] = useState(true);
  const [readyId, setReadyId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [buffering, setBuffering] = useState(false);
  const [restart, setRestart] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const press = useRef<{
    t: number;
    timer: ReturnType<typeof setTimeout> | null;
  }>({ t: 0, timer: null });
  const viewed = useRef(new Set<string>());

  const group = groups[pos.g];
  const groupQuery = useQuery({
    queryKey: ["social", "stories", "group", group?.key ?? "none"],
    queryFn: () => group!.load(),
    enabled: !!group,
    staleTime: 30_000,
  });
  const stories = useMemo(() => groupQuery.data ?? [], [groupQuery.data]);
  const si = Math.min(pos.s, Math.max(0, stories.length - 1));
  const story: Story | undefined = stories[si];
  const own = story?.author_id === userId;
  const rel = useRelationship(
    userId,
    story && !own ? (group?.profile?.id ?? undefined) : undefined,
  );
  const canReply =
    !!story &&
    !own &&
    !!group?.profile &&
    canMessage(me.protected, group.profile, rel.data);

  const myReactions = useQuery({
    queryKey: ["social", "stories", "my-reactions", group?.key ?? "none"],
    enabled: stories.length > 0 && !!group && group.profile?.id !== userId,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_story_reactions")
        .select("story_id, emoji")
        .eq("user_id", userId)
        .in(
          "story_id",
          stories.map((s) => s.id),
        );
      if (error) throw error;
      return new Map(
        (data ?? []).map((r) => [r.story_id as string, r.emoji as string]),
      );
    },
  });
  const myEmoji = story ? (myReactions.data?.get(story.id) ?? null) : null;

  const url = useSignedUrl(story?.media_path);
  const ready = !!story && readyId === story.id;
  const failed = !!story && failedId === story.id;
  const [typing, setTyping] = useState(false);
  const paused =
    holding ||
    userPaused ||
    hidden ||
    sheet !== null ||
    !ready ||
    buffering ||
    typing;

  const close = useCallback(() => {
    void qc.invalidateQueries({ queryKey: storyKeys.tray });
    onClose();
  }, [qc, onClose]);

  const lenOf = useCallback(
    (g: number) =>
      (
        qc.getQueryData<Story[]>([
          "social",
          "stories",
          "group",
          groups[g]?.key,
        ]) ?? []
      ).length,
    [qc, groups],
  );

  const next = useCallback(() => {
    setBuffering(false);
    if (pos.s < lenOf(pos.g) - 1) setPos({ g: pos.g, s: pos.s + 1 });
    else if (pos.g < groups.length - 1) setPos({ g: pos.g + 1, s: 0 });
    else close();
  }, [pos, lenOf, groups.length, close]);

  const prev = useCallback(() => {
    setBuffering(false);
    if (pos.s > 0) setPos({ g: pos.g, s: pos.s - 1 });
    else if (pos.g > 0)
      setPos({ g: pos.g - 1, s: Math.max(0, lenOf(pos.g - 1) - 1) });
    else setRestart((r) => r + 1);
  }, [pos, lenOf]);

  // Pause while the tab is hidden.
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  // Keep the video in step with the progress bar.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused && !buffering) v.pause();
    else if (!paused) void v.play().catch(() => undefined);
  }, [paused, buffering, story?.id]);

  // Count the view once the media is on screen (never for your own Moments).
  useEffect(() => {
    if (!story || !ready || own || viewed.current.has(story.id)) return;
    viewed.current.add(story.id);
    void markStoryViewed(story.id).catch(() => viewed.current.delete(story.id));
  }, [story, ready, own]);

  // Warm the next image so taps feel instant.
  useEffect(() => {
    const n = stories[si + 1];
    if (!n || n.media_kind !== "image") return;
    void signedUrl(n.media_path).then((u) => {
      if (u) new Image().src = u;
    });
  }, [stories, si]);

  // A group that expired between the tray and the viewer: move on.
  const emptyGroup = groupQuery.isSuccess && stories.length === 0;
  useEffect(() => {
    if (!emptyGroup) return;
    const t = setTimeout(next, 1200);
    return () => clearTimeout(t);
  }, [emptyGroup, next]);

  function onPointerDown() {
    press.current.t = Date.now();
    press.current.timer = setTimeout(() => setHolding(true), 180);
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (press.current.timer) clearTimeout(press.current.timer);
    press.current.timer = null;
    const wasHold = Date.now() - press.current.t > 250;
    setHolding(false);
    if (wasHold) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX - r.left < r.width / 3) prev();
    else next();
  }
  function onPointerCancel() {
    if (press.current.timer) clearTimeout(press.current.timer);
    press.current.timer = null;
    setHolding(false);
  }

  async function react(emoji: string) {
    if (!story) return;
    const key = ["social", "stories", "my-reactions", group.key];
    const before = qc.getQueryData<Map<string, string>>(key);
    qc.setQueryData(key, new Map(before ?? []).set(story.id, emoji));
    try {
      await reactToStory(story.id, emoji);
    } catch (e) {
      qc.setQueryData(key, before);
      toast.error(socialErrorMessage(e));
    }
  }

  const { remove } = useStoryActions();
  const duration =
    story?.media_kind === "video"
      ? Math.min(60, Math.max(1, story.duration ?? 15))
      : IMAGE_SECONDS;
  const name =
    group?.profile?.display_name || group?.profile?.username || "Moments";

  return (
    <D.Root open onOpenChange={(v) => !v && close()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-md data-[state=open]:animate-[overlay-in_.2s_ease-out]" />
        <D.Content
          aria-describedby={undefined}
          data-testid="story-viewer"
          onKeyDown={(e) => {
            if (sheet || (e.target as HTMLElement).closest("input, textarea"))
              return;
            if (e.key === "ArrowRight") next();
            else if (e.key === "ArrowLeft") prev();
            else if (e.key === " ") {
              e.preventDefault();
              setUserPaused((v) => !v);
            }
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center outline-none sm:p-6"
        >
          <D.Title className="sr-only">
            {group?.title ? `Destacada «${group.title}»` : `Moments de ${name}`}
          </D.Title>

          {pos.g > 0 || si > 0 ? (
            <button
              type="button"
              aria-label="Moment anterior"
              onClick={prev}
              className="absolute left-4 hidden size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 lg:grid"
            >
              <ChevronLeft className="size-5" />
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Siguiente Moment"
            onClick={next}
            className="absolute right-4 hidden size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 lg:grid"
          >
            <ChevronRight className="size-5" />
          </button>

          <div className="relative flex h-full w-full max-w-[min(100vw,calc((100dvh-3rem)*9/16))] flex-col overflow-hidden bg-black sm:h-[min(100%,calc(100vw*16/9))] sm:rounded-3xl sm:border sm:border-white/10">
            {/* progress */}
            <div
              className="absolute inset-x-0 top-0 z-20 flex gap-1 px-3 pt-[calc(0.75rem+var(--safe-top))]"
              aria-hidden
            >
              {(stories.length ? stories : [null]).map((s, i) => (
                <div
                  key={s?.id ?? i}
                  className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25"
                >
                  {i < si ? <div className="h-full w-full bg-white" /> : null}
                  {i === si && story ? (
                    <div
                      key={`${story.id}-${restart}`}
                      className="h-full w-full origin-left bg-white"
                      style={{
                        animation: `story-progress ${duration}s linear forwards`,
                        animationPlayState: paused ? "paused" : "running",
                      }}
                      onAnimationEnd={next}
                    />
                  ) : null}
                </div>
              ))}
            </div>
            <p className="sr-only" aria-live="polite">
              {story ? `Moment ${si + 1} de ${stories.length} de ${name}` : ""}
            </p>

            {/* header */}
            <div className="absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 bg-gradient-to-b from-black/60 to-transparent px-3 pt-[calc(1.5rem+var(--safe-top))] pb-8">
              <Avatar profile={group?.profile} size={34} />
              <div className="min-w-0 flex-1 text-white">
                <p className="truncate text-[13px] font-semibold">
                  {group?.title ? `${group.title} · ` : ""}
                  {name}
                </p>
                {story ? (
                  <p className="flex items-center gap-1.5 text-[11px] text-white/70">
                    {timeAgo(story.created_at)}
                    {story.audience === "close_friends" ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/80 px-1.5 text-[10px] font-medium text-white">
                        <Star className="size-2.5" /> Mejores amigos
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </div>
              {story?.media_kind === "video" ? (
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Activar sonido" : "Silenciar"}
                  className="grid size-9 place-items-center rounded-full text-white hover:bg-white/15"
                >
                  {muted ? (
                    <VolumeX className="size-4.5" />
                  ) : (
                    <Volume2 className="size-4.5" />
                  )}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setUserPaused((v) => !v)}
                aria-label={userPaused ? "Reanudar" : "Pausar"}
                data-testid="story-pause"
                className="grid size-9 place-items-center rounded-full text-white hover:bg-white/15"
              >
                {userPaused ? (
                  <Play className="size-4.5" />
                ) : (
                  <Pause className="size-4.5" />
                )}
              </button>
              {story ? (
                <Menu
                  testId="story-menu"
                  buttonClassName="size-9 rounded-full text-white hover:bg-white/15 hover:text-white"
                  items={[
                    {
                      label: "Añadir a destacadas",
                      icon: <BookmarkPlus />,
                      hidden: !own,
                      onSelect: () => setSheet("highlight"),
                    },
                    {
                      label: "Eliminar Moment",
                      icon: <Trash2 />,
                      danger: true,
                      hidden: !own,
                      onSelect: () => setSheet("delete"),
                    },
                    {
                      label: "Denunciar Moment",
                      icon: <Flag />,
                      danger: true,
                      hidden: own,
                      onSelect: () => setSheet("report"),
                    },
                  ]}
                />
              ) : null}
              <D.Close
                aria-label="Cerrar"
                data-testid="story-close"
                className="grid size-9 place-items-center rounded-full text-white hover:bg-white/15"
              >
                <X className="size-5" />
              </D.Close>
            </div>

            {/* media */}
            <div
              className="relative flex flex-1 touch-none items-center justify-center select-none"
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              onPointerLeave={onPointerCancel}
              onContextMenu={(e) => e.preventDefault()}
            >
              {groupQuery.isError ? (
                <p className="px-8 text-center text-sm text-white/80">
                  No se pudieron cargar estos Moments.
                </p>
              ) : emptyGroup ? (
                <p className="px-8 text-center text-sm text-white/80">
                  Estos Moments ya no están disponibles.
                </p>
              ) : failed ? (
                <p className="px-8 text-center text-sm text-white/80">
                  No se pudo mostrar este Moment.
                </p>
              ) : story && url ? (
                story.media_kind === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={story.id}
                    src={url}
                    alt={story.caption || `Moment de ${name}`}
                    draggable={false}
                    onLoad={() => setReadyId(story.id)}
                    onError={() => setFailedId(story.id)}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <video
                    key={story.id}
                    ref={videoRef}
                    src={url}
                    muted={muted}
                    playsInline
                    preload="auto"
                    onLoadedData={() => setReadyId(story.id)}
                    onWaiting={() => setBuffering(true)}
                    onPlaying={() => setBuffering(false)}
                    onError={() => setFailedId(story.id)}
                    className="max-h-full max-w-full object-contain"
                  />
                )
              ) : null}
              {!ready && !failed && !emptyGroup && !groupQuery.isError ? (
                <span
                  className="absolute size-8 animate-spin rounded-full border-2 border-white/25 border-t-white"
                  aria-label="Cargando"
                />
              ) : null}
            </div>

            {/* footer */}
            <div className="absolute inset-x-0 bottom-0 z-20 space-y-3 bg-gradient-to-t from-black/70 to-transparent px-4 pt-10 pb-4">
              {story?.caption ? (
                <p className="text-center text-[14px] leading-snug whitespace-pre-line text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">
                  {story.caption}
                </p>
              ) : null}
              {story && own ? (
                <button
                  type="button"
                  onClick={() => setSheet("viewers")}
                  data-testid="story-viewers-open"
                  className="mx-auto flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                >
                  <Eye className="size-3.5" /> {story.view_count}{" "}
                  {story.view_count === 1 ? "vista" : "vistas"}
                </button>
              ) : story ? (
                <div
                  className="flex items-center justify-center gap-1.5"
                  role="group"
                  aria-label="Reaccionar"
                >
                  {STORY_EMOJIS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => void react(e)}
                      aria-label={`Reaccionar con ${e}`}
                      aria-pressed={myEmoji === e}
                      data-testid="story-react"
                      className={cn(
                        "grid size-10 place-items-center rounded-full text-xl transition-transform hover:scale-110 active:scale-95",
                        myEmoji === e
                          ? "bg-white/30 ring-2 ring-white/70"
                          : "bg-white/10",
                      )}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              ) : null}
              {canReply && story ? (
                <StoryReply
                  key={story.id}
                  name={name}
                  onTyping={setTyping}
                  onSend={async (text) => {
                    const conv = await replyToStory(story.id, text);
                    toast.success("Respuesta enviada", {
                      action: {
                        label: "Ver chat",
                        onClick: () => {
                          close();
                          router.push(`/app/social/messages/${conv}`);
                        },
                      },
                    });
                  }}
                />
              ) : null}
              {group?.profile && !own && story ? (
                <p className="flex items-center justify-center gap-1 text-[11px] text-white/55">
                  <Users className="size-3" /> Solo {group.profile.display_name}{" "}
                  ve tu reacción{canReply ? " o respuesta" : ""}
                </p>
              ) : null}
            </div>
          </div>

          {story && own ? (
            <>
              <ViewersDialog
                story={story}
                open={sheet === "viewers"}
                onOpenChange={(v) => setSheet(v ? "viewers" : null)}
              />
              <HighlightDialog
                story={story}
                open={sheet === "highlight"}
                onOpenChange={(v) => setSheet(v ? "highlight" : null)}
              />
              <ConfirmDialog
                open={sheet === "delete"}
                onOpenChange={(v) => setSheet(v ? "delete" : null)}
                title="¿Eliminar este Moment?"
                description="Desaparecerá también de tus destacadas. No se puede deshacer."
                confirmLabel="Eliminar"
                danger
                onConfirm={() =>
                  remove.mutate(story, {
                    onSuccess: () => {
                      toast.success("Moment eliminado");
                      void qc.invalidateQueries({
                        queryKey: ["social", "stories", "group", group.key],
                      });
                      if (stories.length <= 1) close();
                    },
                    onError: (e) => toast.error(socialErrorMessage(e)),
                  })
                }
              />
            </>
          ) : story ? (
            <ReportDialog
              open={sheet === "report"}
              onOpenChange={(v) => setSheet(v ? "report" : null)}
              target="story"
              id={story.id}
            />
          ) : null}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Private reply to a Moment: it arrives in the author's Messenger. */
function StoryReply({
  name,
  onTyping,
  onSend,
}: {
  name: string;
  onTyping: (v: boolean) => void;
  onSend: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => () => onTyping(false), [onTyping]);
  async function submit() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      await onSend(body);
      setText("");
      onTyping(false);
      (document.activeElement as HTMLElement | null)?.blur();
    } catch (e) {
      toast.error(socialErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 1000))}
        onFocus={() => onTyping(true)}
        onBlur={() => !text.trim() && onTyping(false)}
        placeholder={`Responder a ${name}…`}
        aria-label={`Responder a ${name}`}
        className="h-10 min-w-0 flex-1 rounded-full border border-white/25 bg-black/30 px-4 text-[13.5px] text-white outline-none placeholder:text-white/55 focus:border-white/60"
        data-testid="story-reply"
      />
      <button
        type="submit"
        disabled={!text.trim() || busy}
        aria-label="Enviar respuesta"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 disabled:opacity-40"
        data-testid="story-reply-send"
      >
        <SendHorizontal className="size-4" />
      </button>
    </form>
  );
}
