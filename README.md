# Trading Companion

Centro de control personal para traders: sesiones, reglas, tareas, notas, rutinas y reflexión diaria.
No es un journal de operaciones ni una plataforma de señales.

Arquitectura y decisiones: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Arrancar

```bash
npm install
cp .env.example .env.local   # opcional
npm run dev                  # http://localhost:3000
```

- `/` — landing con parallax, *image expansion* y ScrollTrigger (GSAP).
- `/app` — la aplicación (dashboard + 9 módulos).

Sin variables de entorno la app funciona en **modo local**: los datos se guardan en el navegador
(exportables desde Ajustes) y la interfaz lo indica.

## Sincronización (Supabase)

1. Crea un proyecto en Supabase.
2. Ejecuta `supabase/migrations/0001_init.sql` (SQL editor o `supabase db push`). Crea tablas,
   RLS por usuario y publicación Realtime.
3. En *Authentication → URL configuration* añade `https://TU_DOMINIO/auth/callback`.
4. Define `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

Con Supabase activo, `src/proxy.ts` protege `/app/*` y `/api/ai`. Al primer inicio de sesión los
datos del modo local se suben a la cuenta; después se sincroniza en tiempo real entre dispositivos
(last-write-wins por `updatedAt`, borrado lógico).

## AI Companion

Define `ANTHROPIC_API_KEY` en el servidor. La clave nunca llega al navegador: `/api/ai` ejecuta
un bucle de herramientas con `claude-opus-5-5`. Lecturas (`get_tasks`, `get_rules`, `get_notes`,
`get_sessions`, `get_day_summary`) se resuelven en el servidor; escrituras (`create_note`,
`create_task`, `create_checklist`, `tag_note`, `save_recap`) vuelven como acciones que aplica el
cliente. Incluye *fallback* automático del servidor ante rechazos (`fallbacks: "default"`).

## Scripts

| Script | Uso |
|---|---|
| `npm run build` / `npm start` | Producción |
| `npm run lint` | ESLint |
| `node scripts/render-icons.mjs` | Regenera iconos PWA desde `public/icons/icon.svg` |
| `BASE_URL=… node scripts/capture-shots.mjs` | Regenera las capturas de la landing (datos demo aislados en un navegador temporal) |

## PWA

Manifest (`src/app/manifest.ts`), service worker (`public/sw.js`, sólo en producción) con shell
offline y notificaciones locales de sesiones y recordatorios mientras la app está abierta o en
segundo plano. Las notificaciones con la app **cerrada** requieren Web Push (VAPID + endpoint):
pendiente.

## Widget Studio

`Ajustes → Widget Studio` (`/app/settings/widgets`): cinco widgets (Sesión, Tareas, Focus,
Regla del día, Quick Notes) con vista previa en vivo, activar/desactivar, color, apariencia y
contenido. Las preferencias viven en `settings.widgetStudio` y se sincronizan con el resto de ajustes.

| Sistema | Widget real del sistema | Alternativas incluidas |
|---|---|---|
| Windows 11 | Sí (panel de Widgets vía Edge, experimental) | Ventana flotante |
| macOS | No: requiere app nativa (WidgetKit) | Ventana flotante, app en el Dock |
| Android | No: requiere app nativa (TWA + Glance) | Vista compacta como icono, accesos directos |
| iPhone / iPad | No: requiere app nativa (WidgetKit) | Vista compacta en pantalla de inicio |

Arquitectura, garantías de actualización y pasos para las apps nativas: [`docs/WIDGETS.md`](docs/WIDGETS.md).

## Extensión de Chrome · Floating AI

`extension/` es una extensión Manifest V3 que muestra un asistente flotante (corona morada,
Shadow DOM) sólo en TradingView. Usa el mismo `/api/ai`: la extensión no contiene ninguna API key.
Desde TradingView la IA sólo puede **consultar** datos (reglas, sesiones, tareas, notas); no crea
ni modifica nada. Instalación, permisos y privacidad: [`extension/README.md`](extension/README.md).

## ICT Knowledge Engine

`/app/knowledge`: biblioteca de vídeos de creadores de YouTube (el primero, Micho NQ · `@Michonq`)
con reproductor oficial, apuntes por minuto, transcripción y un tutor de IA que responde con la
transcripción real de cada vídeo y cita el minuto exacto.

| Variable (sólo servidor) | Para qué |
|---|---|
| `YOUTUBE_API_KEY` | **Obligatoria.** YouTube Data API v3: perfil, banner y todos los vídeos públicos del canal |
| `ANTHROPIC_API_KEY` | AI Video Companion (la misma que usa AI Companion) |

Con Supabase, ejecuta también `supabase/migrations/0002_ict_knowledge.sql` para sincronizar
creadores, progreso, favoritos, apuntes, conversaciones y transcripciones entre dispositivos.
Sin esa migración todo funciona en el dispositivo y se sube cuando las tablas existan.

Detalles, flujo de transcripciones y límites: [`docs/ICT-KNOWLEDGE.md`](docs/ICT-KNOWLEDGE.md).

## NQ Volatility Monitor

`/app/volatility` y widget «NQ Volatility Monitor» en el inicio: VXN y su variación, ATR(14) de NQ,
rango diario, ATR frente a su media anual, estado (baja / media / alta) por percentiles del
último año, interpretación en lenguaje sencillo (sin predicciones de dirección) e histórico.
Incluye un mapa de mercado del S&P 500 / Nasdaq-100 (sector → industria → acción) y el treemap
«Volatility History»: una sesión CME por bloque, tamaño = rango diario, color = percentil.

| Variable (sólo servidor) | Para qué |
|---|---|
| — | VXN: CSV oficial de Cboe, gratis y sin clave |
| `DATABENTO_API_KEY` | NQ (recomendado): futuros CME Globex oficiales |
| `FMP_API_KEY` | Mapa de mercado (cotizaciones y constituyentes) y NQ alternativo (`NQUSD`) de Financial Modeling Prep |

Sin clave de NQ el monitor funciona sólo con el VXN y lo indica. Detalles: [`docs/VOLATILITY.md`](docs/VOLATILITY.md).
