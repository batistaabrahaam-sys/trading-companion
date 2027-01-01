"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Dumbbell, Sparkles, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AchievementState } from "@/lib/gym/progress";
import { PIN_META, monthLabel, type MonthKey, type PinTier } from "@/lib/progress/pins";
import { GYM_RANKS } from "@/lib/gym/ranks";
import { RankFrame } from "./rank-frame";
import { PinBadge } from "@/components/ui/pin-badge";

export interface CelebrationData {
  level?: number;
  pin?: { tier: PinTier; month: MonthKey };
  /** index in GYM_RANKS */
  rank?: number;
  achievements: AchievementState[];
}

/** Level-up / monthly pin / badge unlock overlay. Shown once per event (tracked in the profile). */
export function Celebration({ data, onClose }: { data: CelebrationData | null; onClose: () => void }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {data && (
        <motion.div
          className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="¡Nuevo progreso desbloqueado!"
        >
          {!reduce &&
            Array.from({ length: 18 }).map((_, i) => (
              <motion.span
                key={i}
                aria-hidden
                className="absolute top-1/2 left-1/2 size-2 rounded-full"
                style={{ background: i % 3 === 0 ? "rgb(var(--emerald))" : i % 3 === 1 ? "rgb(var(--cyan))" : "rgb(246 196 70)" }}
                initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                animate={{ x: Math.cos((i / 18) * Math.PI * 2) * (160 + (i % 4) * 30), y: Math.sin((i / 18) * Math.PI * 2) * (160 + (i % 4) * 30), opacity: 0, scale: 0.4 }}
                transition={{ duration: 1.4, ease: "easeOut", delay: 0.15 }}
              />
            ))}
          <motion.div
            className="glass glass-strong scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto p-6 text-center"
            initial={{ scale: reduce ? 1 : 0.7, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 grid place-items-center">
              {data.rank ? (
                <RankFrame rank={data.rank} size={150} className="my-6">
                  <PinBadge tier={data.pin?.tier ?? "bronze"} locked={!data.pin} icon={Dumbbell} size={92} />
                </RankFrame>
              ) : data.pin ? (
                <motion.div initial={{ rotate: reduce ? 0 : -20 }} animate={{ rotate: 0 }} transition={{ type: "spring", stiffness: 200 }}>
                  <PinBadge tier={data.pin.tier} icon={Dumbbell} size={96} label={`Pin ${PIN_META[data.pin.tier].name}`} />
                </motion.div>
              ) : data.level ? (
                <div className="grid size-24 place-items-center rounded-full bg-[rgb(var(--emerald)/0.15)] ring-2 ring-[rgb(var(--emerald)/0.6)]">
                  <span className="font-display text-4xl font-bold text-[rgb(var(--emerald))]">{data.level}</span>
                </div>
              ) : (
                <div className="grid size-20 place-items-center rounded-full bg-[rgb(246_196_70/0.15)] text-[rgb(246,196,70)]">
                  <Trophy className="size-9" />
                </div>
              )}
            </div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[rgb(var(--emerald))] uppercase">
              <Sparkles className="mr-1 inline size-3.5" />
              ¡Buen trabajo!
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold">
              {data.rank ? `Rango ${GYM_RANKS[data.rank].name}` : data.pin ? `Pin ${PIN_META[data.pin.tier].name} de ${monthLabel(data.pin.month, { year: false })}` : data.level ? `¡Nivel ${data.level}!` : data.achievements.length === 1 ? "Logro desbloqueado" : "Logros desbloqueados"}
            </h2>
            {data.rank ? <p className="mt-1 text-sm text-muted">Con toda tu XP de Gym Zone. Tu pin brilla más desde ahora.</p> : null}
            {data.rank && data.pin ? <p className="mt-1 text-sm text-muted">También ganaste el pin {PIN_META[data.pin.tier].name}.</p> : null}
            {data.level && (data.pin || data.rank) && <p className="mt-1 text-sm text-muted">Y has subido al nivel {data.level}.</p>}
            {data.achievements.length > 0 && (
              <ul className="scrollbar-thin mt-4 max-h-[26dvh] space-y-2 overflow-y-auto text-left">
                {data.achievements.map((a) => (
                  <li key={a.id} className="glass-inset flex items-center gap-3 rounded-xl px-3 py-2">
                    <Trophy className="size-4 shrink-0 text-[rgb(246,196,70)]" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{a.title}</p>
                      <p className="text-[11px] text-muted">{a.description}</p>
                    </div>
                    <span className="text-xs font-semibold text-[rgb(var(--emerald))]">+{a.xp} XP</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-xs text-muted">Tu constancia y tu técnica te han traído hasta aquí.</p>
            <Button variant="primary" className="mt-4 w-full" onClick={onClose} autoFocus>
              Seguir entrenando
            </Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
