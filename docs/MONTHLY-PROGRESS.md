# Mi progreso mensual y personalización

## Progreso por meses (`/app/progress`)

Cada mes se mide por separado y tiene su propio historial. Nada se guarda como resultado: el
progreso de cualquier mes se recalcula a partir de los mismos datos, así que es igual en PC y móvil
(`src/lib/progress/monthly.ts`).

| Área | Cómo se mide |
|---|---|
| Tareas | Completadas sobre las que tocaban: recurrentes por cada día transcurrido desde su creación, puntuales completadas en el mes y puntuales con fecha del mes aún abiertas. Las suspendidas no cuentan. |
| Objetivos diarios | Objetivos cumplidos sobre los que pusiste en el mes. |
| Gym | Días entrenados frente a tu meta semanal (3 por defecto). El pin del área es el pin mensual de Gym Zone. |
| Lectura | Días con al menos 1 minuto de lectura medida en Book Companion frente a tu meta semanal (4 por defecto). |
| Diario de trading | Días con recap frente a los días de mercado del mes (según tus sesiones; lunes a viernes si no hay). |

- Un área sólo cuenta cuando hay algo que medir: si un mes no tienes tareas, o todavía no usabas
  Gym, Lectura o el Diario, el área aparece como «No cuenta este mes» y no baja la media.
- El porcentaje del mes es la media de las áreas que cuentan.
- Pines por porcentaje (área y total): Bronce 25 %, Plata 45 %, Oro 65 %, Platino 80 %,
  Diamante 90 % y Élite 97 %.
- El mes en curso puede subir de pin hasta su último día. Los meses cerrados quedan en «Tu colección
  de pines» con el pin total y los pines de cada área.
- En «Qué cuenta en tu progreso» puedes activar o desactivar áreas y cambiar las metas semanales de
  gym y lectura. Se sincroniza con `profiles.settings`.

El Inicio muestra arriba al centro el porcentaje y el pin del mes, junto al saludo y la regla del
día. Las acciones rápidas y el checklist pre-sesión salieron del Inicio; toda la navegación sigue en
la barra lateral y en el dock móvil.

### Estados de las tareas

Cada tarea está En progreso, Hecho o Suspendido. «Suspendido» pausa la tarea: sigue visible
(atenuada) para poder reanudarla, pero no cuenta en el día ni en el progreso. En las tareas
recurrentes, «Hecho» se marca por día.

## Personalización (Configuración → Apariencia)

- Temas: Carbón, Midnight, Grafito, Océano, Bosque y Vino.
- Acento: cinco colores base, seis extra y un selector libre, más un color secundario opcional.
- Fondo: Ambiente, Aurora, Malla, Nebulosa, Liso o tu propia foto (con control de oscurecido), y
  cuadrícula y grano activables.
- Tarjetas: Cristal, Esmerilado, Sólido o Contorno; opacidad, desenfoque, redondeo de esquinas y
  brillo del acento.
- Tamaño del texto de 14 a 18 px.

Todo se aplica con atributos `data-*` y variables CSS en `<html>` (`applyAppearance` en
`src/lib/appearance.ts`) y un script previo al pintado en `src/app/layout.tsx`, así que no hay
parpadeo al recargar. Los ajustes se sincronizan con tu cuenta. La foto de fondo se reduce a
1920 px en JPEG y se guarda sólo en el dispositivo (`localStorage`, clave `tc-bg-photo`); nunca se
sube a la nube.

## Supabase

Ejecuta `supabase/migrations/0005_monthly_progress.sql`. Es aditiva:

- `tasks.status` (`active` o `suspended`) para el estado Suspendido.
- `books.reading_log` (jsonb) con los segundos de lectura por día.

Mientras no exista, el motor de sincronización omite esas columnas y sigue sincronizando el resto;
los datos nuevos quedan en el dispositivo hasta que ejecutes la migración.
