# Music Studio y Gym Zone

Dos módulos independientes dentro de Trading Companion. Usan la misma sesión, el mismo almacén
local (Zustand persistido) y la misma sincronización con Supabase que el resto de la app.

## Music Studio (`/app/music`)

### Búsqueda

- `GET /api/music/search?q=…&scope=music|all` llama a `search.list` (`type=video`,
  `videoEmbeddable=true`, `videoSyndicated=true` y, con `scope=music`, `videoCategoryId=10`) y luego
  a `videos.list` para obtener la duración y el estado. Sólo se devuelven vídeos públicos,
  procesados y embebibles: los que el reproductor puede reproducir fuera de YouTube.
- La clave `YOUTUBE_API_KEY` se envía como cabecera `x-goog-api-key` desde el servidor. Nunca llega
  al navegador ni aparece en URLs.
- Cuota: `search.list` cuesta 100 unidades. Por eso hay tres capas de protección:
  - el cliente espera 500 ms tras la última tecla (debounce) y exige 2 caracteres;
  - el cliente y el servidor guardan en memoria las búsquedas repetidas (servidor: 6 h);
  - un límite de 20 búsquedas por minuto e IP.
- Con Supabase activo, sólo los usuarios con sesión pueden buscar (`requireUserIfCloud`).

### Reproductor persistente

- `MusicHost` (`src/components/music/music-host.tsx`) se monta una vez en `src/app/app/layout.tsx`.
  El layout no se desmonta al navegar, así que la reproducción continúa entre páginas.
- Usa la YouTube IFrame Player API oficial con el host `youtube-nocookie.com`. El cargador y los
  tipos se comparten con ICT Knowledge (`src/lib/youtube-iframe.ts`).
- El iframe se crea una sola vez y nunca se mueve en el DOM (moverlo lo recargaría). Se coloca
  encima del hueco «Sonando ahora» en `/app/music` o del mini-reproductor en el resto de páginas.
- Políticas de YouTube: el reproductor se ve siempre mientras suena y mide al menos 200×200 px.
  Minimizar pausa la música. No se oculta el vídeo ni se extrae el audio.
- Controles: reproducir/pausar, anterior/siguiente, barra de progreso, volumen, silencio,
  aleatorio, repetir (cola o canción), cola editable y Media Session (teclas multimedia y pantalla
  de bloqueo).
- Si se reproduce un vídeo de ICT Knowledge, la música se pausa (y viceversa).

### Datos

| Colección (tabla) | Qué guarda | Sincroniza |
|---|---|---|
| `musicFavorites` (`music_favorites`) | Canciones favoritas; id estable por vídeo | Sí |
| `musicPlaylists` (`music_playlists`) | Nombre, descripción y canciones ordenadas | Sí |
| `musicHistory` (`music_history`) | Última reproducción y número de veces (máx. 200) | Sí |
| `tc-music-player` (localStorage) | Cola, posición, volumen, repetición | No (por dispositivo) |

## Gym Zone (`/app/gym`)

### Registro

Cada entrenamiento (`gymWorkouts`) guarda fecha, título, duración opcional, notas y ejercicios.
Cada ejercicio tiene nombre, grupo muscular, si es calistenia, series (repeticiones y peso
opcional), técnica/control del 1 al 5 y notas. El catálogo (`src/lib/gym/catalog.ts`) sugiere
ejercicios de Pecho, Espalda, Hombros, Bíceps, Tríceps, Piernas y Abdomen, más calistenia.

### Progresión (`src/lib/gym/progress.ts`)

Todo se calcula de forma determinista a partir de los registros, así que es igual en todos los
dispositivos.

| Acción | XP |
|---|---|
| Completar un entrenamiento (máx. 2 por día) | +50 |
| Registrar un ejercicio (máx. 12 por entrenamiento) | +10 |
| Técnica 4/5 o 5/5 en un ejercicio | +5 |
| Mejora personal con técnica ≥ 3/5 | +15 |
| Semana constante (2+ entrenamientos) | +40 |
| Semana sólida (3+ entrenamientos) | +20 extra |
| Objetivo cumplido | +100 |
| Logro desbloqueado | 25–250 |

- Niveles: pasar del nivel *n* al *n+1* cuesta `100 + 50·(n−1)` XP.
- Rangos: Bronce (0), Plata (600 XP), Oro (2.000), Diamante (5.000) y Élite (10.000). Cada rango
  exige además retos de constancia, técnica, variedad muscular, mejoras y objetivos.
- La constancia se mide por semanas, no por días seguidos: los descansos son parte del entreno.
- Seguridad: no hay récords de máximo (1RM). Las mejoras sólo cuentan con buena técnica. El
  formulario avisa si el peso sube más de un 10 % sobre el mejor registro.
- El peso corporal, la altura o la apariencia no intervienen nunca. Si el usuario los introduce,
  se guardan sólo en su dispositivo (`tc-gym-private`) y no se sincronizan.

### Datos

| Colección (tabla) | Qué guarda |
|---|---|
| `gymWorkouts` (`gym_workouts`) | Entrenamientos con sus ejercicios y series (jsonb) |
| `gymGoals` (`gym_goals`) | Objetivos personales y cuándo se cumplieron |
| `gymProfiles` (`gym_profiles`) | Perfil deportivo y qué celebraciones ya se mostraron |

## Supabase

Ejecuta `supabase/migrations/0003_music_gym.sql`. Es aditiva: crea seis tablas con RLS por usuario,
índices y Realtime, y no toca las tablas existentes. Mientras no exista, el motor de sincronización
deja esos cambios en cola y los sube cuando las tablas estén disponibles.
