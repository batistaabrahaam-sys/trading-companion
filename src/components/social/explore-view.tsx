"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Hash, Search, SearchX, Sparkles, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/panel";
import { socialErrorMessage } from "@/lib/social/errors";
import { useSearchPeople } from "@/lib/social/people";
import { SOCIAL_TOPICS, isTopic, topicLabel } from "@/lib/social/topics";
import { Avatar, NameLine } from "./avatar";
import { FollowButton } from "./follow-button";
import { PostList } from "./feed/post-list";
import { TrendsCard } from "./trends";
import { WhoToFollow } from "./aside";

function PeopleResults({ q }: { q: string }) {
  const r = useSearchPeople(q);
  if (r.isPending) return <Skeleton className="h-24" />;
  if (r.isError)
    return <p className="text-sm text-danger">{socialErrorMessage(r.error)}</p>;
  if (!r.data.length)
    return (
      <div className="glass">
        <EmptyState
          icon={<SearchX />}
          title="Nadie coincide con tu búsqueda"
          description="Prueba con el nombre de usuario o parte del nombre."
        />
      </div>
    );
  return (
    <ul
      className="glass space-y-1 !rounded-2xl p-2"
      data-testid="people-results"
    >
      {r.data.map((p) => (
        <li
          key={p.id}
          className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.03]"
        >
          <Avatar profile={p} size={42} link />
          <div className="min-w-0 flex-1">
            <NameLine profile={p} />
            {p.bio ? (
              <p className="mt-0.5 line-clamp-1 text-[12px] text-muted">
                {p.bio}
              </p>
            ) : null}
          </div>
          <FollowButton id={p.id} />
        </li>
      ))}
    </ul>
  );
}

/** Search people and posts, browse topics and trends. Reads ?q= and ?topic= from the URL. */
export function ExploreView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const urlQ = params.get("q") ?? "";
  const topic = params.get("topic");
  const [text, setText] = useState(urlQ);
  const [tab, setTab] = useState<"people" | "posts">("people");

  // Debounced: the URL (and so the results) follows what you type.
  useEffect(() => {
    const term = text.trim();
    if (term === urlQ) return;
    const t = setTimeout(() => {
      const sp = new URLSearchParams();
      if (term) sp.set("q", term);
      router.replace(sp.size ? `${pathname}?${sp}` : pathname, {
        scroll: false,
      });
    }, 350);
    return () => clearTimeout(t);
  }, [text, urlQ, pathname, router]);

  const q = urlQ.trim();
  return (
    <div className="space-y-4" data-testid="explore-view">
      <form
        role="search"
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
        <Input
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 80))}
          placeholder="Buscar personas o publicaciones"
          aria-label="Buscar en Social Hub"
          className="h-11 pr-10 pl-10"
          data-testid="explore-search"
        />
        {text ? (
          <button
            type="button"
            aria-label="Borrar búsqueda"
            onClick={() => setText("")}
            className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-fg"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </form>

      {q.length >= 2 ? (
        <>
          <Segmented
            value={tab}
            onChange={setTab}
            className="w-full"
            options={[
              { value: "people", label: "Personas" },
              { value: "posts", label: "Publicaciones" },
            ]}
          />
          {tab === "people" ? (
            <PeopleResults q={q} />
          ) : (
            <PostList
              key={`s-${q}`}
              feed={{ type: "search", q }}
              empty={
                <div className="glass">
                  <EmptyState
                    icon={<SearchX />}
                    title="Sin resultados"
                    description="Prueba con otras palabras, por ejemplo «liquidez» o «gestión del riesgo»."
                  />
                </div>
              }
            />
          )}
        </>
      ) : q.length === 1 ? (
        <p className="text-center text-xs text-muted">
          Escribe al menos 2 caracteres.
        </p>
      ) : topic ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Hash className="size-5 text-accent" /> {topicLabel(topic)}
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link href="/app/social/explore">Todos los temas</Link>
            </Button>
          </div>
          {isTopic(topic) ? (
            <PostList
              key={`t-${topic}`}
              feed={{ type: "topic", slug: topic }}
              empty={
                <div className="glass">
                  <EmptyState
                    icon={<Hash />}
                    title="Todavía no hay publicaciones con este tema"
                    description="Sé la primera persona en publicar sobre ello desde Home."
                  />
                </div>
              }
            />
          ) : (
            <div className="glass">
              <EmptyState icon={<SearchX />} title="Ese tema no existe" />
            </div>
          )}
        </>
      ) : (
        <>
          <section aria-label="Temas" className="glass !rounded-2xl p-4">
            <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold">
              <Sparkles className="size-4 text-accent" /> Temas
            </h2>
            <div className="flex flex-wrap gap-2">
              {SOCIAL_TOPICS.map((t) => (
                <Link
                  key={t.slug}
                  href={`/app/social/explore?topic=${t.slug}`}
                  className="rounded-full border border-white/10 px-3 py-1.5 text-[12px] text-fg/85 transition hover:border-accent/50 hover:bg-accent/5"
                  data-testid="topic-chip"
                >
                  {t.label}
                </Link>
              ))}
            </div>
          </section>
          <div className="grid gap-4 xl:hidden">
            <TrendsCard />
            <WhoToFollow limit={6} />
          </div>
          <h2 className="pt-2 text-[14px] font-semibold">
            Destacado en la comunidad
          </h2>
          <PostList
            key="discover-explore"
            feed={{ type: "discover" }}
            empty={
              <div className="glass">
                <EmptyState
                  icon={<Sparkles />}
                  title="Aún no hay publicaciones destacadas"
                />
              </div>
            }
          />
        </>
      )}
    </div>
  );
}
