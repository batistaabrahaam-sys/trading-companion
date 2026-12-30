"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** The name at the top, saved when leaving it. */
export function Title({ title, label, onSave }: { title: string; label: string; onSave: (t: string) => void }) {
  const [v, setV] = useState(title);
  return (
    <input
      value={v}
      maxLength={80}
      aria-label={label}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const t = v.trim() || title;
        setV(t);
        if (t !== title) onSave(t);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="h-9 w-32 min-w-0 rounded-lg bg-transparent px-1.5 font-display text-base font-semibold outline-none focus:bg-white/5 sm:w-56 sm:text-sm"
    />
  );
}

/** A tool button. */
export function Tip({ label, on, danger, disabled, onClick, children }: { label: string; on?: boolean; danger?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      // the text box keeps the keyboard while its style changes
      onPointerDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition disabled:opacity-35 [&_svg]:size-[18px]", on ? "bg-accent text-black" : danger ? "text-danger hover:bg-danger/10" : "text-fg/80 hover:bg-white/8 hover:text-fg")}
    >
      {children}
    </button>
  );
}
