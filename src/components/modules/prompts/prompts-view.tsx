"use client";

import { useEffect, useState } from "react";
import { Copy, ExternalLink, MessagesSquare, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, GlassPanel, PageSkeleton } from "@/components/ui/panel";
import { cn } from "@/lib/utils";

interface Prompt {
  id: string;
  title: string;
  body: string;
  author: string;
  createdAt: string | null;
  tags: string[];
  images: number;
  url: string;
}
type Data = { configured?: boolean; prompts?: Prompt[]; error?: string };

const TONE: Record<string, Tone> = { Urgente: "danger", "Para después": "neutral", "En proceso": "blue", Publicado: "emerald" };
const FILTERS = ["Pendientes", "Urgente", "Para después", "En proceso", "Publicado"];
const order = (p: Prompt) => (p.tags.includes("Urgente") ? 0 : p.tags.includes("En proceso") ? 1 : p.tags.includes("Para después") ? 3 : 2);

/** The team's Discord forum inside the app. It is read live; prompts are written and tagged in Discord. */
export function PromptsView() {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState(FILTERS[0]);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let gone = false;
    fetch("/api/discord/prompts")
      .then((r) => r.json() as Promise<Data>)
      .catch((): Data => ({ error: "No hay conexión. Inténtalo de nuevo." }))
      .then((d) => !gone && setData(d));
    return () => {
      gone = true;
    };
  }, [turn]);

  const reload = () => {
    setData(null);
    setTurn((n) => n + 1);
  };
  if (!data) return <PageSkeleton />;
  const all = data.prompts ?? [];
  const list = all.filter((p) => (filter === "Pendientes" ? !p.tags.includes("Publicado") : p.tags.includes(filter))).sort((a, b) => order(a) - order(b));

  return (
    <div>
      <PageHeader
        eyebrow="Equipo"
        title="Prompts del equipo"
        description="Llegan solos del foro prompts de Discord. La prioridad se cambia allí, con las etiquetas."
        actions={
          <Button variant="glass" onClick={reload}>
            <RefreshCw /> Actualizar
          </Button>
        }
      />
      {data.error ? (
        <ErrorState message={data.error} onRetry={reload} />
      ) : !data.configured ? (
        <GlassPanel>
          <EmptyState icon={<MessagesSquare />} title="Falta conectar Discord" description="Guarda DISCORD_TOKEN, DISCORD_PUBLIC_KEY y DISCORD_GUILD_ID en Cloudflare. Los pasos están en docs/DISCORD.md." />
        </GlassPanel>
      ) : (
        <>
          <div className="scrollbar-none -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1" role="group" aria-label="Filtrar">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={f === filter}
                onClick={() => setFilter(f)}
                className={cn("h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-medium", f === filter ? "border-accent/40 bg-accent/12 text-accent" : "border-white/8 bg-white/[0.03] text-muted hover:text-fg")}
              >
                {f}
              </button>
            ))}
          </div>
          {!list.length ? (
            <GlassPanel>
              <EmptyState icon={<MessagesSquare />} title="Nada por aquí" description="Publica en el foro prompts de Discord y aparecerá en esta lista." />
            </GlassPanel>
          ) : (
            <ul className="grid gap-4 xl:grid-cols-2">
              {list.map((p) => (
                <li key={p.id}>
                  <GlassPanel className="flex h-full flex-col">
                    <div className="flex flex-wrap gap-1.5">
                      {p.tags.map((t) => (
                        <Badge key={t} tone={TONE[t] ?? "violet"}>
                          {t}
                        </Badge>
                      ))}
                    </div>
                    <h2 className="mt-2.5 font-display text-base font-semibold [overflow-wrap:anywhere]">{p.title}</h2>
                    <p className="mt-1.5 max-h-60 flex-1 overflow-y-auto text-sm whitespace-pre-wrap text-fg/80 [overflow-wrap:anywhere]">
                      {p.body || "Discord no entrega el texto. Activa «Message Content Intent» en la página Bot de tu aplicación de Discord."}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <p className="min-w-0 flex-1 text-xs text-muted">
                        {[p.author, p.createdAt && new Date(p.createdAt).toLocaleDateString("es", { day: "numeric", month: "short" }), p.images ? `${p.images} ${p.images === 1 ? "imagen" : "imágenes"}` : ""].filter(Boolean).join(", ")}
                      </p>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!p.body}
                        onClick={() =>
                          navigator.clipboard.writeText(p.body).then(
                            () => toast.success("Prompt copiado"),
                            () => toast.error("No se pudo copiar"),
                          )
                        }
                      >
                        <Copy /> Copiar
                      </Button>
                      <Button asChild size="sm" variant="ghost">
                        <a href={p.url} target="_blank" rel="noreferrer">
                          <ExternalLink /> Discord
                        </a>
                      </Button>
                    </div>
                  </GlassPanel>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
