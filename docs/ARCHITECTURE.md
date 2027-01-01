# Penguin Companion — Arquitectura (Etapa 1)

Centro de control personal para traders: sesiones, reglas, tareas, notas, rutinas y
reflexión. No es journal de operaciones ni plataforma de señales.

## 1. Stack

| Capa | Elección | Motivo |
|---|---|---|
| Framework | Next.js 16 (App Router, Turbopack, Cache Components) | SSR del shell, route handlers para backend seguro |
| UI | React 19 + TypeScript estricto | |
| Estilos | Tailwind CSS v4 + tokens CSS propios | Identidad "Liquid Glass" vía variables |
| Componentes | Primitivos estilo shadcn/ui (Radix + CVA) en `src/components/ui` | Accesibles, sin plantilla genérica |
| Microinteracciones | Framer Motion | Hover, layout, modales, listas |
| Scroll cinematográfico | GSAP + ScrollTrigger + `@gsap/react` (`useGSAP`) | Parallax, image expansion, pinning |
| Estado | Zustand (+ `persist`) | Local-first, rápido, sin boilerplate |
| Fechas / DST | `date-fns` + `@date-fns/tz` | Sesiones definidas en zona horaria del mercado |
| Datos remotos | Supabase (Auth + Postgres + RLS + Realtime) | Sincronización entre dispositivos |
| IA | Anthropic SDK en route handler (`/api/ai`) | La clave nunca llega al cliente |
| Gráficos | Recharts | Weekly Review |
| Drag & drop | dnd-kit | Widgets reorganizables (ratón + táctil + teclado) |

## 2. Decisiones arquitectónicas clave

### 2.1 Local-first con sincronización opcional
Toda la app lee/escribe en un store Zustand persistido (IndexedDB-free, `localStorage`).
Cada entidad lleva `id`, `createdAt`, `updatedAt`, `deletedAt` (borrado lógico).

- **Sin Supabase configurado** → "Modo local": los datos viven en el dispositivo. La UI lo
  indica de forma explícita (no se finge sincronización).
- **Con Supabase** → `SyncEngine` sube cambios (last-write-wins por `updatedAt`), descarga al
  iniciar sesión y escucha Realtime para otros dispositivos.

Ventaja: la UI nunca espera a la red, funciona offline (PWA) y el backend se puede cambiar
sin tocar los módulos.

### 2.2 Rutas privadas
`src/proxy.ts` (sustituto de `middleware` en Next 16) refresca la sesión Supabase y redirige
`/app/*` → `/login` si no hay usuario. Sin Supabase, `/app` funciona en modo local.

### 2.3 IA segura
`/api/ai` (Node runtime) usa `ANTHROPIC_API_KEY` del servidor. El cliente envía la
conversación + un snapshot compacto de sus datos. El modelo usa herramientas:
lectura (`get_tasks`, `get_rules`, `get_notes`, `get_sessions`, `get_day_summary`) se
resuelven en el servidor sobre el snapshot; escritura (`create_note`, `create_task`,
`create_checklist`) se devuelven como **acciones** que el cliente aplica al store (y que el
SyncEngine propaga). Una sola vía de escritura → sin divergencias.

### 2.4 Zonas horarias y horario de verano
Una sesión se define como `{ timezone: "America/New_York", start: "09:30", end: "16:00", days }`.
Para cada fecha se construye la hora en la zona del mercado con `TZDate` y se convierte a
instante absoluto. Así Londres/Nueva York se mueven correctamente cuando cambian de horario
(incluidas las semanas en que EE. UU. y Europa no coinciden). La UI muestra la hora en la
zona del usuario (Settings).

## 3. Estructura de carpetas

```
src/
  app/
    page.tsx                  Landing cinematográfica (GSAP)
    login/                    Auth (Supabase) / entrar en modo local
    app/                      Área privada (shell con navegación)
      page.tsx                Dashboard
      sessions/ rules/ tasks/ notes/ companion/
      recap/ focus/ review/ settings/
    api/ai/route.ts           IA (servidor)
    auth/callback/route.ts    OAuth / magic link
    manifest.ts               PWA
  components/
    ui/                       Primitivos (button, input, glass-panel, dialog, …)
    shell/                    Sidebar, dock móvil, topbar
    marketing/                Secciones de landing + efectos GSAP
    dashboard/                Grid de widgets + widgets
    sessions/ rules/ tasks/ notes/ ai/ …   Componentes por módulo
  lib/
    store/                    Zustand: slices por entidad + selectores
    sync/                     SyncEngine Supabase
    supabase/                 Clientes browser/server
    time/                     Sesiones, DST, formateo
    motion/                   Registro GSAP, hooks, presets Framer
    ai/                       Herramientas y tipos de acciones
  types/                      Modelos de dominio
supabase/migrations/          SQL + RLS
public/sw.js                  Service worker
```

## 4. Modelo de datos

`Task` (title, priority, category, dueDate, recurrence, completedAt, completions[]),
`Rule` (text, category, favorite, pinned), `Note` (content, tags[]),
`TradingSession` (name, timezone, start, end, days[], color, checklist[], reminderMinutes),
`Reminder` (title, at, repeat), `DailyGoal` (date, text, done),
`Recap` (date, reflection, mood, wins, lessons), `Settings` (perfil, zona, tema, acento,
widgets, notificaciones). Los hábitos = tareas recurrentes (su rejilla semanal alimenta
Weekly Review y el widget de hábitos, como en la referencia).

## 5. Estrategia de animaciones

- **GSAP** solo en la landing y en cabeceras de módulos: parallax por capas
  (`data-speed`), *image expansion* (scale + border-radius + clip-path con `scrub`),
  pinning sólo en la sección de expansión, revelados por sección.
- **Framer Motion** para el producto: entrada de widgets, listas (`AnimatePresence`),
  modales, toggles, transiciones de página.
- Regla: **una librería por elemento/propiedad**. Los nodos animados por GSAP no llevan
  `motion.*`.
- `useGSAP` con `scope` → `gsap.context` + `revert()` automático al desmontar.
- `gsap.matchMedia()` para `prefers-reduced-motion` y variantes móvil/escritorio.
- Sólo `transform`/`opacity`/`clip-path` (compositor). Sin pin en móvil cuando no aporta.
- Framer: `MotionConfig reducedMotion="user"`.

## 6. Hidratación
Datos persistidos se leen tras montar (`useHydrated`) → el HTML del servidor muestra
esqueletos, nunca datos distintos a los del cliente. Fechas/horas "ahora" sólo en cliente.

## 7. Etapas
1 Planificación · 2 Diseño visual · 3 Funcionalidades · 4 Supabase · 5 IA · 6 PWA · 7 Pruebas

## Modo sin trading

`settings.showTrading` (Configuración, o el primer paso del recorrido) oculta todo lo de trading. No borra nada.

- `src/lib/trading-mode.ts`: rutas, widgets y colecciones que se ocultan.
- `useCollection` devuelve vacías `sessions`, `rules` y `recaps`, así que ningún widget ni resumen las muestra.
- `navTree`, `navItems` y `dock` (`src/lib/nav.ts`) dan el menú de cada modo. «Revisión semanal» se queda: trata de hábitos.
- `TradingGate` explica por qué no está una página de trading abierta desde un enlace antiguo.

## Cada mes empieza de cero

- `taskMonth` (`src/lib/store/task-logic.ts`) da el único mes de una tarea puntual: en el que se hizo o, pendiente, el de
  su fecha (sin fecha, el de su creación). Lo usan Tareas, Inicio, los widgets y Mi progreso. Nada pasa solo al mes
  siguiente: desde Tareas se pueden mover las pendientes.
- El panel de Gym Zone calcula sus cifras solo con los entrenos del mes. Nivel, XP y logros son de siempre. Una semana
  entre dos meses da su XP al mes en que se logró.

## Entreno en vivo

`src/lib/gym/live.ts` guarda en el dispositivo el entreno que está en curso (`tc-gym-live`). Se puede guardar a los 10
minutos (`MIN_MINUTES`), con la fecha en que empezó; uno que pasa de medianoche se guarda hasta 6 horas después. Al editar
uno ya guardado no se cambia la fecha. Son reglas de la app: la base no las comprueba.

## Rangos de Gym Zone

`src/lib/gym/ranks.ts` da el rango según la XP total (0, 500, 2000, 5000, 12 000 y 25 000). No se guarda ni se reinicia.
`rank-frame.tsx` dibuja el marco del pin; las animaciones están en `globals.css` (`.rank-frame`) y se apagan con
«reducir movimiento» y en el modo de rendimiento.

## Medallas

- Cada dos meses (enero-febrero, marzo-abril…) gana el mejor promedio del progreso del mes. `0029_medals.sql`: la app
  envía el porcentaje (`app_progress_report`) y la base cuenta los registros reales; hacen falta 20 (`medal_min`).
- El cron `medals` ejecuta `admin_int.medals_close()` cada día a las 13:20 UTC. Cierra el periodo al cuarto día del mes
  siguiente, una sola vez, y da la medalla y 7 días de Iglu Member. En empate gana quien hizo más cosas.
- `src/lib/medals.ts` y `src/components/iglu/medal.tsx`: envío, panel de Mi progreso, aviso y perfil. La imagen sale de
  `scripts/medal.py`.

## Sesiones realizadas y estado mental

- `sessions.log` (0028) guarda por día del mercado si la sesión se hizo y el sentimiento. Nulo hasta la primera marca.
- `src/lib/sessions/log.ts`: lista de sesiones realizadas y estado mental. Confiado vale 100, falta o exceso de confianza
  50 y miedo 0; el promedio es bueno desde 70, regular desde 40 y malo por debajo. Las sesiones borradas siguen contando.
- Sesiones muestra el total; Mi progreso y la imagen para compartir, solo el del mes. El área «Diario de trading» mide
  los días tradeados (`settings.trading.days`) contra el objetivo mensual o los días de mercado.

## Nota fijada y fondo de Social Hub

`settings.pinned` es lo que se ve junto al reloj de Inicio: un texto propio, o una tarea o nota por su id (si se borra,
la tarjeta vuelve a ser el «+»). `settings.socialBg` es el color liso de Social Hub: `ThemeSync` aplica el tema claro u
oscuro que le toca mientras se está en `/app/social`, y al salir vuelve el del usuario.

## Mascota (Mi pingüino)

- `src/lib/pet/life.ts`: reglas. El estado no se guarda: se recalcula día a día desde la adopción (`settings.pet.since`)
  con tareas, entrenos, días tradeados y páginas. Por eso es igual en todos los dispositivos. Con trading oculto, ese
  alimento no existe.
- `settings.pet.pages`: páginas por día. Las suma el lector de PDF (avances de hasta 5 páginas) o el usuario a mano.
  Los EPUB cuentan por tiempo de lectura.
- `src/lib/pet/scene.ts`: escena de three.js. Se carga con `dynamic(..., { ssr: false })` para no entrar en el Worker, y
  sólo dibuja cuando está en pantalla. Sin WebGL se muestra `public/models/pet/photo.webp`.
- `public/models/pet/*.bin`: un cuerpo por nivel. Se generan con `node scripts/build-pet.mjs`; el diseño es propio.

## Rankings

- `supabase/migrations/0019_rankings.sql`: `ranking_members` (quién participa, con apodo) y `ranking_entries` (una fila por
  persona, tabla y periodo). Nadie lee las entradas directamente: `ranking_board` devuelve sólo apodo, cifras y puesto.
- El puntaje se calcula en la base (`ranking_submit`), que además valida rangos y sólo acepta el periodo en curso.
- `src/lib/ranking/compute.ts`: cifras a partir de lo registrado. `liftOf` reconoce los seis ejercicios por su nombre.
- `src/lib/ranking/engine.tsx`: las envía cuando cambian, y sólo si la persona participa y ya sincronizó.
- Las cifras las anota cada usuario: no hay forma de verificarlas, y la pantalla lo dice.
- `settings.trading.results`: TP, SL o BE y profit en dólares de cada día.

## Discord

El bot vive en la app (`discord/`, `/api/discord`) y las tareas programadas en `worker.mjs`. Ver `docs/DISCORD.md`.

## Notificaciones push

Llegan con la app cerrada porque las envía el servidor, no el navegador.

- `supabase/migrations/0021_push_schedule.sql`: `pg_cron` llama cada minuto a la Edge Function `push`.
- `push_int.due` (0020) calcula qué toca: recordatorios, sesiones, notas, actividad y mensajes de Social Hub. Las horas se
  resuelven en la zona del usuario o del mercado. `push_claim` lo entrega una sola vez.
- `supabase/functions/push`: cifra y firma cada aviso (`webpush.ts`, sin librerías). Las claves se crean en la base la
  primera vez y sólo esa función las lee.
- `src/lib/notifications/push.ts` suscribe cada dispositivo; `public/sw.js` muestra el aviso.
- iPhone y iPad: sólo con la app añadida a la pantalla de inicio (iOS 16.4 o posterior).

## Nitidez de los PDF

`pdf-view.tsx` dibuja cada página con al menos los píxeles reales de la pantalla (el doble en monitores normales, más al
ampliar con dos dedos), en una medida exacta para que el navegador no la estire. El límite es el lienzo máximo de iOS.
`scripts/pdfjs-assets.mjs` copia antes de compilar las fuentes, los mapas de caracteres y los decodificadores de pdf.js a
`public/pdfjs`, que no se guarda en git.

## Tipos de usuario y panel de administrador

`app_roles` (0022) guarda Moderador, Co-Founder y Founder; sin fila, Usuario Penguin. Se lee para la insignia y solo cambia
con `app_set_role`, que exige ser Founder y deja registro en `admin_int.role_log`. El primer Founder se añade con SQL.
`/app/admin` usa `app_people`, que comprueba el tipo en la base y devuelve cantidades de los últimos 7 días, nunca
contenido, correos, pesos ni ganancias. Moderador es solo una insignia; moderar Social Hub depende de `social_staff`.

## Parte de arriba en iPhone

iOS 26 difumina unos 30 px por debajo de la barra de estado en las apps instaladas con `black-translucent`, y una página no
puede apagarlo. Por eso todo lo que toca el borde superior usa `--safe-top` (`globals.css`) y nunca
`env(safe-area-inset-top)` directamente. Las instalaciones nuevas usan el estilo `default`, sin difuminado.
