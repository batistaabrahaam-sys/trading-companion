import type { Metadata, Viewport } from "next";
import { Caveat, Inter, JetBrains_Mono, Lora, Nunito, Poppins, Sora, Space_Grotesk } from "next/font/google";
import { AppProviders } from "@/components/providers";
import { applyLook } from "@/lib/appearance";
import "./globals.css";

const body = Inter({ variable: "--font-body", subsets: ["latin"], display: "swap" });
const display = Sora({ variable: "--font-display", subsets: ["latin"], display: "swap", weight: ["400", "500", "600", "700"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"], display: "swap" });

// Optional typefaces (Apariencia → Texto y brillo): not preloaded, the browser fetches one only when it is used.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap", preload: false });
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], display: "swap", weight: ["400", "500", "600", "700"], preload: false });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], display: "swap", preload: false });
const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"], display: "swap", preload: false });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"], display: "swap", preload: false });
// handwriting for the boards of Station
const hand = Caveat({ variable: "--font-hand", subsets: ["latin"], display: "swap", preload: false });
const FONT_VARS = [body, display, mono, inter, poppins, nunito, grotesk, lora, hand].map((f) => f.variable).join(" ");

export const metadata: Metadata = {
  title: { default: "Penguin Companion", template: "%s · Penguin Companion" },
  description: "Tu centro de control personal de trading: sesiones, reglas, tareas, notas y rutinas.",
  applicationName: "Penguin Companion",
  // "default" and not "black-translucent": under that one iOS 26 blurs the top of the page. Installed apps keep the style they
  // were installed with (see --safe-top in globals.css)
  appleWebApp: { capable: true, title: "Companion", statusBarStyle: "default" },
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
      className={`${FONT_VARS} h-full antialiased`}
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
