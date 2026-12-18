"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MenuItem {
  label: string;
  icon?: React.ReactNode;
  onSelect?: () => void;
  href?: string;
  danger?: boolean;
  hidden?: boolean;
  testId?: string;
}

/** GlassDropdown: an icon button that opens a small Liquid Glass menu. */
export function Menu({
  items,
  label = "Más opciones",
  icon,
  align = "right",
  className,
  buttonClassName,
  testId,
}: {
  items: MenuItem[];
  label?: string;
  icon?: React.ReactNode;
  align?: "left" | "right";
  className?: string;
  buttonClassName?: string;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) =>
      !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const visible = items.filter((i) => !i.hidden);
  if (!visible.length) return null;
  const row =
    "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] hover:bg-white/[0.06] [&_svg]:size-4 [&_svg]:shrink-0";
  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={testId}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={cn(
          "grid size-8 place-items-center rounded-lg text-muted transition hover:bg-white/[0.06] hover:text-fg [&_svg]:size-4",
          buttonClassName,
        )}
      >
        {icon ?? <MoreHorizontal />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={cn(
              "glass glass-floating absolute top-10 z-50 min-w-52 !rounded-2xl p-1.5",
              align === "right" ? "right-0" : "left-0",
            )}
          >
            {visible.map((i) => {
              const cls = cn(
                row,
                i.danger
                  ? "text-danger [&_svg]:text-danger"
                  : "text-fg/85 [&_svg]:text-muted",
              );
              return i.href ? (
                <Link
                  key={i.label}
                  role="menuitem"
                  href={i.href}
                  className={cls}
                  data-testid={i.testId}
                  onClick={() => setOpen(false)}
                >
                  {i.icon}
                  {i.label}
                </Link>
              ) : (
                <button
                  key={i.label}
                  role="menuitem"
                  type="button"
                  className={cls}
                  data-testid={i.testId}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                    i.onSelect?.();
                  }}
                >
                  {i.icon}
                  {i.label}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
