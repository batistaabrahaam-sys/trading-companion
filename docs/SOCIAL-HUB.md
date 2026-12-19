# Social Hub

Red social para traders dentro de Penguin Companion (`/app/social`). Se apoya en Supabase
(Postgres, Auth, Realtime y Storage) y, para las salas de voz, en LiveKit. No sustituye a ningún
módulo existente: el resto de la app sigue funcionando igual, en modo local o con la nube.

Sin Supabase configurado, Social Hub muestra qué falta y no enseña datos inventados. Sin LiveKit,
las salas de voz muestran qué falta y no simulan llamadas.

## Secciones

| Ruta | Qué hace |
|---|---|
| `/app/social` | Home: feed Following y Discover, publicaciones con texto, imágenes, enlaces y encuestas |
| `/app/social/moments` | Moments: historias de 24 horas con reacciones y respuestas por mensaje |
| `/app/social/explore` | Personas, temas y tendencias |
| `/app/social/messages` | Messenger: chats privados y grupos en tiempo real, solicitudes de mensaje |
| `/app/social/communities` | Comunidades con canales, roles y permisos, eventos y miembros |
| `/app/social/live` | Live Rooms: salas de voz en directo o programadas |
| `/app/social/knowledge` | Guías, recursos y preguntas conectados por un mapa de conceptos |
| `/app/social/challenges` | Retos de constancia con check-in diario, puntos e insignias |
| `/app/social/profile` | Perfil, insignias, comunidades y destacados |
| `/app/social/notifications` | Centro de notificaciones |
| `/app/social/settings` | Privacidad, mensajes, bloqueos y preferencias de notificaciones |
| `/app/social/moderation` | Solo el equipo: denuncias pendientes e historial de decisiones |

Una sección aparece en la navegación solo cuando su página existe (`src/lib/social/nav.ts`).

## Arquitectura

- **La base de datos decide.** Cada regla vive en Postgres: políticas RLS con
  `(select auth.uid())`, permisos de columna, disparadores `BEFORE` que fuerzan el autor y validan
  límites, disparadores `AFTER` que mantienen contadores y avisan, y funciones `security definer`
  para lo que necesita ver más de lo que ve el usuario. El cliente nunca es la única defensa.
- **Funciones internas** en el esquema `social_int` (visibilidad, bloqueos, límites, avisos). Las
  que no usan las políticas tienen `revoke` para `public`, `anon` y `authenticated`.
- **Cliente**: TanStack Query por sección (`src/lib/social/*.ts`), con paginación por cursor o por
  desplazamiento, estados de carga, vacío y error en cada vista, y skeletons.
- **Tiempo real selectivo**: canales privados de Supabase Realtime (`realtime.send`) por tema y
  solo mientras la vista está abierta, con limpieza al salir:
  `user:<id>` (avisos y contadores), `conv:<id>` (Messenger), `channel:<id>` (canales de
  comunidad) y `live:<id>` (salas de voz). Cada tema tiene su política de lectura.
- **Storage**: bucket privado `social` (50 MB, imágenes y vídeo). Los archivos se sirven con URLs
  firmadas y las rutas incluyen el id del autor, que las políticas comprueban.
- **Rendimiento**: carga diferida de lo pesado (mapa de conceptos, cliente WebRTC de LiveKit solo al
  entrar en una sala), una sola caché de consultas para toda la visita, índices para cada consulta
  de lista y búsqueda de texto con `tsvector` en español.

## Seguridad y protección

- **Edad**: hace falta tener 14 años o más (LOPDGDD, art. 7). La fecha de nacimiento no se guarda;
  solo la fecha en que la cuenta pasa a ser adulta. Las cuentas de 14 a 17 años son **protegidas**:
  perfil privado, mensajes solo con contactos mutuos, no aparecen en clasificaciones públicas ni en
  la lista de participantes de las salas, solo pueden escuchar en Live Rooms y no se las puede
  invitar a hablar.
- **Antiestafa**: el texto de publicaciones, comentarios, mensajes, guías y salas se analiza en la
  base de datos (`social_int.content_flags`): promesas de rentabilidad, señales de pago, contacto
  externo (WhatsApp, Telegram) y direcciones de criptomonedas. El contenido marcado se muestra con
  un aviso. Los retos no pueden hablar de dinero ni de resultados.
- **Antisuplantación**: nombres de usuario reservados (admin, soporte, oficial, staff, verificado…).
- **Cuentas nuevas** (menos de 24 horas): límites a enlaces, a mensajes a desconocidos y a crear
  retos o salas.
- **Antispam**: límites por usuario y tiempo en publicaciones, comentarios, mensajes, Moments,
  comunidades, guías, respuestas, retos, salas, seguimientos y denuncias, además de rechazo de
  duplicados.
- **Bloquear y silenciar**: quien bloquea deja de ver y de ser visto, y no recibe mensajes ni avisos.
- **Denuncias**: cualquier contenido o perfil se puede denunciar. Con tres personas distintas, el
  contenido se oculta solo a la espera de revisión.
- **Moderación** (migración 0013): el equipo (`social_staff`) ve una cola ordenada por urgencia
  (primero seguridad de menores, después estafas y suplantación, después número de denuncias) y
  puede descartar, ocultar, restaurar, suspender (1, 7, 30 o 365 días) y retirar suspensiones.
  Cada decisión queda en `social_moderation_log` con quién, qué, por qué y cuántas denuncias
  resolvió, y se puede deshacer desde el historial. La persona afectada recibe un aviso sin el
  nombre de quien decide. Una cuenta suspendida puede leer pero no escribir, y lo ve en un aviso.
- **Claves**: las únicas variables públicas son la URL y la clave anónima de Supabase. Las claves de
  LiveKit solo existen en el servidor.

## Live Rooms (LiveKit)

- La base de datos (migración 0012) decide quién puede entrar, hablar o moderar. La ruta
  `POST /api/social/live/token` llama a `social_live_token_grant` **con la sesión del propio
  usuario** y solo firma un permiso de LiveKit para participantes activos de una sala en directo:
  audio de micrófono únicamente, sin datos, y oculto si la cuenta está protegida. El permiso sirve
  10 minutos para conectar; LiveKit lo renueva a quien sigue conectado.
- `POST /api/social/live/moderate` aplica primero el cambio en la base de datos (invitar a hablar,
  pasar a oyente, sacar de la sala, terminar) y después en LiveKit.
- `POST /api/social/live/leave` permite salir al cerrar la página (`sendBeacon`).
- Presencia: la app envía un ping cada 45 segundos. Quien deja de enviarlo sale a los 2 minutos; si
  el anfitrión falta 5 minutos, la sala termina.
- El micrófono siempre empieza apagado. Las salas no se graban.

## Puesta en marcha

1. Crea un proyecto en Supabase y aplica **en orden** todas las migraciones de
   `supabase/migrations` (de `0001` a `0013`) con el editor SQL o `supabase db push`.
2. En Cloudflare (Settings → Variables and Secrets), como variables de compilación:
   `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Vuelve a desplegar.
3. Opcional, para las salas de voz: crea un proyecto en LiveKit Cloud (o tu propio servidor) y añade
   como **secretos del servidor** `LIVEKIT_URL` (`wss://…`), `LIVEKIT_API_KEY` y
   `LIVEKIT_API_SECRET`. Nunca con el prefijo `NEXT_PUBLIC_`.
4. Para nombrar al equipo de moderación, en el editor SQL de Supabase:

   ```sql
   insert into public.social_staff (user_id, role)
   select id, 'admin' from auth.users where email = 'persona@ejemplo.com';
   ```

   Para retirarlo: `delete from public.social_staff where user_id = '…';`

## Migraciones y marcha atrás

Cada migración de Social Hub tiene su script inverso en `supabase/rollbacks` (`0007` a `0013`).
Se aplican en orden inverso: primero el de la última migración. Los scripts se han probado
aplicando, deshaciendo y volviendo a aplicar cada migración con las pruebas de por medio.

| Migración | Contenido |
|---|---|
| `0007_social_core` | Perfiles, edad, seguimientos, bloqueos, silencios, denuncias, avisos, equipo |
| `0008_social_feed` | Publicaciones, comentarios, me gusta, guardados, encuestas, Moments, Storage |
| `0009_social_messenger` | Conversaciones, grupos, solicitudes, mensajes, lecturas |
| `0010_social_communities` | Comunidades, roles y permisos, canales, eventos, colecciones |
| `0011_social_knowledge_challenges` | Knowledge, mapa de conceptos, retos, check-ins, insignias |
| `0012_social_live` | Salas de voz, participantes, presencia, permisos de LiveKit |
| `0013_social_moderation` | Cola y acciones de moderación, registro, puesto propio en clasificaciones |

## Pruebas

Las pruebas se ejecutan contra un Supabase local (CLI de Supabase en Docker) y un servidor LiveKit
local en modo desarrollo, con usuarios de prueba creados por la propia prueba:

- Reglas de base de datos por fase: permisos, límites, visibilidad, menores, denuncias,
  contadores, tiempo real y marcha atrás de cada migración.
- Interfaz con Playwright en escritorio y móvil (sin desbordes horizontales); todas las rutas se
  comprueban además en tema oscuro y claro.
- Live Rooms con audio WebRTC real (micrófono simulado de Chromium): conexión, permisos de
  publicación comprobados en el servidor de LiveKit, detección de quién habla, invitar a hablar,
  pasar a oyente, sacar de la sala, menores ocultos y salida al cerrar la página.
- Estado sin LiveKit y sin Supabase: cada pantalla dice qué falta.
