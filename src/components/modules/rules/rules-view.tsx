"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pencil, Plus, Search, ShieldCheck, Star, Trash2, Quote } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated, useToday, ruleOfDay } from "@/lib/store/hooks";
import { RULE_CATEGORIES } from "@/lib/presets";
import { matches } from "@/lib/text";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState, GlassPanel, PageSkeleton } from "@/components/ui/panel";
import { Field, Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Rule } from "@/types/domain";

function RuleForm({ initial, categories, onSubmit, label }: { initial: Pick<Rule, "text" | "category" | "favorite">; categories: string[]; onSubmit: (d: Pick<Rule, "text" | "category" | "favorite">) => void; label: string }) {
  const [d, setD] = useState(initial);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (d.text.trim()) onSubmit({ ...d, text: d.text.trim(), category: d.category.trim() || "General" });
      }}
    >
      <Field label="Regla">
        <Textarea value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} placeholder="Si pierdo 2 operaciones seguidas, paro por hoy." autoFocus required />
      </Field>
      <Field label="Categoría" hint="Escribe una nueva para crearla">
        <Input list="rule-cats" value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })} />
        <datalist id="rule-cats">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={d.favorite} onChange={(e) => setD({ ...d, favorite: e.target.checked })} className="size-4 accent-[rgb(var(--accent))]" />
        Favorita (entra en la rotación de «Regla del día»)
      </label>
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={!d.text.trim()}>
          {label}
        </Button>
      </div>
    </form>
  );
}

export function RulesView() {
  const hydrated = useHydrated();
  const rules = useCollection("rules");
  const { create, update, remove, restore } = useAppStore.getState();
  const today = useToday();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [favOnly, setFavOnly] = useState(false);
  const [editing, setEditing] = useState<Rule | null>(null);
  const [creating, setCreating] = useState(false);

  const categories = useMemo(() => Array.from(new Set([...RULE_CATEGORIES, ...rules.map((r) => r.category)])), [rules]);
  const usedCats = useMemo(() => Array.from(new Set(rules.map((r) => r.category))).sort(), [rules]);

  if (!hydrated) return <PageSkeleton />;

  const rod = today ? ruleOfDay(rules, today) : null;
  const list = rules
    .filter((r) => matches(`${r.text} ${r.category}`, q) && (cat === "all" || r.category === cat) && (!favOnly || r.favorite))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.createdAt.localeCompare(b.createdAt));

  const save = (d: Pick<Rule, "text" | "category" | "favorite">) => {
    if (editing) update("rules", editing.id, d);
    else create("rules", d);
    toast.success(editing ? "Regla actualizada" : "Regla guardada");
    setEditing(null);
    setCreating(false);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Rule Keeper"
        title="Tu biblioteca de reglas"
        description="Las reglas que te protegen de ti mismo. Marca favoritas para la rotación diaria."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus /> Nueva regla
          </Button>
        }
      />

      {rod && (
        <GlassPanel className="relative mb-6 overflow-hidden">
          <div className="pointer-events-none absolute -top-20 -right-10 size-64 rounded-full bg-accent/15 blur-3xl" />
          <Quote className="absolute top-4 right-5 size-10 text-accent/20" />
          <p className="text-[11px] font-semibold tracking-[0.16em] text-accent uppercase">Regla del día</p>
          <p className="mt-2 max-w-3xl font-display text-xl leading-snug font-medium text-balance sm:text-2xl">{rod.text}</p>
          <div className="mt-3">
            <Badge tone="accent">{rod.category}</Badge>
          </div>
        </GlassPanel>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar reglas…" className="pl-9" aria-label="Buscar reglas" />
        </div>
        <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <button onClick={() => setFavOnly((v) => !v)} aria-pressed={favOnly} className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs", favOnly ? "border-orange/40 bg-orange/10 text-orange" : "border-white/10 text-muted hover:text-fg")}>
            <Star className={cn("size-3.5", favOnly && "fill-orange")} /> Favoritas
          </button>
          {["all", ...usedCats].map((c) => (
            <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={cn("h-8 shrink-0 rounded-full border px-3 text-xs", cat === c ? "border-accent/40 bg-accent/10 text-accent" : "border-white/10 text-muted hover:text-fg")}>
              {c === "all" ? "Todas" : c}
            </button>
          ))}
        </div>
      </div>

      {!rules.length ? (
        <GlassPanel>
          <EmptyState
            icon={<ShieldCheck />}
            title="Tu biblioteca está vacía"
            description="Escribe las reglas de tu plan: riesgo por operación, criterios de entrada, cuándo parar."
            action={
              <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
                <Plus /> Primera regla
              </Button>
            }
          />
        </GlassPanel>
      ) : !list.length ? (
        <GlassPanel>
          <EmptyState compact icon={<Search />} title="Ninguna regla coincide" />
        </GlassPanel>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {list.map((r) => (
              <motion.article layout key={r.id} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} className="glass group flex flex-col gap-3 p-4">
                <p className="flex-1 text-[15px] leading-relaxed">{r.text}</p>
                <div className="flex items-center justify-between">
                  <Badge>{r.category}</Badge>
                  <div className="flex items-center">
                    <Button size="icon-sm" variant="ghost" aria-label={r.favorite ? "Quitar de favoritas" : "Marcar favorita"} aria-pressed={r.favorite} onClick={() => update("rules", r.id, { favorite: !r.favorite })}>
                      <Star className={r.favorite ? "fill-orange text-orange" : ""} />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Editar" onClick={() => setEditing(r)}>
                      <Pencil />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Eliminar"
                      onClick={() => {
                        remove("rules", r.id);
                        toast("Regla eliminada", { action: { label: "Deshacer", onClick: () => restore("rules", r.id) } });
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </div>
      )}

      <Dialog open={creating || !!editing} onOpenChange={(o) => !o && (setCreating(false), setEditing(null))}>
        {(creating || editing) && (
          <DialogContent title={editing ? "Editar regla" : "Nueva regla"}>
            <RuleForm key={editing?.id ?? "new"} initial={editing ?? { text: "", category: "General", favorite: false }} categories={categories} onSubmit={save} label={editing ? "Guardar" : "Añadir regla"} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
