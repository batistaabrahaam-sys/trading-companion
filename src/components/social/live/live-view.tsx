"use client";

import { useState } from "react";
import { Plus, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  Skeleton,
} from "@/components/ui/panel";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { useLiveConfigured, useLiveRooms } from "@/lib/social/live";
import { LiveSetup, RoomCard } from "./live-bits";
import { LiveFormDialog } from "./live-form";

export function LiveView() {
  const { me } = useSocial();
  const cfg = useLiveConfigured();
  const ready = cfg.data === true;
  const rooms = useLiveRooms(ready);
  const [creating, setCreating] = useState(false);
  const blocked = me.protected
    ? "Las cuentas protegidas pueden escuchar las salas, pero no crearlas."
    : me.new_account
      ? "Podrás crear salas cuando tu cuenta tenga más de 24 horas. Mientras tanto, puedes escuchar."
      : null;
  const live = (rooms.data ?? []).filter((r) => r.status === "live");
  const upcoming = (rooms.data ?? []).filter((r) => r.status === "scheduled");

  return (
    <div className="space-y-4" data-testid="live-rooms">
      <GlassPanel level="subtle" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
              <Radio className="size-5 text-accent" /> Live Rooms
            </h1>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Salas de voz en directo para repasar sesiones, resolver dudas y
              aprender en grupo. Quien abre la sala decide quién habla.
            </p>
          </div>
          {ready ? (
            <Button
              size="sm"
              variant="primary"
              disabled={!!blocked}
              onClick={() => setCreating(true)}
              data-testid="live-new"
            >
              <Plus /> Crear sala
            </Button>
          ) : null}
        </div>
        {ready && blocked ? (
          <p className="text-[12px] text-muted" data-testid="live-new-blocked">
            {blocked}
          </p>
        ) : null}
      </GlassPanel>

      {cfg.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : !ready ? (
        <LiveSetup />
      ) : rooms.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : rooms.isError ? (
        <ErrorState
          message={socialErrorMessage(rooms.error)}
          onRetry={() => void rooms.refetch()}
        />
      ) : (
        <>
          <section className="space-y-2.5">
            <h2 className="text-[14px] font-semibold">En directo</h2>
            {live.length ? (
              <ul className="grid gap-3 sm:grid-cols-2" data-testid="live-now">
                {live.map((r) => (
                  <RoomCard key={r.id} room={r} />
                ))}
              </ul>
            ) : (
              <div className="glass">
                <EmptyState
                  compact
                  icon={<Radio />}
                  title="No hay salas en directo ahora"
                  description={
                    blocked
                      ? "Cuando alguien a quien sigues abra una sala, te avisaremos."
                      : "Abre una para comentar la sesión con tus seguidores o tu comunidad."
                  }
                  action={
                    blocked ? undefined : (
                      <Button
                        size="sm"
                        variant="glass"
                        onClick={() => setCreating(true)}
                      >
                        <Plus /> Crear sala
                      </Button>
                    )
                  }
                />
              </div>
            )}
          </section>
          {upcoming.length ? (
            <section className="space-y-2.5">
              <h2 className="text-[14px] font-semibold">Programadas</h2>
              <ul
                className="grid gap-3 sm:grid-cols-2"
                data-testid="live-upcoming"
              >
                {upcoming.map((r) => (
                  <RoomCard key={r.id} room={r} />
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
      <LiveFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
