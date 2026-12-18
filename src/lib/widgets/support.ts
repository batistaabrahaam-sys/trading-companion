import type { OS } from "./platform";

/**
 * What each platform really allows. "web": works with this web app as is.
 * "alternative": a web feature that is not an OS widget. "native": needs an
 * extra native app (see docs/WIDGETS.md).
 */
export type SupportLevel = "web" | "experimental" | "alternative" | "native";

export interface SupportMethod {
  id: string;
  title: string;
  level: SupportLevel;
  summary: string;
  steps: string[];
  note?: string;
}

export const LEVEL_LABEL: Record<SupportLevel, string> = {
  web: "Instalable desde la web",
  experimental: "Web · experimental",
  alternative: "Alternativa (no es widget del sistema)",
  native: "Requiere app nativa",
};

const floating: SupportMethod = {
  id: "floating",
  title: "Widget flotante",
  level: "alternative",
  summary: "Ventana pequeña siempre visible encima de otras apps, con datos en vivo.",
  steps: [
    "Usa Chrome o Edge (versión 116 o superior) en el ordenador.",
    "En Widget Studio pulsa «Flotante» en el widget que quieras.",
    "Coloca la ventana donde quieras. Se cierra si cierras Penguin Companion.",
  ],
};

const compact = (where: string, how: string[]): SupportMethod => ({
  id: "compact",
  title: "Vista compacta en la pantalla de inicio",
  level: "alternative",
  summary: `Un icono en ${where} que abre directamente el widget a pantalla completa. Se actualiza al abrirlo.`,
  steps: ["En Widget Studio pulsa «Vista compacta» en el widget que quieras.", ...how],
});

export const SUPPORT: Record<Exclude<OS, "linux" | "other">, { title: string; verdict: string; methods: SupportMethod[] }> = {
  windows: {
    title: "Windows",
    verdict: "Los 5 widgets se pueden añadir al panel de Widgets de Windows 11 desde Microsoft Edge, sin app nativa.",
    methods: [
      {
        id: "board",
        title: "Panel de Widgets de Windows 11",
        level: "experimental",
        summary: "Widgets reales del sistema (Win + W) con los datos de tu última sesión en la app.",
        steps: [
          "Abre Penguin Companion en Microsoft Edge en Windows 11.",
          "Menú ⋯ → Aplicaciones → «Instalar Penguin Companion».",
          "Abre la app instalada una vez para que guarde tus datos para los widgets.",
          "Pulsa Win + W → «+» (Añadir widgets) → busca Penguin Companion y elige el widget.",
        ],
        note: "Microsoft lo ofrece como función experimental de Edge: según la versión de Windows/Edge o la región puede no aparecer. Windows decide cada cuánto se refresca (como mínimo cada 15 min); los datos nuevos llegan al abrir la app.",
      },
      floating,
    ],
  },
  macos: {
    title: "macOS",
    verdict: "Los widgets del escritorio de macOS solo admiten apps nativas (WidgetKit). Desde la web: widget flotante o app instalada.",
    methods: [
      {
        id: "native-mac",
        title: "Widget del escritorio / Centro de notificaciones",
        level: "native",
        summary: "Requiere una app macOS (Swift + WidgetKit) que lea /api/widgets/snapshot con tu cuenta sincronizada.",
        steps: ["Aún no disponible: hace falta publicar una app nativa aparte, que no forma parte de esta versión web."],
      },
      floating,
      {
        id: "dock",
        title: "App en el Dock",
        level: "alternative",
        summary: "Instala la vista compacta como app independiente con su propio icono.",
        steps: [
          "Abre la vista compacta del widget.",
          "Safari 17+: Archivo → «Añadir al Dock». Chrome/Edge: icono de instalar en la barra de direcciones.",
        ],
      },
    ],
  },
  android: {
    title: "Android",
    verdict: "Android no permite widgets de pantalla de inicio desde una web. Hace falta una app Android; mientras tanto, iconos de vista compacta y accesos directos.",
    methods: [
      {
        id: "native-android",
        title: "Widget de pantalla de inicio",
        level: "native",
        summary: "Requiere una app Android (Trusted Web Activity + widget Jetpack Glance) que lea /api/widgets/snapshot.",
        steps: ["Aún no disponible: hace falta publicar una app nativa aparte, que no forma parte de esta versión web."],
      },
      compact("tu pantalla de inicio", [
        "En Chrome abre el menú ⋮ → «Añadir a pantalla de inicio» o «Instalar app».",
        "Aparece un icono con el nombre del widget.",
      ]),
      {
        id: "shortcuts",
        title: "Accesos directos de la app",
        level: "alternative",
        summary: "Con Penguin Companion instalada, mantén pulsado su icono: Focus Mode, Nueva nota y Sesiones.",
        steps: ["Instala Penguin Companion.", "Mantén pulsado el icono y arrastra un acceso directo a la pantalla de inicio."],
      },
    ],
  },
  ios: {
    title: "iPhone / iPad",
    verdict: "iOS solo admite widgets de apps nativas (WidgetKit). Desde la web puedes añadir la vista compacta como icono.",
    methods: [
      {
        id: "native-ios",
        title: "Widget de pantalla de inicio / bloqueo",
        level: "native",
        summary: "Requiere una app iOS (Swift + WidgetKit) que lea /api/widgets/snapshot con tu cuenta sincronizada.",
        steps: ["Aún no disponible: hace falta publicar una app nativa aparte, que no forma parte de esta versión web."],
      },
      compact("tu pantalla de inicio", [
        "En Safari pulsa Compartir → «Añadir a pantalla de inicio».",
        "El icono abre la vista compacta en pantalla completa.",
      ]),
    ],
  },
};

export const supportKeyFor = (os: OS): keyof typeof SUPPORT =>
  os === "linux" || os === "other" ? "windows" : os;
