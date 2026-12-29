"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Crop, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { profileHref } from "@/lib/social/format";
import { ACCEPT, MediaError, useSignedUrl } from "@/lib/social/media";
import { useUpdateProfile, usernameAvailable } from "@/lib/social/profile";
import { TopicPicker } from "../feed/topic-picker";
import { Avatar } from "../avatar";
import { PhotoCropper, type PhotoShape } from "../photo-cropper";

const USERNAME = /^[a-z0-9_]{3,20}$/;

function useObjectUrl(file: File | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const u = URL.createObjectURL(file);
    // setState in an effect is fine here: it syncs with an external resource (the object URL).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return file ? url : null;
}

/** Edit name, username, bio, interests, avatar and banner. */
export function EditProfileDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { userId, profile } = useSocial();
  const save = useUpdateProfile();
  const router = useRouter();
  const [name, setName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [interests, setInterests] = useState(profile.interests);
  const [avatar, setAvatar] = useState<File | null | undefined>(undefined);
  const [banner, setBanner] = useState<File | null | undefined>(undefined);
  /** picture being moved and resized */
  const [crop, setCrop] = useState<{ file: Blob; shape: PhotoShape } | null>(
    null,
  );
  /** the photos as they were chosen, to adjust them again without losing what was cut */
  const originals = useRef<Partial<Record<PhotoShape, Blob>>>({});
  const [taken, setTaken] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const avatarPreview = useObjectUrl(avatar);
  const bannerPreview = useObjectUrl(banner);
  const currentBanner = useSignedUrl(
    banner === undefined ? profile.banner_path : null,
  );

  const currentAvatar = useSignedUrl(
    avatar === undefined ? profile.avatar_path : null,
  );

  const uname = username.trim().toLowerCase();
  const validName = USERNAME.test(uname);

  useEffect(() => {
    if (!validName || uname === profile.username) return;
    let alive = true;
    const t = setTimeout(() => {
      void usernameAvailable(uname, profile.username)
        .then((ok) => alive && setTaken(!ok))
        .catch(() => undefined);
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [uname, validName, profile.username]);
  const isTaken = taken && uname !== profile.username;

  function reset() {
    setName(profile.display_name);
    setUsername(profile.username);
    setBio(profile.bio);
    setInterests(profile.interests);
    setAvatar(undefined);
    setBanner(undefined);
    originals.current = {};
    setTaken(false);
  }

  function submit() {
    save.mutate(
      {
        userId,
        current: profile,
        avatar,
        banner,
        patch: {
          display_name: name.trim() || profile.username,
          username: uname,
          bio: bio.trim(),
          interests,
        },
      },
      {
        onSuccess: (p) => {
          toast.success("Perfil actualizado");
          onOpenChange(false);
          if (p.username !== profile.username)
            router.replace(profileHref(p.username));
        },
        onError: (e) =>
          toast.error(
            e instanceof MediaError ? e.message : socialErrorMessage(e),
          ),
      },
    );
  }

  const pickFile =
    (shape: PhotoShape) => (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file) setCrop({ file, shape });
    };
  /** Opens the photo again: the one just chosen, or the one the profile already has. */
  async function adjust(shape: PhotoShape) {
    const url = shape === "avatar" ? currentAvatar : currentBanner;
    try {
      const file =
        originals.current[shape] ??
        (url ? await fetch(url).then((r) => (r.ok ? r.blob() : null)) : null);
      if (!file) throw new Error();
      setCrop({ file, shape });
    } catch {
      toast.error("No se pudo abrir la foto. Inténtalo de nuevo.");
    }
  }
  function applyCrop(file: File) {
    if (!crop) return;
    originals.current[crop.shape] = crop.file;
    (crop.shape === "avatar" ? setAvatar : setBanner)(file);
    setCrop(null);
  }
  const avatarShown =
    avatar === null ? { ...profile, avatar_path: null } : profile;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (save.isPending) return;
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent
        title="Editar perfil"
        description="Tu perfil social no muestra datos de tu cuenta ni de tu trading."
        className="max-w-lg"
      >
        <form
          className="space-y-4"
          data-testid="edit-profile"
          onSubmit={(e) => {
            e.preventDefault();
            if (validName && !isTaken) submit();
          }}
        >
          <input
            ref={avatarInput}
            type="file"
            hidden
            accept={ACCEPT.image}
            onChange={pickFile("avatar")}
            data-testid="avatar-file"
          />
          <input
            ref={bannerInput}
            type="file"
            hidden
            accept={ACCEPT.image}
            onChange={pickFile("cover")}
            data-testid="banner-file"
          />
          <div className="relative">
            <div
              className="h-28 overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-br from-accent/25 via-white/[0.03] to-orange/20 bg-cover bg-center"
              style={{
                backgroundImage:
                  bannerPreview || currentBanner
                    ? `url("${bannerPreview ?? currentBanner}")`
                    : undefined,
              }}
            />
            <div className="absolute top-2 right-2 flex gap-1.5">
              <Button
                size="sm"
                variant="glass"
                onClick={() => bannerInput.current?.click()}
              >
                <ImagePlus /> Portada
              </Button>
              {(bannerPreview || currentBanner) && (
                <Button
                  size="icon-sm"
                  variant="glass"
                  aria-label="Ajustar portada"
                  onClick={() => void adjust("cover")}
                >
                  <Crop />
                </Button>
              )}
              {(banner || (banner === undefined && profile.banner_path)) && (
                <Button
                  size="icon-sm"
                  variant="glass"
                  aria-label="Quitar portada"
                  onClick={() => {
                    delete originals.current.cover;
                    setBanner(null);
                  }}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
            <div className="absolute -bottom-8 left-4 flex items-end gap-2">
              <button
                type="button"
                onClick={() => avatarInput.current?.click()}
                aria-label="Cambiar foto de perfil"
                className="group relative rounded-full ring-4 ring-bg"
              >
                {avatarPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarPreview}
                    alt=""
                    className="size-20 rounded-full object-cover"
                  />
                ) : (
                  <Avatar profile={avatarShown} size={80} />
                )}
                <span className="absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Camera className="size-5" />
                </span>
              </button>
              {(avatarPreview || currentAvatar) && (
                <Button
                  size="sm"
                  variant="glass"
                  onClick={() => void adjust("avatar")}
                >
                  <Crop /> Ajustar
                </Button>
              )}
              {(avatar || (avatar === undefined && profile.avatar_path)) && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    delete originals.current.avatar;
                    setAvatar(null);
                  }}
                >
                  Quitar foto
                </Button>
              )}
            </div>
          </div>
          <p className="pt-8 text-[11px] text-muted">
            Sube solo imágenes tuyas o que tengas permiso para usar. No pongas
            datos personales en la foto.
          </p>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">Nombre</span>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 40))}
              data-testid="edit-name"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">
              Nombre de usuario
            </span>
            <Input
              value={username}
              onChange={(e) =>
                setUsername(
                  e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9_]/g, "")
                    .slice(0, 20),
                )
              }
              aria-invalid={!validName || isTaken}
              data-testid="edit-username"
            />
            <span
              className={`block text-[11px] ${!validName || isTaken ? "text-danger" : "text-muted"}`}
            >
              {!validName
                ? "Entre 3 y 20 caracteres: letras minúsculas, números y _."
                : isTaken
                  ? "Ese nombre de usuario ya está en uso."
                  : uname !== profile.username
                    ? "Los enlaces a tu nombre anterior dejarán de funcionar."
                    : `/u/${uname}`}
            </span>
          </label>
          <label className="block space-y-1.5">
            <span className="flex justify-between text-xs font-medium text-muted">
              Biografía <span>{bio.length}/280</span>
            </span>
            <Textarea
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 280))}
              className="min-h-20"
              data-testid="edit-bio"
            />
          </label>
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted">
              Intereses (hasta 12)
            </span>
            <TopicPicker value={interests} onChange={setInterests} max={12} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={save.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!validName || isTaken || save.isPending}
              data-testid="edit-save"
            >
              {save.isPending ? <Loader2 className="animate-spin" /> : null}
              Guardar
            </Button>
          </div>
        </form>
        <PhotoCropper
          file={crop?.file ?? null}
          shape={crop?.shape ?? "avatar"}
          onDone={applyCrop}
          onCancel={() => setCrop(null)}
        />
      </DialogContent>
    </Dialog>
  );
}
