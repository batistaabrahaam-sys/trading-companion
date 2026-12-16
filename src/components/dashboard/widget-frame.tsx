"use client";

import Link from "next/link";
import { ArrowUpRight, EyeOff, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { PanelHeader } from "@/components/ui/panel";
import { useWidgetEdit } from "./edit-context";

export function WidgetFrame({
  title,
  icon,
  href,
  action,
  subtitle,
  children,
  className,
}: {
  title: string;
  icon: React.ReactNode;
  href?: string;
  action?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const edit = useWidgetEdit();
  return (
    <section
      className={cn(
        "glass flex h-full min-h-[15rem] flex-col p-4 sm:p-5 transition-shadow",
        edit.editing && "glow-ring",
        className,
      )}
    >
      <PanelHeader
        title={title}
        icon={icon}
        subtitle={subtitle}
        action={
          edit.editing ? (
            <>
              <button
                type="button"
                onClick={edit.hide}
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg"
                aria-label={`Ocultar ${title}`}
              >
                <EyeOff className="size-4" />
              </button>
              <button
                type="button"
                {...edit.handleProps}
                className="grid size-8 cursor-grab touch-none place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg active:cursor-grabbing"
                aria-label={`Mover ${title}`}
              >
                <GripVertical className="size-4" />
              </button>
            </>
          ) : (
            <>
              {action}
              {href && (
                <Link
                  href={href}
                  className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-white/5 hover:text-accent"
                  aria-label={`Abrir ${title}`}
                >
                  <ArrowUpRight className="size-4" />
                </Link>
              )}
            </>
          )
        }
      />
      <div className={cn("relative flex min-h-0 flex-1 flex-col", edit.editing && "pointer-events-none select-none opacity-60")}>{children}</div>
    </section>
  );
}
