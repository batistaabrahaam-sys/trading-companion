import * as React from "react";
import { cn } from "@/lib/utils";

const base =
  "glass-inset w-full rounded-xl px-3.5 text-sm text-fg placeholder:text-muted/70 outline-none transition-[border-color,box-shadow] focus:border-accent/50 focus:shadow-[0_0_0_3px_rgb(var(--accent)/0.12)] disabled:opacity-50";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cn(base, "h-10", className)} {...props} />,
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} className={cn(base, "min-h-24 resize-y py-2.5 leading-relaxed", className)} {...props} />
  ),
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        base,
        "h-10 appearance-none bg-[length:14px] bg-[right_0.75rem_center] bg-no-repeat pr-9 [&>option]:bg-bg-2",
        className,
      )}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238f9aa0' stroke-width='2'><path d='m6 9 6 6 6-6'/></svg>\")",
      }}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = "Select";

/**
 * A labelled form field. Use `group` for controls made of several buttons (such as Segmented):
 * inside a <label>, clicking the label text would press the first button.
 */
export function Field({ label, hint, children, className, group }: { label: string; hint?: string; children: React.ReactNode; className?: string; group?: boolean }) {
  const body = (
    <>
      <span className="text-xs font-medium tracking-wide text-muted">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-muted/70">{hint}</span>}
    </>
  );
  if (group)
    return (
      <div role="group" aria-label={label} className={cn("flex min-w-0 flex-col gap-1.5", className)}>
        {body}
      </div>
    );
  return <label className={cn("flex min-w-0 flex-col gap-1.5", className)}>{body}</label>;
}
