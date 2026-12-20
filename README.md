# Penguin Companion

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
un bucle de herramientas con el modelo configurado (`AI_MODEL`). Lecturas (`get_tasks`, `get_rules`, `get_notes`,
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

## Music Studio

`/app/music`: busca canciones, artistas, géneros o títulos con la YouTube Data API v3 (la misma
`YOUTUBE_API_KEY`, sólo en el servidor) y escúchalas con el reproductor oficial de YouTube.
Favoritos, playlists, historial y cola. La música sigue sonando mientras navegas por la app.
No se descarga ni se extrae audio.

## Gym Zone

`/app/gym`: registro de entrenamientos sin campos obligatorios (series, repeticiones, peso, técnica y
cardio), mapa muscular, estadísticas, objetivos, XP, niveles, logros y un pin nuevo cada mes
(Bronce, Plata, Oro, Platino, Diamante, Élite) que se guarda en tu colección. El progreso premia la
constancia, la técnica y la mejora gradual; nunca usa el peso corporal, la altura ni la apariencia.

Con Supabase, ejecuta también `supabase/migrations/0003_music_gym.sql` para sincronizar ambos
módulos. Sin esa migración todo funciona en el dispositivo y se sube cuando las tablas existan.

Detalles: [`docs/MUSIC-GYM.md`](docs/MUSIC-GYM.md).

## Book Companion

`/app/books`: tu biblioteca personal de libros de trading. La biblioteca empieza vacía: tú subes tus
propios PDF o EPUB con «Agregar libro». La app no busca ni descarga libros de Internet.

- Lector de PDF (pdf.js) y EPUB (epub.js) con índice, zoom o tamaño de letra, tema oscuro, sepia o
  claro, modo sin distracciones y pantalla completa. Guarda la última página automáticamente.
- Marcadores, resaltados y notas ligados a la página. Vista «Mis notas» y estadísticas de lectura.
- Asistente de IA (`/api/books/chat`, `ANTHROPIC_API_KEY` sólo en el servidor): responde con
  pasajes reales del libro, cita la página y separa lo que dice el libro de su propia explicación.

Con Supabase, ejecuta también `supabase/migrations/0004_book_companion.sql`. Crea las tablas y el
bucket privado `books` para que tus archivos se sincronicen entre PC y móvil. Sin esa migración los
libros se guardan en el dispositivo.

Detalles: [`docs/BOOK-COMPANION.md`](docs/BOOK-COMPANION.md).

## Mi progreso (mensual)

`/app/progress`: cada mes tiene su propio progreso, su historial y sus pines. Mide Tareas, Objetivos
diarios, Gym, Lectura y Diario de trading con tus datos reales. El pin del mes (y el del área
Tareas) sale de las tareas completadas en el mes: 3 Bronce, 5 Plata, 7 Oro, 10 Diamante. Las demás
áreas dan pin por porcentaje (Bronce 25 %, Plata 45 %, Oro 65 %, Platino 80 %, Diamante 90 %,
Élite 97 %). El Inicio muestra el porcentaje del mes arriba al centro. Las tareas tienen tres
estados (En progreso, Hecho y Suspendido), un contador para las que hay que hacer varias veces
(campo «Veces»: la tarea se completa al llegar a la meta; en las recurrentes, cada día) y
observaciones.

Con Supabase, ejecuta también `supabase/migrations/0005_monthly_progress.sql` (estado de las tareas
y minutos de lectura por día) y `0014_task_counter_notes.sql` (contador y observaciones de las
tareas). Sin ellas la app sigue sincronizando el resto.

## Apariencia y Personalización (Liquid Glass)

Configuración → Apariencia y Personalización (`/app/settings/appearance`):

- Tema Oscuro (con tonos Carbón, Midnight, Océano, Bosque y Vino), Gris o Claro. Cambia al instante,
  se guarda y se aplica antes del primer pintado, sin parpadeo.
- Fondo de pantalla: galería de 20 fondos originales en 8 categorías, tu propia imagen (JPG, PNG o
  WebP desde el móvil o el ordenador) con vista previa, Aplicar, Cancelar, Eliminar y Restaurar, y
  ajustes de desenfoque, oscurecimiento, intensidad, posición, escala y ajuste.
- Liquid Glass en cuatro niveles (sutil, estándar, premium y flotante), con controles de desenfoque,
  transparencia, reflejos, sombras e iluminación.
- Animaciones, intensidad, transiciones de página, efectos al pasar el cursor y reflejo del cursor.
- Color de acento, incluidos Azul eléctrico, Azul hielo, Violeta, Verde, Plata y uno personalizado.
- Perfil de rendimiento: Rendimiento, Equilibrado (predeterminado) o Ultra.
- Restaurar todos los ajustes visuales, con confirmación.

Tu foto se guarda sólo en el dispositivo. Sólo se sube a tu almacenamiento privado si activas
«Guardar mi foto en mi cuenta» (requiere la migración `0006_wallpapers.sql`).

Detalles: [`docs/LIQUID-GLASS.md`](docs/LIQUID-GLASS.md).

## Social Hub

Red social para traders (`/app/social`): feed y Moments, Explore, Messenger, comunidades con
canales y eventos, salas de voz en directo, Knowledge con mapa de conceptos, retos, perfiles,
notificaciones y moderación. Necesita Supabase con las migraciones `0007` a `0013` aplicadas; sin
él, la sección explica qué falta. Las salas de voz usan LiveKit (`LIVEKIT_URL`,
`LIVEKIT_API_KEY` y `LIVEKIT_API_SECRET`, solo en el servidor).

Protección de menores (14+), antiestafa, antispam, bloqueos, denuncias y moderación con registro
de decisiones. Cada migración tiene su marcha atrás en `supabase/rollbacks`.

Detalles, puesta en marcha y cómo nombrar al equipo de moderación:
[`docs/SOCIAL-HUB.md`](docs/SOCIAL-HUB.md).
