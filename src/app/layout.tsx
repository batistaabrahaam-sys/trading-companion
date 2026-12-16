import type { Metadata, Viewport } from "next";
import { Inter, Sora, JetBrains_Mono } from "next/font/google";
import { AppProviders } from "@/components/providers";
import "./globals.css";

const body = Inter({ variable: "--font-body", subsets: ["latin"], display: "swap" });
const display = Sora({ variable: "--font-display", subsets: ["latin"], display: "swap", weight: ["400", "500", "600", "700"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Trading Companion", template: "%s · Trading Companion" },
  description: "Tu centro de control personal de trading: sesiones, reglas, tareas, notas y rutinas.",
  applicationName: "Trading Companion",
  appleWebApp: { capable: true, title: "Companion", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#080a0c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/** Applies saved theme/accent before paint to avoid a colour flash. */
const themeScript = `try{var s=JSON.parse(localStorage.getItem('trading-companion')||'{}').state;var t=s&&s.settings;if(t){var d=document.documentElement;d.dataset.theme=t.theme||'carbon';d.dataset.accent=t.accent||'emerald';d.dataset.reduceMotion=String(!!t.reduceMotion)}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      data-theme="carbon"
      data-accent="emerald"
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
