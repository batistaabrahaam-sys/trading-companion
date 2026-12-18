import type { Metadata, Viewport } from "next";
import { Inter, Sora, JetBrains_Mono } from "next/font/google";
import { AppProviders } from "@/components/providers";
import { applyLook } from "@/lib/appearance";
import "./globals.css";

const body = Inter({ variable: "--font-body", subsets: ["latin"], display: "swap" });
const display = Sora({ variable: "--font-display", subsets: ["latin"], display: "swap", weight: ["400", "500", "600", "700"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Penguin Companion", template: "%s · Penguin Companion" },
  description: "Tu centro de control personal de trading: sesiones, reglas, tareas, notas y rutinas.",
  applicationName: "Penguin Companion",
  appleWebApp: { capable: true, title: "Companion", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#05080f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * Applies the saved look (mode, accent, glass, wallpaper) before the first paint, so there is no flash.
 * It runs the same applyLook() that the app uses after hydration (serialized with toString()).
 */
const themeScript = `try{var s=JSON.parse(localStorage.getItem('trading-companion')||'{}').state;var p=null;try{p=localStorage.getItem('tc-wp-lqip')||localStorage.getItem('tc-bg-photo')}catch(e){}(${applyLook.toString()})(document.documentElement,(s&&s.settings)||{},p)}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      data-theme="carbon"
      data-mode="dark"
      data-accent="blue"
      data-perf="balanced"
      suppressHydrationWarning
      className={`${body.variable} ${display.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
