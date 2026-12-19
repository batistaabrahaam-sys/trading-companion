"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { useSocial } from "@/lib/social/account";
import {
  type ChallengeKind,
  DAY_OPTIONS,
  KIND_LABEL,
  neededDays,
  useChallengeActions,
} from "@/lib/social/challenges";
import { socialErrorMessage } from "@/lib/social/errors";

// mirrors the database rule: challenges are about constancy, never money or results
const MONEY =
  /\b(ganar|ganancias?|profits?|pnl|rentabilidad|payouts?|fondead[ao]s?|funded|retiros?)\b|[$€]\s?\d|\d\s?[$€]|\d\s?(usd|eur|d[oó]lares|euros)\b/i;

function ChallengeForm({ onDone }: { onDone: (id: string) => void }) {
  const { userId, me } = useSocial();
  const { create } = useChallengeActions(userId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<ChallengeKind>("study");
  const [days, setDays] = useState("14");
  const [prompt, setPrompt] = useState("");
  const money = MONEY.test(`${title} ${description} ${prompt}`);
  const ok =
    title.trim().length >= 5 &&
    prompt.trim().length >= 10 &&
    !money &&
    !create.isPending;

  return (
    <form
      className="space-y-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        create.mutate(
          {
            title,
            description,
            kind,
            days: Number(days),
            daily_prompt: prompt,
          },
          {
            onSuccess: (id) => {
              toast.success("Reto creado");
              onDone(id);
            },
            onError: (err) => toast.error(socialErrorMessage(err)),
          },
        );
      }}
      data-testid="challenge-form"
    >
      {me.new_account ? (
        <p className="rounded-xl bg-orange/10 px-3 py-2 text-[12px] text-orange">
          Podrás crear retos cuando tu cuenta tenga más de 24 horas. Mientras
          tanto, únete a los oficiales.
        </p>
      ) : null}
      <Field label="Título">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={80}
          placeholder="Ej.: Repasar un concepto cada mañana"
          required
          data-testid="challenge-title"
        />
      </Field>
      <Field group label="Tipo">
        <Segmented
          value={kind}
          onChange={setKind}
          size="sm"
          className="w-full"
          options={(Object.keys(KIND_LABEL) as ChallengeKind[]).map((k) => ({
            value: k,
            label: KIND_LABEL[k],
          }))}
        />
      </Field>
      <Field
        label="Duración"
        hint={`Se completa con check-in en ${neededDays(Number(days))} de ${days} días.`}
      >
        <Select
          value={days}
          onChange={(e) => setDays(e.target.value)}
          data-testid="challenge-days"
        >
          {DAY_OPTIONS.map((d) => (
            <option key={d} value={d}>
              {d} días
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Tarea de cada día"
        hint="Qué tiene que hacer cada participante para su check-in."
      >
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={300}
          rows={2}
          placeholder="Ej.: Estudia un concepto del mapa y explícalo en dos frases."
          data-testid="challenge-prompt"
        />
      </Field>
      <Field label="Descripción (opcional)">
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
          rows={3}
          data-testid="challenge-description"
        />
      </Field>
      {money ? (
        <p
          className="rounded-xl bg-danger/10 px-3 py-2 text-[12px] text-danger"
          role="alert"
        >
          Los retos premian la constancia y el aprendizaje. No pueden tratar de
          dinero, ganancias ni resultados de cuentas.
        </p>
      ) : (
        <p className="text-[11.5px] text-muted">
          Los puntos salen solo de participar: 10 por check-in, 5 más si
          escribes una nota de aprendizaje y 50 al completarlo.
        </p>
      )}
      <div className="flex justify-end">
        <Button
          type="submit"
          variant="primary"
          disabled={!ok}
          data-testid="challenge-submit"
        >
          {create.isPending ? <Loader2 className="animate-spin" /> : null} Crear
          reto
        </Button>
      </div>
    </form>
  );
}

export function ChallengeFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Nuevo reto"
        description="Un hábito de estudio o disciplina para hacer en grupo."
        className="max-w-lg"
      >
        {open ? (
          <ChallengeForm
            onDone={(id) => {
              onOpenChange(false);
              router.push(`/app/social/challenges/${id}`);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
