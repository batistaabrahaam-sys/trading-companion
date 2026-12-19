"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { useMyCommunities } from "@/lib/social/communities";
import { socialErrorMessage } from "@/lib/social/errors";
import { type RoomVisibility, useCreateRoom } from "@/lib/social/live";
import { SOCIAL_TOPICS } from "@/lib/social/topics";

const MANAGERS = new Set(["owner", "admin", "moderator"]);

function LiveForm({ onDone }: { onDone: (id: string) => void }) {
  const create = useCreateRoom();
  const communities = useMyCommunities();
  const managed = (communities.data ?? []).filter((c) =>
    MANAGERS.has(c.my_role),
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [topic, setTopic] = useState("");
  const [visibility, setVisibility] = useState<RoomVisibility>("public");
  const [communityId, setCommunityId] = useState("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [at, setAt] = useState("");
  const [speakers, setSpeakers] = useState("6");
  const [now] = useState(Date.now);

  const atMs = at ? new Date(at).getTime() : NaN;
  const timeError =
    when === "later"
      ? !at
        ? "Elige la fecha y la hora."
        : atMs <= now
          ? "La fecha tiene que ser futura."
          : atMs > now + 30 * 86_400_000
            ? "Como mucho, con 30 días de antelación."
            : null
      : null;
  const ok =
    title.trim().length >= 3 &&
    !timeError &&
    (visibility !== "community" || !!communityId) &&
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
            topic: topic || null,
            visibility,
            community_id: visibility === "community" ? communityId : null,
            scheduled_for: when === "later" ? new Date(at).toISOString() : null,
            max_speakers: Number(speakers),
          },
          {
            onSuccess: (r) => {
              toast.success(
                r.status === "live" ? "Sala abierta" : "Sala programada",
              );
              onDone(r.id);
            },
            onError: (err) => toast.error(socialErrorMessage(err)),
          },
        );
      }}
      data-testid="live-form"
    >
      <Field label="Título">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={80}
          placeholder="Ej.: Repaso de la sesión de Nueva York"
          required
          data-testid="live-title"
        />
      </Field>
      <Field label="Descripción (opcional)">
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="De qué vais a hablar y para quién es la sala."
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tema (opcional)">
          <Select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            data-testid="live-topic"
          >
            <option value="">Sin tema</option>
            {SOCIAL_TOPICS.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Ponentes a la vez"
          hint="Además de ti. El resto escucha y puede levantar la mano."
        >
          <Select
            value={speakers}
            onChange={(e) => setSpeakers(e.target.value)}
          >
            {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field group label="Quién puede entrar">
        <Segmented
          value={visibility}
          onChange={(v) => setVisibility(v as RoomVisibility)}
          options={[
            { value: "public", label: "Pública" },
            { value: "followers", label: "Seguidores" },
            ...(managed.length
              ? [{ value: "community", label: "Comunidad" }]
              : []),
          ]}
          size="sm"
        />
      </Field>
      {visibility === "community" ? (
        <Field
          label="Comunidad"
          hint="Se avisa a sus miembros cuando la sala empieza."
        >
          <Select
            value={communityId}
            onChange={(e) => setCommunityId(e.target.value)}
            data-testid="live-community"
          >
            <option value="">Elige una comunidad</option>
            {managed.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <Field group label="Cuándo">
        <Segmented
          value={when}
          onChange={(v) => setWhen(v as "now" | "later")}
          options={[
            { value: "now", label: "Ahora" },
            { value: "later", label: "Programar" },
          ]}
          size="sm"
        />
      </Field>
      {when === "later" ? (
        <Field label="Fecha y hora" hint={timeError ?? undefined}>
          <Input
            type="datetime-local"
            value={at}
            onChange={(e) => setAt(e.target.value)}
            data-testid="live-at"
          />
        </Field>
      ) : null}
      <p className="text-[11.5px] text-muted">
        {when === "now"
          ? "La sala se abre al crearla y se avisa a tus seguidores. Tu micrófono empieza apagado."
          : "Tus seguidores reciben el aviso cuando pulses «Empezar»."}{" "}
        No compartas datos de brokers ni promesas de rentabilidad.
      </p>
      <div className="flex justify-end">
        <Button
          type="submit"
          variant="primary"
          disabled={!ok}
          data-testid="live-submit"
        >
          {create.isPending ? <Loader2 className="animate-spin" /> : null}
          {when === "now" ? "Abrir sala" : "Programar sala"}
        </Button>
      </div>
    </form>
  );
}

export function LiveFormDialog({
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
        title="Crear sala de voz"
        description="Una conversación en directo: tú moderas quién habla."
        className="max-w-lg"
      >
        {open ? (
          <LiveForm
            onDone={(id) => {
              onOpenChange(false);
              router.push(`/app/social/live/${id}`);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
