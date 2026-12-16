"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function CheckButton({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-md border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
        checked ? "border-accent bg-accent text-black shadow-[0_0_12px_rgb(var(--accent)/0.6)]" : "border-white/20 hover:border-accent/60",
        className,
      )}
    >
      <motion.span initial={false} animate={{ scale: checked ? 1 : 0, opacity: checked ? 1 : 0 }} transition={{ type: "spring", stiffness: 600, damping: 30 }}>
        <Check className="size-3.5" strokeWidth={3} />
      </motion.span>
    </button>
  );
}
