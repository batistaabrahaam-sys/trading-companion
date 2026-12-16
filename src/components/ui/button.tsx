"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background,color,box-shadow,transform,opacity] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-45 active:scale-[0.97] select-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-black shadow-[0_0_0_1px_rgb(var(--accent)/0.6),0_8px_28px_-6px_rgb(var(--accent)/0.55),inset_0_1px_0_rgb(255_255_255/0.35)] hover:brightness-110",
        glass:
          "glass !rounded-xl text-fg hover:bg-white/[0.08] hover:border-white/15",
        ghost: "text-muted hover:text-fg hover:bg-white/[0.06]",
        outline: "border border-white/10 text-fg hover:border-accent/50 hover:bg-accent/5",
        danger: "bg-danger/12 text-danger border border-danger/25 hover:bg-danger/20",
      },
      size: {
        sm: "h-8 px-3 text-xs rounded-lg [&_svg]:size-3.5",
        md: "h-10 px-4 text-sm rounded-xl [&_svg]:size-4",
        lg: "h-12 px-6 text-[15px] rounded-2xl [&_svg]:size-4.5",
        icon: "size-9 rounded-xl [&_svg]:size-4",
        "icon-sm": "size-7 rounded-lg [&_svg]:size-3.5",
      },
    },
    defaultVariants: { variant: "glass", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
