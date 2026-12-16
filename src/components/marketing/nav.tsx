"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand";
import { cn } from "@/lib/utils";

export function MarketingNav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
      className="fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      <nav
        className={cn(
          "flex w-full max-w-5xl items-center justify-between rounded-2xl px-3 py-2 transition-[background,border-color,box-shadow] duration-300 sm:px-4",
          scrolled ? "glass glass-strong !rounded-2xl" : "border border-transparent",
        )}
        aria-label="Principal"
      >
        <Link href="/" aria-label="Trading Companion">
          <Logo />
        </Link>
        <div className="hidden items-center gap-7 text-[13px] text-muted md:flex">
          <a href="#producto" className="hover:text-fg">Producto</a>
          <a href="#modulos" className="hover:text-fg">Módulos</a>
          <a href="#sesiones" className="hover:text-fg">Sesiones</a>
          <a href="#principios" className="hover:text-fg">Principios</a>
        </div>
        <Link
          href="/app"
          className="group inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-[13px] font-semibold text-black shadow-[0_0_24px_-4px_rgb(var(--accent)/0.7)] transition hover:brightness-110"
        >
          Abrir app <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </nav>
    </motion.header>
  );
}
