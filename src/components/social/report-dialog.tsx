"use client";

import { useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { sendReport } from "@/lib/social/people";
import { socialErrorMessage } from "@/lib/social/errors";
import type { ReportReason, ReportTarget } from "@/lib/social/types";
import { cn } from "@/lib/utils";

const REASONS: { value: ReportReason; label: string; hint: string }[] = [
  {
    value: "scam",
    label: "Estafa o fraude",
    hint: "Pide dinero, cripto o datos de acceso",
  },
  {
    value: "misleading_profit",
    label: "Promesas de rentabilidad",
    hint: "Ganancias garantizadas, señales milagro",
  },
  {
    value: "impersonation",
    label: "Suplantación",
    hint: "Se hace pasar por otra persona, marca o soporte",
  },
  {
    value: "harassment",
    label: "Acoso o insultos",
    hint: "Ataques, amenazas, discriminación",
  },
  {
    value: "minor_safety",
    label: "Seguridad de menores",
    hint: "Contacto inapropiado o contenido no apto",
  },
  {
    value: "spam",
    label: "Spam",
    hint: "Publicidad repetida o enlaces sospechosos",
  },
  {
    value: "inappropriate",
    label: "Contenido inapropiado",
    hint: "Sexual, violento o desagradable",
  },
  {
    value: "violence",
    label: "Violencia o autolesiones",
    hint: "Amenazas o riesgo para alguien",
  },
  { value: "other", label: "Otro motivo", hint: "Explícalo abajo" },
];

const NOUN: Record<ReportTarget, string> = {
  user: "esta cuenta",
  post: "esta publicación",
  comment: "este comentario",
  message: "este mensaje",
  channel_message: "este mensaje",
  community: "esta comunidad",
  story: "este momento",
  knowledge: "este recurso",
  answer: "esta respuesta",
  live_room: "esta sala",
  challenge: "este reto",
};

/** Report anything: the moderation team reviews it, and 3 reports hide it meanwhile. */
export function ReportDialog({
  open,
  onOpenChange,
  target,
  id,
  communityId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  target: ReportTarget;
  id: string;
  communityId?: string | null;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!reason) return;
    setBusy(true);
    try {
      await sendReport({
        target_type: target,
        target_id: id,
        reason,
        details: details.trim(),
        community_id: communityId ?? null,
      });
      toast.success("Gracias. El equipo de moderación lo revisará.");
      onOpenChange(false);
      setReason(null);
      setDetails("");
    } catch (e) {
      const msg =
        (e as { code?: string }).code === "23505"
          ? "Ya habías denunciado esto. Lo estamos revisando."
          : socialErrorMessage(e);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={`Denunciar ${NOUN[target]}`}
        description="Tu denuncia es anónima para la persona denunciada."
        className="max-w-md"
      >
        <div className="space-y-3" data-testid="report-dialog">
          <div role="radiogroup" aria-label="Motivo" className="grid gap-1.5">
            {REASONS.map((r) => (
              <button
                key={r.value}
                type="button"
                role="radio"
                aria-checked={reason === r.value}
                onClick={() => setReason(r.value)}
                className={cn(
                  "rounded-xl border px-3 py-2 text-left transition",
                  reason === r.value
                    ? "border-accent/50 bg-accent/10"
                    : "border-white/8 bg-white/[0.02] hover:bg-white/[0.05]",
                )}
              >
                <span className="block text-[13px] font-medium">{r.label}</span>
                <span className="block text-[11.5px] text-muted">{r.hint}</span>
              </button>
            ))}
          </div>
          <Textarea
            placeholder="Detalles (opcional)"
            maxLength={1000}
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
          <p className="text-[11.5px] text-muted">
            Si alguien corre peligro, contacta con los servicios de emergencia
            (112).
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={!reason || busy}
              onClick={submit}
              data-testid="report-submit"
            >
              {busy ? <Loader2 className="animate-spin" /> : <Flag />} Enviar
              denuncia
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
