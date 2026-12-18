import type { Metadata, Viewport } from "next";
import { Inter, Sora, JetBrains_Mono } from "next/font/google";
import { AppProviders } from "@/components/providers";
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

/** Applies saved theme/accent before paint to avoid a colour flash. */
const themeScript = `try{var s=JSON.parse(localStorage.getItem('trading-companion')||'{}').state;var t=s&&s.settings;if(t){var d=document.documentElement;d.dataset.theme=t.theme||'carbon';d.dataset.accent=t.accent||'blue';d.dataset.reduceMotion=String(!!t.reduceMotion);var a=t.appearance;if(a){var p=localStorage.getItem('tc-bg-photo'),y=d.style,h=function(x){var n=parseInt(x.slice(1),16);return(n>>16&255)+' '+(n>>8&255)+' '+(n&255)};d.dataset.bg=a.background==='photo'&&!p?'ambient':a.background||'ambient';d.dataset.card=a.card||'glass';d.dataset.grid=String(a.grid!==false);d.dataset.noise=String(a.noise!==false);if(a.cardOpacity!=null)y.setProperty('--card-alpha',a.cardOpacity);if(a.cardBlur!=null)y.setProperty('--card-blur',a.cardBlur+'px');if(a.radius!=null)y.setProperty('--radius',a.radius+'rem');y.setProperty('--glow-k',a.glow==='off'?'0':a.glow==='strong'?'1.7':'1');if(a.fontSize)y.setProperty('--font-size',a.fontSize+'px');if(a.photoDim!=null)y.setProperty('--photo-dim',a.photoDim);if(/^#[0-9a-f]{6}$/i.test(a.accentHex||''))y.setProperty('--accent',h(a.accentHex));if(/^#[0-9a-f]{6}$/i.test(a.accent2Hex||''))y.setProperty('--accent-2',h(a.accent2Hex));if(a.background==='photo'&&p)y.setProperty('--bg-photo','url("'+p+'")')}}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      data-theme="carbon"
      data-accent="blue"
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
