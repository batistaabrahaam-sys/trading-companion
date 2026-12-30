"use client";

import { disablePush } from "@/lib/notifications/push";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Settings2, AppWindow, CircleUserRound, Compass, LogOut, User, UsersRound } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useSyncStatus } from "@/lib/sync/status";
import { getSupabase } from "@/lib/supabase/client";
import { canAdmin, useMyRole } from "@/lib/roles";
import { MemberFrame } from "@/components/iglu/frame";
import { openFrames } from "@/components/iglu/frames-dialog";
import { RoleBadge } from "@/components/role-badge";
import { cn } from "@/lib/utils";

/** Avatar + small menu: profile/settings access from the top bar. */
export function ProfileMenu({ className }: { className?: string }) {
  const name = useAppStore((s) => s.settings.displayName);
  const setSettings = useAppStore((s) => s.setSettings);
  const sync = useSyncStatus();
  const role = useMyRole();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const initial = (name.trim()[0] ?? "").toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-fg/85 hover:bg-white/[0.06] hover:text-fg [&_svg]:size-4 [&_svg]:text-muted";

  return (
    <div ref={ref} className={cn("relative", className)}>
      <MemberFrame own size={40} width={3} open={open}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Perfil y configuración"
        className="relative grid size-10 place-items-center rounded-full border border-white/12 after:absolute after:-inset-1.5 after:content-[''] bg-bg-2/90 font-display text-sm font-semibold text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_0_20px_-6px_rgb(var(--accent)/0.6)] transition hover:border-accent/50"
      >
        {initial || <User className="size-4 text-muted" />}
      </button>
      </MemberFrame>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="glass glass-floating menu-solid absolute top-12 right-0 z-50 w-60 !rounded-2xl p-1.5"
          >
            <div className="px-2.5 pt-1.5 pb-2">
              <p className="truncate text-sm font-medium">{name || "Sin nombre"}</p>
              <p className="truncate text-[11px] text-muted">{sync.mode === "cloud" ? (sync.email ?? "Cuenta sincronizada") : "Modo local · este dispositivo"}</p>
              {role && <RoleBadge role={role} className="mt-1.5" />}
            </div>
            <div className="hairline mb-1" />
            {canAdmin(role) && (
              <Link role="menuitem" href="/app/admin" className={item} onClick={() => setOpen(false)}>
                <UsersRound /> Panel de administrador
              </Link>
            )}
            {role && (
              <button
                role="menuitem"
                type="button"
                className={item}
                onClick={() => {
                  setOpen(false);
                  openFrames();
                }}
              >
                <CircleUserRound /> Marcos de perfil
              </button>
            )}
            <Link role="menuitem" href="/app/settings" className={item} onClick={() => setOpen(false)}>
              <Settings2 /> Configuración
            </Link>
            <Link role="menuitem" href="/app/settings/widgets" className={item} onClick={() => setOpen(false)}>
              <AppWindow /> Widget Studio
            </Link>
            <button
              role="menuitem"
              type="button"
              className={item}
              onClick={() => {
                setOpen(false);
                setSettings({ tourDone: false });
                router.push("/app");
              }}
            >
              <Compass /> Ver tour de bienvenida
            </button>
            {sync.mode === "cloud" && (
              <button
                role="menuitem"
                type="button"
                className={item}
                onClick={async () => {
                  setOpen(false);
                  await disablePush();
                  await getSupabase()?.auth.signOut();
                  router.replace("/login");
                  router.refresh();
                }}
              >
                <LogOut /> Cerrar sesión
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
