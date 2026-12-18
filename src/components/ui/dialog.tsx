"use client";

import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm light:bg-slate-900/25 data-[state=closed]:animate-[overlay-out_.16s_ease-in_forwards] data-[state=open]:animate-[overlay-in_.2s_ease-out]" />
      <D.Content
        className={cn(
          "glass glass-strong fixed z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] max-w-lg flex-col overflow-hidden p-0 outline-none",
          "bottom-3 left-1/2 -translate-x-1/2 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2",
          "data-[state=open]:animate-[dialog-in_.28s_cubic-bezier(.2,.8,.2,1)] data-[state=closed]:animate-[dialog-out_.16s_ease-in_forwards]",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/6 px-5 py-4">
          <div>
            <D.Title className="font-display text-base font-semibold tracking-tight">{title}</D.Title>
            {description ? (
              <D.Description className="mt-0.5 text-xs text-muted">{description}</D.Description>
            ) : (
              <D.Description className="sr-only">{title}</D.Description>
            )}
          </div>
          <D.Close className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg" aria-label="Cerrar">
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="scrollbar-thin overflow-y-auto px-5 py-4">{children}</div>
      </D.Content>
    </D.Portal>
  );
}
