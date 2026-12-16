"use client";

import Link from "next/link";
import { useState } from "react";
import { ShieldCheck, Star, Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useToday, ruleOfDay } from "@/lib/store/hooks";
import { WidgetFrame } from "../widget-frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function RuleWidget() {
  const rules = useCollection("rules");
  const today = useToday();
  const update = useAppStore((s) => s.update);
  const create = useAppStore((s) => s.create);
  const [text, setText] = useState("");
  const rule = today ? ruleOfDay(rules, today) : null;

  return (
    <WidgetFrame title="Regla del día" icon={<ShieldCheck />} href="/app/rules">
      {rule ? (
        <div className="flex flex-1 flex-col justify-between gap-4">
          <blockquote className="relative pl-4 font-display text-lg leading-snug font-medium text-balance">
            <span className="absolute top-0 bottom-0 left-0 w-0.5 rounded-full bg-gradient-to-b from-accent to-accent-2" />
            {rule.text}
          </blockquote>
          <div className="flex items-center justify-between">
            <Badge tone="accent">{rule.category}</Badge>
            <button
              onClick={() => update("rules", rule.id, { favorite: !rule.favorite })}
              aria-pressed={rule.favorite}
              aria-label="Favorita"
              className="grid size-8 place-items-center rounded-lg hover:bg-white/5"
            >
              <Star className={rule.favorite ? "size-4 fill-orange text-orange" : "size-4 text-muted"} />
            </button>
          </div>
          <p className="text-[11px] text-muted">Rota cada día entre tus favoritas ({rules.filter((r) => r.favorite).length || rules.length}).</p>
        </div>
      ) : (
        <form
          className="flex flex-1 flex-col justify-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            create("rules", { text: text.trim(), category: "General", favorite: true });
            setText("");
          }}
        >
          <p className="text-sm text-muted">Escribe la regla que más necesitas recordar.</p>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nunca muevo el stop en contra." aria-label="Nueva regla" className="glass-inset h-10 rounded-xl px-3 text-sm outline-none focus:border-accent/50" />
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="primary" disabled={!text.trim()}>
              <Plus /> Guardar regla
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/app/rules">Biblioteca</Link>
            </Button>
          </div>
        </form>
      )}
    </WidgetFrame>
  );
}
