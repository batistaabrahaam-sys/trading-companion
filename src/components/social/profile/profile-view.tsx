"use client";

import { RoleOf } from "@/components/role-badge";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Ban,
  CalendarDays,
  Flag,
  FolderOpen,
  Link2,
  Lock,
  MessageCircle,
  PenLine,
  Settings2,
  ShieldCheck,
  UserRoundX,
  VolumeX,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { Menu } from "@/components/ui/menu";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import { canMessage, startDirect } from "@/lib/social/messages";
import { socialErrorMessage } from "@/lib/social/errors";
import { compact } from "@/lib/social/format";
import { useSignedUrl } from "@/lib/social/media";
import {
  useBlock,
  useMute,
  useProfileByUsername,
  useRelationship,
} from "@/lib/social/people";
import { topicLabel } from "@/lib/social/topics";
import type { SocialProfile } from "@/lib/social/types";
import { MemberFrame } from "@/components/iglu/frame";
import { openFrames } from "@/components/iglu/frames-dialog";
import { ProfileMedals } from "@/components/iglu/medal";
import { ProfileIgluCard } from "@/components/iglu/iglu";
import { Avatar } from "../avatar";
import { FollowButton } from "../follow-button";
import { RichText } from "../rich-text";
import { ReportDialog } from "../report-dialog";
import { PostList } from "../feed/post-list";
import { HighlightsRow } from "../moments/highlights-row";
import { CollectionsGrid } from "./collections-grid";
import { EditProfileDialog } from "./edit-profile";
import { PeopleDialog } from "./people-dialog";
import { ProfileExtras } from "./profile-extras";

type Tab = "posts" | "collections" | "saved";

function ProfileSkeleton() {
  return (
    <div
      className="glass overflow-hidden !rounded-3xl"
      aria-busy="true"
      aria-label="Cargando perfil"
    >
      <Skeleton className="h-36 !rounded-none" />
      <div className="space-y-3 p-5">
        <Skeleton className="-mt-14 size-24 !rounded-full" />
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
    </div>
  );
}

export function ProfileView({ username }: { username: string }) {
  const q = useProfileByUsername(username);
  if (q.isPending) return <ProfileSkeleton />;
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
          icon={<UserRoundX />}
          title="Este perfil no está disponible"
          description="Puede que el nombre de usuario haya cambiado o que la cuenta no exista. Si la bloqueaste, puedes desbloquearla en Privacidad y ajustes."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/app/social/explore">Buscar personas</Link>
            </Button>
          }
        />
      </div>
    );
  return <Profile key={q.data.id} p={q.data} />;
}

function Profile({ p }: { p: SocialProfile }) {
  const { userId, me } = useSocial();
  const own = p.id === userId;
  const rel = useRelationship(userId, p.id);
  const block = useBlock(userId);
  const mute = useMute(userId);
  const banner = useSignedUrl(p.banner_path);
  const router = useRouter();
  const [people, setPeople] = useState<"followers" | "following" | null>(null);
  const [edit, setEdit] = useState(false);
  const [report, setReport] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [tab, setTab] = useState<Tab>("posts");

  const r = rel.data;
  const canSee =
    own || p.visibility === "public" || r?.following === "accepted";
  const locked = !own && !canSee && !rel.isPending;
  const showMessage = !own && canMessage(me.protected, p, r);
  const [opening, setOpening] = useState(false);

  async function openChat() {
    setOpening(true);
    try {
      router.push(`/app/social/messages/${await startDirect(p.id)}`);
    } catch (e) {
      toast.error(socialErrorMessage(e));
      setOpening(false);
    }
  }

  function copyLink() {
    void navigator.clipboard
      ?.writeText(`${window.location.origin}/app/social/u/${p.username}`)
      .then(() => toast.success("Enlace copiado"))
      .catch(() => toast.error("No se pudo copiar el enlace"));
  }

  const tabs: { value: Tab; label: string }[] = [
    { value: "posts", label: "Publicaciones" },
    { value: "collections", label: "Colecciones" },
  ];
  if (own) tabs.push({ value: "saved", label: "Guardados" });

  return (
    <div className="space-y-4" data-testid="profile-view">
      <section className="glass overflow-hidden !rounded-3xl">
        <div
          className="h-32 bg-gradient-to-br from-accent/30 via-white/[0.03] to-orange/25 bg-cover bg-center sm:h-40"
          style={{ backgroundImage: banner ? `url("${banner}")` : undefined }}
          role={banner ? "img" : undefined}
          aria-label={banner ? `Portada de ${p.display_name}` : undefined}
        />
        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-12 flex items-end justify-between gap-3">
            <MemberFrame own={own} id={p.id} size={96} width={5}>
              <Avatar profile={p} size={96} className="ring-4 ring-bg" />
            </MemberFrame>
            <div className="flex items-center gap-1.5 pb-1">
              {own ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEdit(true)}
                    data-testid="profile-edit"
                  >
                    <PenLine /> Editar perfil
                  </Button>
                  <Button size="sm" variant="outline" onClick={openFrames}>
                    Marcos
                  </Button>
                  <Button
                    asChild
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Privacidad y ajustes"
                  >
                    <Link href="/app/social/settings">
                      <Settings2 />
                    </Link>
                  </Button>
                </>
              ) : (
                <>
                  <FollowButton id={p.id} />
                  {showMessage ? (
                    <Button
                      size="icon-sm"
                      variant="glass"
                      aria-label="Enviar mensaje"
                      title="Enviar mensaje"
                      disabled={opening}
                      onClick={() => void openChat()}
                      data-testid="profile-message"
                    >
                      <MessageCircle />
                    </Button>
                  ) : null}
                  <Menu
                    testId="profile-menu"
                    items={[
                      {
                        label: "Copiar enlace del perfil",
                        icon: <Link2 />,
                        onSelect: copyLink,
                      },
                      {
                        label: r?.muted ? "Dejar de silenciar" : "Silenciar",
                        icon: r?.muted ? <Volume2 /> : <VolumeX />,
                        hidden: !r,
                        onSelect: () =>
                          mute.mutate(
                            { id: p.id, mute: !r?.muted },
                            {
                              onSuccess: () =>
                                toast.success(
                                  r?.muted
                                    ? "Ya no está silenciada"
                                    : "Silenciada: no verás sus publicaciones ni Moments",
                                ),
                              onError: (e) =>
                                toast.error(socialErrorMessage(e)),
                            },
                          ),
                      },
                      {
                        label: "Bloquear",
                        icon: <Ban />,
                        danger: true,
                        hidden: !r,
                        testId: "profile-block",
                        onSelect: () => setConfirmBlock(true),
                      },
                      {
                        label: "Denunciar perfil",
                        icon: <Flag />,
                        danger: true,
                        onSelect: () => setReport(true),
                        testId: "profile-report",
                      },
                    ]}
                  />
                </>
              )}
            </div>
          </div>

          <div className="mt-3 space-y-1">
            <h1
              className="font-display text-xl font-semibold tracking-tight"
              data-testid="profile-name"
            >
              {p.display_name}
            </h1>
            <RoleOf id={p.id} className="my-1" />
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
              @{p.username}
              {r?.followsMe ? (
                <span className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[11px]">
                  Te sigue
                </span>
              ) : null}
              {p.visibility === "private" ? (
                <span className="inline-flex items-center gap-1 text-[11px]">
                  <Lock className="size-3" /> Privada
                </span>
              ) : null}
            </p>
          </div>
          {p.bio ? (
            <RichText
              text={p.bio}
              className="mt-3 text-[14px] leading-relaxed whitespace-pre-wrap break-words text-fg/90"
            />
          ) : null}
          {p.interests.length ? (
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Intereses">
              {p.interests.map((t) => (
                <li key={t}>
                  <Link
                    href={`/app/social/explore?topic=${t}`}
                    className="inline-block rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-fg/80 hover:border-accent/50"
                  >
                    {topicLabel(t)}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted">
            <CalendarDays className="size-3.5" /> Se unió en{" "}
            {new Date(p.created_at).toLocaleDateString("es-ES", {
              month: "long",
              year: "numeric",
            })}
          </p>
          <ProfileMedals id={p.id} />
          <ProfileIgluCard own={own} id={p.id} name={p.display_name} />
          <div className="mt-4 flex gap-5 text-[13px]">
            <span>
              <b className="font-semibold">{compact(p.posts_count)}</b>{" "}
              <span className="text-muted">publicaciones</span>
            </span>
            <button
              type="button"
              className="hover:underline disabled:no-underline"
              disabled={locked}
              onClick={() => setPeople("followers")}
              data-testid="profile-followers"
            >
              <b className="font-semibold">{compact(p.followers_count)}</b>{" "}
              <span className="text-muted">seguidores</span>
            </button>
            <button
              type="button"
              className="hover:underline disabled:no-underline"
              disabled={locked}
              onClick={() => setPeople("following")}
              data-testid="profile-following"
            >
              <b className="font-semibold">{compact(p.following_count)}</b>{" "}
              <span className="text-muted">siguiendo</span>
            </button>
          </div>
          {own && me.protected ? (
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-accent/8 px-3 py-2 text-[12px] text-fg/85">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
              Cuenta protegida: tu perfil es privado, no apareces en búsquedas
              para desconocidos y solo te pueden escribir seguidores mutuos.
            </p>
          ) : null}
        </div>
      </section>

      {locked ? (
        <div className="glass">
          <EmptyState
            icon={<Lock />}
            title="Esta cuenta es privada"
            description={
              r?.following === "pending"
                ? "Tu solicitud está pendiente."
                : "Síguela para ver sus publicaciones, Moments y colecciones."
            }
          />
        </div>
      ) : (
        <>
          <ProfileExtras p={p} />
          <HighlightsRow owner={p} />
          <Segmented
            value={tab}
            onChange={setTab}
            options={tabs}
            className="w-full"
          />
          {tab === "posts" ? (
            <PostList
              key={`a-${p.id}`}
              feed={{ type: "author", id: p.id }}
              empty={
                <div className="glass">
                  <EmptyState
                    icon={<PenLine />}
                    title={
                      own ? "Aún no has publicado" : "Aún no hay publicaciones"
                    }
                    description={
                      own
                        ? "Comparte una idea, una pregunta o un recurso desde Home."
                        : undefined
                    }
                  />
                </div>
              }
            />
          ) : tab === "collections" ? (
            <CollectionsGrid owner={p} />
          ) : (
            <PostList
              key="saved"
              feed={{ type: "saved" }}
              empty={
                <div className="glass">
                  <EmptyState
                    icon={<FolderOpen />}
                    title="No tienes nada guardado"
                    description="Guarda publicaciones con el marcador para leerlas más tarde. Solo tú ves esta lista."
                  />
                </div>
              }
            />
          )}
        </>
      )}

      <PeopleDialog
        owner={p}
        kind={people}
        onOpenChange={(v) => !v && setPeople(null)}
      />
      {own ? <EditProfileDialog open={edit} onOpenChange={setEdit} /> : null}
      {!own ? (
        <>
          <ReportDialog
            open={report}
            onOpenChange={setReport}
            target="user"
            id={p.id}
          />
          <ConfirmDialog
            open={confirmBlock}
            onOpenChange={setConfirmBlock}
            title={`¿Bloquear a @${p.username}?`}
            description="Dejaréis de seguiros, no podrá ver tu perfil ni escribirte, y no verás su contenido. No se le avisa."
            confirmLabel="Bloquear"
            danger
            onConfirm={() =>
              block.mutate(
                { id: p.id, block: true },
                {
                  onSuccess: () => {
                    toast.success(
                      "Cuenta bloqueada. Puedes desbloquearla en Privacidad y ajustes.",
                    );
                    router.push("/app/social");
                  },
                  onError: (e) => toast.error(socialErrorMessage(e)),
                },
              )
            }
          />
        </>
      ) : null}
    </div>
  );
}
