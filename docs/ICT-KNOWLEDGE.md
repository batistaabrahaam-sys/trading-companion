# ICT Knowledge Engine

Módulo de aprendizaje dentro de Trading Companion: `/app/knowledge`.

| Ruta | Pantalla |
|---|---|
| `/app/knowledge` | Creadores, «Seguir viendo», añadir creador por URL, @usuario o ID |
| `/app/knowledge/c/[id]` | Perfil del canal y biblioteca completa: búsqueda, orden, filtros, categorías |
| `/app/knowledge/v/[videoId]?t=SEG` | Reproductor + Mis apuntes + Transcripción + AI Video Companion |

## Configuración

Todas las claves viven **sólo en el servidor** (Cloudflare → Workers → trading-companion →
Settings → Variables and Secrets, tipo *Secret*). Nunca se envían al navegador, a la extensión
ni al repositorio.

| Variable | Obligatoria | Uso |
|---|---|---|
| `YOUTUBE_API_KEY` | Sí | YouTube Data API v3 (Google Cloud → APIs → *YouTube Data API v3* → Credenciales → Clave de API). Se envía en la cabecera `x-goog-api-key`, nunca en la URL |
| `ANTHROPIC_API_KEY` | Para la IA | AI Video Companion (`/api/knowledge/chat`) |
| `AI_MODEL` | No | Modelo de la IA (por defecto `claude-opus-5-5`) |
| `YOUTUBE_API_BASE_URL` | No | Sólo pruebas: apunta la integración a un servidor simulado |

Sin `YOUTUBE_API_KEY` la interfaz lo indica y no muestra datos inventados. `GET /api/knowledge/status`
dice qué integraciones están activas.

**Cuota de YouTube** (10.000 unidades/día por defecto): importar un canal cuesta
`1 + 2 × páginas` unidades (50 vídeos por página). Un canal de 500 vídeos ≈ 21 unidades.

### Supabase (sincronización entre dispositivos)

Ejecuta `supabase/migrations/0002_ict_knowledge.sql` después de `0001_init.sql`. Crea, con RLS
por usuario y Realtime:

| Tabla | Contenido |
|---|---|
| `creators` | Canales registrados por el usuario |
| `video_states` | Progreso, visto, favorito, categorías corregidas (una fila por vídeo) |
| `video_notes` | Apuntes y marcadores con su minuto |
| `video_messages` | Preguntas y respuestas de la IA por vídeo |
| `video_transcripts` | Transcripciones importadas (JSON con segmentos y tiempos) |

Si la migración aún no se ha ejecutado, el motor de sincronización omite esas tablas y guarda
los cambios en cola; se suben solos cuando existan. Con Supabase activo, todas las rutas
`/api/knowledge/*` exigen sesión iniciada.

## Biblioteca

- Perfil desde `channels.list` (foto, nombre, @usuario, descripción, suscriptores si son públicos,
  número de vídeos, banner original, enlace al canal).
- Vídeos desde la lista de subidas del canal (`playlistItems.list`) recorriendo **todas** las
  páginas, y detalles con `videos.list` (título y descripción originales, miniatura, duración,
  fecha). Privados, eliminados o sin procesar se omiten y se cuentan.
- La paginación la hace el navegador, página a página, guardando cada página en IndexedDB: una
  importación larga sobrevive a una recarga y no supera los límites del Worker.
- «Actualizar biblioteca» vuelve a leer todas las páginas (sin caché) y detecta vídeos nuevos.
- Categorías ICT automáticas por título y descripción (`src/lib/knowledge/categories.ts`); el
  usuario puede corregirlas por vídeo. Los títulos originales nunca se modifican.

## Transcripciones

YouTube sólo permite descargar subtítulos por API (`captions.download`) al **propietario** del
canal con OAuth; extraerlos de otra forma incumple sus términos. Por eso la transcripción se
**importa**:

1. En YouTube, debajo del vídeo: «…más» → «Mostrar transcripción».
2. Copiar el panel (con los minutos) y pegarlo en «Importar transcripción», o subir un `.srt`/`.vtt`.

Después todo es automático: se valida (orden de tiempos, que no supere la duración del vídeo),
se divide en fragmentos de ~1 minuto, se indexa (BM25 con sinónimos ICT) y se guarda en el
dispositivo y en `video_transcripts`. Se procesa una vez por transcripción.

Si un vídeo no tiene transcripción, la pantalla lo dice y la IA **no** afirma nada sobre lo que dice
el creador: sólo da explicaciones generales, marcadas como externas al vídeo.

Para el propietario del canal se puede añadir el proveedor oficial (`youtube-official`, ya previsto
en `TranscriptSource`) con OAuth y `captions.download`.

## AI Video Companion

1. El navegador elige los fragmentos relevantes de la transcripción (o la envía entera si es
   corta; en preguntas como «esta parte» añade la ventana del minuto actual).
2. `/api/knowledge/chat` envía al modelo el título, el minuto actual y esos fragmentos con sus
   marcas de tiempo, y pide una respuesta estructurada:
   - **Lo que explica el creador** con referencias `start_sec` + cita literal.
   - **Explicación sencilla (IA)**.
   - **Información adicional (fuera del vídeo)**, sólo si se pide.
3. El servidor **verifica** cada referencia: la cita debe aparecer en un fragmento enviado (o el
   minuto caer dentro de uno). Las que no, se descartan; sin transcripción se fuerza
   `no_transcript` y se borra cualquier afirmación sobre el creador.
4. Cada referencia muestra «IR AL MINUTO mm:ss», que mueve el reproductor. Los mm:ss del texto
   también son clicables.

## Reproductor

Reproductor oficial de YouTube (IFrame Player API, `youtube-nocookie.com`). Los vídeos nunca se
descargan ni se alojan. Controles nativos (play/pausa, volumen, progreso, pantalla completa) más
velocidad, «Abrir en YouTube» y reanudación donde se dejó (el progreso se guarda cada 15 s, al
pausar, al salir y al terminar; «visto» al 90 %).

## Añadir creadores

«Añadir creador» acepta `https://www.youtube.com/@canal`, `@canal`, `/channel/UC…` o el ID `UC…`.
Antes de guardar se consulta la API y se muestra el perfil real; si el canal no existe no se crea
nada. Cada creador tiene su propia biblioteca, búsqueda, categorías, reproductor, apuntes e IA.

## Código

| Ruta | Qué hace |
|---|---|
| `src/lib/knowledge/youtube.ts` | Cliente de la YouTube Data API (sólo servidor) |
| `src/app/api/knowledge/*` | `status`, `channel`, `videos`, `chat` |
| `src/lib/knowledge/library.ts` | Importación paginada + caché IndexedDB |
| `src/lib/knowledge/transcript.ts` | Parser (panel de YouTube, SRT, VTT) y fragmentación |
| `src/lib/knowledge/rag.ts` | Índice BM25 y selección de fragmentos |
| `src/lib/knowledge/transcripts.ts` | Guardado local + Supabase |
| `src/components/modules/knowledge/*` | Pantallas, reproductor, apuntes, transcripción, IA |
