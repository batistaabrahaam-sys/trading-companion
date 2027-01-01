"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { decideMedal, loadMedalReviews, periodLabel, warnings, type MedalReview, type MedalRow } from "@/lib/medals";
import { useMyId } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { GlassPanel } from "@/components/ui/panel";
import { MedalArt } from "./medal";

/** In the administration panel: who leads the two months, and the yes or no before a medal is given. */
export function MedalReviewPanel({ nameOf, onChange }: { nameOf: (id: string) => string; onChange: () => void }) {
  const me = useMyId();
  const [list, setList] = useState<MedalReview[] | null>(null);
  const [ask, setAsk] = useState<{ review: MedalReview; row: MedalRow; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => loadMedalReviews().then(setList, () => setList([])), []);
  useEffect(() => void load(), [load]);

  const decide = async () => {
    if (!ask) return;
    setBusy(true);
    try {
      await decideMedal(ask.review.period, ask.row.user_id, ask.ok);
      toast.success(ask.ok ? `Medalla entregada a ${nameOf(ask.row.user_id)}` : `${nameOf(ask.row.user_id)} queda fuera de esta medalla`);
      setAsk(null);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      void load();
    }
  };

  if (!list?.length) return null;
  return (
    <>
      {list.map((r) => (
        <GlassPanel key={r.period} className="mb-4" data-testid="medal-review">
          <div className="mb-3 flex items-center gap-3">
            <MedalArt size={52} />
            <div className="min-w-0">
              <h2 className="font-display font-semibold">{r.status === "review" ? "Medalla por entregar" : "Medalla en curso"}</h2>
              <p className="text-xs text-muted">
                <span className="inline-block first-letter:uppercase">{periodLabel(r.period)}</span>. Hacen falta {r.need} días distintos con registros.
              </p>
            </div>
          </div>
          {!r.people.length ? (
            <p className="text-sm text-muted">Todavía no participa nadie.</p>
          ) : (
            <ol className="divide-y divide-white/6">
              {r.people.map((p, i) => {
                const notes = warnings(p);
                return (
                  <li key={p.user_id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3">
                    <span className="w-5 pt-0.5 font-display text-sm font-semibold text-muted tabular-nums">{i + 1}</span>
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-sm font-semibold">{nameOf(p.user_id)}</p>
                      <p className="text-xs text-muted tabular-nums">
                        Promedio {Math.round(p.score)}%, {p.days} {p.days === 1 ? "día" : "días"}, {p.actions} registros
                      </p>
                      {notes.map((n) => (
                        <p key={n} className="mt-1 flex items-start gap-1.5 text-xs text-orange">
                          <TriangleAlert className="mt-px size-3.5 shrink-0" /> {n}
                        </p>
                      ))}
                    </div>
                    {r.status === "review" && i === 0 && (
                      <div className="flex gap-2">
                        {p.user_id === me ? (
                          <p className="max-w-44 text-xs text-muted">Eres tú: lo decide otra persona del equipo.</p>
                        ) : (
                          <>
                            <Button size="sm" onClick={() => setAsk({ review: r, row: p, ok: false })}>
                              <X /> Descartar
                            </Button>
                            <Button size="sm" variant="primary" onClick={() => setAsk({ review: r, row: p, ok: true })}>
                              <Check /> Entregar
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </GlassPanel>
      ))}
      <Dialog open={!!ask} onOpenChange={(o) => !o && !busy && setAsk(null)}>
        {ask && (
          <DialogContent title={ask.ok ? "Entregar la medalla" : "Descartar a esta persona"}>
            <p className="text-sm">
              {ask.ok ? (
                <>
                  <strong>{nameOf(ask.row.user_id)}</strong> recibirá la medalla de {periodLabel(ask.review.period)} y una semana de Iglu Member. No se puede deshacer desde aquí.
                </>
              ) : (
                <>
                  <strong>{nameOf(ask.row.user_id)}</strong> no podrá ganar la medalla de {periodLabel(ask.review.period)} y subirá la siguiente persona. No se puede deshacer desde aquí.
                </>
              )}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => setAsk(null)}>
                Cancelar
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void decide()}>
                {ask.ok ? "Entregar" : "Descartar"}
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
