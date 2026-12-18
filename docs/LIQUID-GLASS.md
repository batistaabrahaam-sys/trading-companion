# Liquid Glass y Wallpaper Studio

Pantalla: Configuración → **Apariencia y Personalización** (`/app/settings/appearance`). Todos los
cambios se aplican al instante, se guardan en el dispositivo y, con cuenta, se sincronizan en
`profiles.settings`.

## A. Tema

| Modo | Valor guardado (`settings.theme`) | Material |
| --- | --- | --- |
| Oscuro | `carbon` (predeterminado), `midnight`, `ocean`, `forest`, `wine` | Cristal oscuro, reflejos azul hielo |
| Gris | `graphite` | Grafito, reflejos plateados |
| Claro | `light` | Gris muy claro (no blanco puro), texto oscuro |

El modo se expone como `data-mode` (`dark`, `gray` o `light`) en `<html>`. Los colores son variables
CSS centrales en `src/app/globals.css` (`--bg`, `--bg-2`, `--fg`, `--muted`, `--line`, `--glass-*`,
`--shadow-*`); no hay estilos por página. En Claro, las superposiciones `white/x` de Tailwind pasan a
tinta oscura (`--color-white`) y los colores de estado se oscurecen para mantener el contraste. Para
texto que debe ser blanco en cualquier modo (sobre fotos o portadas) se usa `text-snow`.

## B. Fondo de pantalla

- **Galería**: 20 imágenes originales en 8 categorías (Liquid Glass, Abstracto, Naturaleza, Espacio,
  Minimal, Oscuros, Arquitectura, Tecnología). Se generan con
  `python3 scripts/generate-wallpapers.py public/wallpapers` (numpy + Pillow). No hay fotos de
  terceros. Cada una tiene versión 2560×1440 y miniatura 480×270 en WebP. «Automático» usa el fondo
  de cada modo (`liquid-dark`, `liquid-graphite`, `liquid-pearl`).
- **Efectos**: los fondos CSS anteriores (Ambiente, Aurora, Malla, Nebulosa, Liso).
- **Tu imagen**: JPG, PNG o WebP de hasta 30 MB, desde la galería del móvil o el ordenador, o
  arrastrándola a la vista previa. Se orienta según su EXIF, se reduce a 2560 px y se guarda en WebP
  (JPEG si el navegador no codifica WebP).
- **Ajustes**: mostrar u ocultar, desenfoque, oscurecimiento, intensidad, posición horizontal y
  vertical, escala y ajuste (cubrir o contener).
- **Flujo**: los cambios se ven en la vista previa, que incluye una miniatura de la app en cristal. No
  se aplican hasta pulsar **Aplicar**. **Cancelar** descarta los cambios. **Eliminar mi foto** pide
  confirmación. **Restaurar predeterminado** aplica el fondo original.

### Dónde se guarda la imagen

| Dato | Dónde |
| --- | --- |
| Elección y ajustes | `settings.appearance` (sincronizado) |
| Tu imagen | IndexedDB `tc-wallpapers`, sólo en este dispositivo |
| Vista previa diminuta (~1 KB) | `localStorage` `tc-wp-lqip`, para pintarla antes de cargar la app |
| Copia en la nube | Bucket privado `wallpapers/<id de usuario>/wallpaper`, sólo si activas «Guardar mi foto en mi cuenta» |

La imagen nunca se sube automáticamente. Sin esa opción, otro dispositivo muestra el fondo
predeterminado. Las fotos guardadas con la versión anterior (`tc-bg-photo`) se pasan a IndexedDB al
abrir la app.

### Capa global

`WallpaperLayer` (`src/components/shell/wallpaper-layer.tsx`) es una única capa fija detrás de todas
las páginas de la app. Nunca queda por encima del contenido y no recibe clics. Tiene dos capas de
imagen para el fundido cruzado: la nueva imagen se decodifica antes de mostrarse.

## C. Liquid Glass

| Nivel | Clase | Uso |
| --- | --- | --- |
| Sutil | `glass glass-subtle` | Chips y bloques secundarios |
| Estándar | `glass` | Tarjetas y paneles |
| Premium | `glass glass-premium` | Barra lateral y secciones destacadas |
| Flotante | `glass glass-floating` (o `glass-strong`) | Modales, menús, dock, reproductor, avisos |

`GlassPanel` (alias `GlassCard`) acepta `level="subtle" | "standard" | "premium" | "floating"`.

El material combina relleno translúcido, desenfoque y saturación del fondo, un brillo especular, un
borde iluminado (blanco o azul hielo más un toque del acento) y una sombra ambiental. Los controles
modifican estas variables:

| Control | Variable |
| --- | --- |
| Desenfoque | `--card-blur` |
| Transparencia | `--card-alpha` |
| Reflejos | `--refl-k` |
| Sombras | `--shadow-k` |
| Iluminación | `--glow-k` |

Un cristal dentro de otro no vuelve a desenfocar.

Interacción:

- Al pasar el cursor, el borde se ilumina. Los enlaces y botones de cristal, y los elementos con
  `glass-lift`, además se elevan 2 px.
- Al pulsar, el elemento se hunde ligeramente.
- La selección muestra un halo del acento (`aria-pressed` o `data-selected`).
- El reflejo del cursor sólo funciona con ratón o trackpad. Lo controla un único listener pasivo,
  limitado a un fotograma.

## D. Animaciones

Hay transición de entrada de página, fundido del fondo, apertura y cierre de modales con escala y
opacidad, y contador animado del porcentaje mensual (`AnimatedCounter`). También se animan los
anillos de progreso y los esqueletos de carga.

- **Intensidad** (`--motion-k`) escala las duraciones y los desplazamientos.
- **Animaciones apagadas**, o «reducir movimiento» en el sistema, quita todo el movimiento.

## E. Acento

Opciones: Azul eléctrico, Azul hielo, Violeta, Verde, Plata, Cian, Naranja, Rosa, Oro, Turquesa, o un
color personalizado más un secundario opcional.

En Claro, los acentos muy claros se oscurecen automáticamente, y el texto sobre botones de acento
pasa a blanco.

## Rendimiento

Perfiles (`data-perf`):

- **Rendimiento**: desenfoque máximo de 10 px, sin brillo especular, grano ni animación del fondo.
- **Equilibrado** (predeterminado): baja el desenfoque a 16 px si detecta un equipo modesto (2 núcleos
  o menos, 2 GB de memoria o menos, o ahorro de datos).
- **Ultra**: hasta 64 px de desenfoque.

En pantallas de menos de 768 px el desenfoque se limita a 14 px (8 px en Rendimiento, 22 px en Ultra)
y las sombras se reducen.

Siempre:

- Sólo se animan `transform` y `opacity`, y no hay bucles `requestAnimationFrame` permanentes.
- No hay partículas ni vídeo.
- Las animaciones se pausan con la pestaña oculta (`data-hidden`).
- Las miniaturas se cargan en diferido (`loading="lazy"`).

## Sin parpadeo al cargar

`applyLook()` (`src/lib/appearance.ts`) aplica el tema, el acento, el cristal, el movimiento y el
fondo como atributos `data-*` y variables CSS en `<html>`. La misma función se serializa en el
script previo al pintado de `src/app/layout.tsx`, así que la recarga muestra el aspecto guardado
desde el primer fotograma.

## Supabase

Ejecuta `supabase/migrations/0006_wallpapers.sql` sólo si quieres la opción «Guardar mi foto en mi
cuenta». Crea el bucket privado `wallpapers` (10 MB, WebP, JPEG o PNG) con políticas para que cada
usuario sólo pueda leer y escribir su propia carpeta. Las preferencias no necesitan columnas nuevas.
Sin la migración, todo lo demás funciona y la opción muestra un aviso si falla la subida.
