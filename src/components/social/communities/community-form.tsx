"use client";

import { PhotoCropper } from "../photo-cropper";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { useSocial } from "@/lib/social/account";
import {
  type Community,
  type CommunityInput,
  comKeys,
  communitySlug,
  createCommunity,
  useCommunityActions,
} from "@/lib/social/communities";
import { socialErrorMessage } from "@/lib/social/errors";
import { ACCEPT, MediaError } from "@/lib/social/media";
import { SOCIAL_TOPICS } from "@/lib/social/topics";
import { CommunityCover } from "./community-bits";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const errText = (e: unknown) =>
  e instanceof MediaError ? e.message : socialErrorMessage(e);

/** Creates a community, or edits one when `community` is given (admins only). */
export function CommunityFormDialog({
  open,
  onOpenChange,
  community,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  community?: Community;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={community ? "Editar comunidad" : "Crear comunidad"}
        description={
          community
            ? "Los cambios se ven al momento para todos los miembros."
            : "Un espacio para aprender y compartir con personas con tus mismos intereses."
        }
        className="max-w-lg"
      >
        {open ? (
          <Form community={community} onDone={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Form({
  community,
  onDone,
}: {
  community?: Community;
  onDone: () => void;
}) {
  const { userId } = useSocial();
  const router = useRouter();
  const qc = useQueryClient();
  const edit = !!community;
  const actions = useCommunityActions(community ?? { id: "", slug: "" });
  const [name, setName] = useState(community?.name ?? "");
  const [slug, setSlug] = useState(community?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(edit);
  const [description, setDescription] = useState(community?.description ?? "");
  const [category, setCategory] = useState<string>(
    community?.category ?? SOCIAL_TOPICS[0].slug,
  );
  const [visibility, setVisibility] = useState<Community["visibility"]>(
    community?.visibility ?? "public",
  );
  const [rules, setRules] = useState<string[]>(
    community?.rules.length ? community.rules : [""],
  );
  // undefined: keep, null: remove, File: replace
  const [cover, setCover] = useState<File | null | undefined>(undefined);
  const [preview, setPreview] = useState<string | null>(null);
  /** cover being moved and resized */
  const [crop, setCrop] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const effSlug = slugTouched ? slug : communitySlug(name);
  const cleanRules = rules.map((r) => r.trim()).filter(Boolean);
  const nameOk = name.trim().length >= 3 && name.trim().length <= 60;
  const slugOk = edit || SLUG_RE.test(effSlug);
  const valid =
    nameOk &&
    slugOk &&
    description.length <= 500 &&
    cleanRules.every((r) => r.length <= 200);

  function pickCover(f: File) {
    setCrop(null);
    if (preview) URL.revokeObjectURL(preview);
    setCover(f);
    setPreview(URL.createObjectURL(f));
  }

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    const input: CommunityInput = {
      name: name.trim(),
      slug: effSlug,
      description: description.trim(),
      category,
      visibility,
      rules: cleanRules,
    };
    try {
      if (community) {
        await actions.update.mutateAsync({
          patch: {
            name: input.name,
            description: input.description,
            category,
            visibility,
            rules: cleanRules,
          },
          cover,
          current: community,
          userId,
        });
        toast.success("Comunidad actualizada");
        onDone();
      } else {
        const { slug: created, coverError } = await createCommunity(
          input,
          userId,
          cover ?? null,
        );
        await qc.invalidateQueries({ queryKey: comKeys.all });
        if (coverError)
          toast.warning(
            `Comunidad creada, pero la portada no se pudo subir: ${errText(coverError)}`,
          );
        else toast.success("Comunidad creada");
        onDone();
        router.push(`/app/social/communities/${created}`);
      }
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  const coverShown = cover === null ? null : preview;
  return (
    <form
      className="space-y-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      data-testid="community-form"
    >
      <PhotoCropper
        file={crop}
        shape="cover"
        onDone={pickCover}
        onCancel={() => setCrop(null)}
      />
      <div className="relative">
        {coverShown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverShown}
            alt=""
            className="h-28 w-full rounded-2xl object-cover"
          />
        ) : community && cover !== null ? (
          <CommunityCover community={community} className="h-28 rounded-2xl" />
        ) : (
          <div className="grid h-28 place-items-center rounded-2xl border border-dashed border-white/12 text-[12px] text-muted">
            Portada opcional (JPG, PNG, WebP o GIF)
          </div>
        )}
        <div className="absolute right-2 bottom-2 flex gap-1.5">
          <label className="glass inline-flex h-8 cursor-pointer items-center gap-1.5 !rounded-lg px-2.5 text-[12px] hover:bg-white/[0.08]">
            <ImagePlus className="size-3.5" />
            {coverShown || community?.cover_path ? "Cambiar" : "Añadir portada"}
            <input
              type="file"
              accept={ACCEPT.image}
              className="sr-only"
              onChange={(e) => {
                setCrop(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
              data-testid="community-cover-input"
            />
          </label>
          {coverShown || (community?.cover_path && cover !== null) ? (
            <Button
              type="button"
              size="icon-sm"
              variant="glass"
              aria-label="Quitar portada"
              onClick={() => {
                if (preview) URL.revokeObjectURL(preview);
                setPreview(null);
                setCover(community?.cover_path ? null : undefined);
              }}
            >
              <X />
            </Button>
          ) : null}
        </div>
      </div>

      <Field label="Nombre">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="Ej.: Price Action en NQ"
          required
          data-testid="community-name"
        />
      </Field>
      {!edit ? (
        <Field
          label="Dirección"
          hint="Solo minúsculas, números y guiones. No se puede cambiar después."
        >
          <div className="flex items-center gap-1.5">
            <span className="shrink-0 text-[12px] text-muted">
              /communities/
            </span>
            <Input
              value={effSlug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(
                  e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                );
              }}
              maxLength={40}
              aria-invalid={!!effSlug && !slugOk}
              data-testid="community-slug"
            />
          </div>
        </Field>
      ) : null}
      <Field label="Descripción">
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="De qué trata y a quién va dirigida"
          data-testid="community-description"
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Categoría">
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            data-testid="community-category"
          >
            {SOCIAL_TOPICS.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field group label="Acceso">
          <Segmented
            value={visibility}
            onChange={setVisibility}
            className="w-full"
            options={[
              { value: "public", label: "Pública" },
              { value: "private", label: "Privada" },
            ]}
          />
        </Field>
      </div>
      <p className="-mt-1 text-[11.5px] text-muted">
        {visibility === "public"
          ? "Cualquiera puede ver el contenido y unirse."
          : "Solo los miembros ven el contenido. Para entrar hay que pedir acceso y un moderador lo aprueba."}
      </p>

      <Field
        label="Normas"
        hint="Hasta 12. Se muestran a quien entra en la comunidad."
      >
        <div className="space-y-1.5">
          {rules.map((r, i) => (
            <div key={i} className="flex gap-1.5">
              <Input
                value={r}
                maxLength={200}
                onChange={(e) =>
                  setRules((cur) =>
                    cur.map((x, j) => (j === i ? e.target.value : x)),
                  )
                }
                placeholder={
                  i === 0
                    ? "Ej.: Nada de señales de pago ni promesas de ganancias"
                    : `Norma ${i + 1}`
                }
                aria-label={`Norma ${i + 1}`}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Quitar norma ${i + 1}`}
                onClick={() =>
                  setRules((cur) =>
                    cur.length > 1 ? cur.filter((_, j) => j !== i) : [""],
                  )
                }
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          {rules.length < 12 ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setRules((cur) => [...cur, ""])}
            >
              <Plus /> Añadir norma
            </Button>
          ) : null}
        </div>
      </Field>

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={!valid || busy}
          data-testid="community-submit"
        >
          {busy ? <Loader2 className="animate-spin" /> : null}
          {edit ? "Guardar" : "Crear comunidad"}
        </Button>
      </div>
    </form>
  );
}
