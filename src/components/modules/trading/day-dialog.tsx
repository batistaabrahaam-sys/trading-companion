"use client";

import { useState } from "react";
import { useAppStore } from "@/lib/store";
import { formatDayKey } from "@/lib/time";
import type { ISODate, TradeOutcome } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";

/** "1.250,50", "1,250.50" and "-80" are all numbers people type. */
export function parseAmount(text: string): number | null {
  let t = text.replace(/[^\d.,]/g, "");
  if (!/\d/.test(t)) return null;
  const last = Math.max(t.lastIndexOf("."), t.lastIndexOf(","));
  const separators = t.replace(/\d/g, "");
  // one kind of separator followed by three digits is a thousands separator
  const decimal = last >= 0 && !(t.length - last - 1 === 3 && new Set(separators).size === 1);
  t = decimal ? `${t.slice(0, last).replace(/[.,]/g, "")}.${t.slice(last + 1)}` : t.replace(/[.,]/g, "");
  const n = Number(t);
  return Number.isFinite(n) && n <= 10_000_000 ? Math.round(n * 100) / 100 : null;
}

export function TradeDayDialog({ day, onClose }: { day: ISODate | null; onClose: () => void }) {
  return (
    <Dialog open={!!day} onOpenChange={(o) => !o && onClose()}>
      {day && (
        <DialogContent title={formatDayKey(day, { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase())} description="¿Cómo terminó tu día de trading?">
          <DayForm key={day} day={day} onClose={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function DayForm({ day, onClose }: { day: ISODate; onClose: () => void }) {
  const trading = useAppStore((s) => s.settings.trading);
  const setResult = useAppStore((s) => s.setTradeResult);
  const toggle = useAppStore((s) => s.toggleTradedDay);
  const marked = trading.days.includes(day);
  const saved = trading.results[day];
  const [outcome, setOutcome] = useState<TradeOutcome | null>(saved?.outcome ?? null);
  const [amount, setAmount] = useState(saved?.profit ? String(Math.abs(saved.profit)).replace(".", ",") : "");
  const [negative, setNegative] = useState((saved?.profit ?? 0) < 0);
  const value = parseAmount(amount);
  const bad = amount.trim() !== "" && value == null;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (bad) return;
        setResult(day, { outcome, profit: value == null ? null : negative ? -value : value });
        onClose();
      }}
    >
      <Field group label="Resultado">
        <Segmented<TradeOutcome | "none">
          className="flex"
          value={outcome ?? "none"}
          onChange={(v) => {
            setOutcome(v === "none" ? null : v);
            if (v === "sl") setNegative(true);
            if (v === "tp") setNegative(false);
          }}
          options={[
            { value: "tp", label: "TP" },
            { value: "sl", label: "SL" },
            { value: "be", label: "BE" },
            { value: "none", label: <span className="whitespace-nowrap">Sin nota</span> },
          ]}
        />
      </Field>
      <Field group label="Profit del día, en dólares" hint="Opcional. Toca el signo si perdiste.">
        <div className="flex gap-2">
          <button
            type="button"
            aria-label={negative ? "Negativo. Cambiar a positivo" : "Positivo. Cambiar a negativo"}
            onClick={() => setNegative(!negative)}
            className={cn("grid h-10 w-12 shrink-0 place-items-center rounded-xl border text-lg font-semibold", negative ? "border-danger/40 bg-danger/12 text-danger" : "border-emerald/40 bg-emerald/12 text-emerald")}
          >
            {negative ? "−" : "+"}
          </button>
          <Input
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              const v = e.target.value;
              if (/^\s*[-−]/.test(v)) setNegative(true);
              setAmount(v.replace(/[^\d.,]/g, "").slice(0, 13));
            }}
            placeholder="0,00"
            aria-label="Profit del día"
            aria-invalid={bad}
          />
        </div>
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        {marked && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              toggle(day);
              onClose();
            }}
          >
            No operé este día
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={bad}>
          Guardar
        </Button>
      </div>
    </form>
  );
}
