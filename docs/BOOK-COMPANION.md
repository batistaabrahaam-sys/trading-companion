# Book Companion

Biblioteca digital dentro de Penguin Companion (`/app/books`). Usa la misma sesión, el mismo
almacén local (Zustand persistido) y la misma sincronización con Supabase que el resto de la app.

## Carga de libros

- La biblioteca empieza vacía. No hay libros de ejemplo ni contenido ficticio.
- El usuario sube sus propios archivos con «Agregar libro» (arrastrar o elegir, varios a la vez).
  La app no busca, no descarga y no enlaza libros de ninguna fuente externa.
- Formatos: PDF y EPUB, hasta 100 MB por archivo. Se comprueba la firma real del archivo
  (`%PDF-` o ZIP), no sólo la extensión. Se rechazan archivos vacíos, dañados, protegidos con
  contraseña y duplicados (mismo SHA-256).
- Al analizar el archivo se extraen, cuando existen:
  - título y autor (metadatos, luego el texto de las primeras páginas, luego el nombre del archivo);
  - índice (marcadores del PDF o navegación del EPUB; si no hay, se detectan los títulos
    «Capítulo N», «Parte N», «Chapter N» en el texto);
  - portada (primera página, o la segunda si la primera está en blanco o es una hoja añadida por un
    sitio de documentos);
  - el texto de cada página, para la búsqueda y el asistente.
- El usuario revisa y corrige título, autor, categoría, descripción y portada antes de guardar.
- Limpieza del texto: se quitan números de página, cabeceras repetidas y marcas de agua de sitios
  de descarga («Descargado por …», Studocu, Scribd). Esas líneas no se guardan ni se envían a la IA.
- PDF escaneados sin texto: se pueden leer, pero el asistente avisa de que no puede consultarlos.

## Almacenamiento y sincronización

- El archivo y su texto extraído se guardan en IndexedDB (`tc-books`) en el dispositivo.
- Los datos del libro (título, progreso, última página, favoritos, estado), los marcadores, los
  resaltados y las notas van en el almacén de la app y se sincronizan con las tablas `books`,
  `book_marks` y `book_notes`.
- Con sesión iniciada, el archivo se sube al bucket privado `books` de Supabase Storage en
  `<user_id>/<book_id>.pdf|epub` (máx. 50 MB). Otro dispositivo lo descarga la primera vez que se
  abre el libro y lo guarda en su IndexedDB.
- Si el archivo no está disponible (sin nube o más grande de 50 MB), el lector pide volver a
  elegirlo. Sólo acepta el mismo archivo (se compara el SHA-256).
- Migración: `supabase/migrations/0004_book_companion.sql`. Crea las tablas con RLS (cada usuario
  sólo ve sus filas), el bucket privado y las políticas de Storage por carpeta de usuario.

## Lector

- PDF: pdf.js con worker propio, una página a la vez ajustada al ancho, capa de texto para
  seleccionar, zoom, deslizar para pasar página en móvil.
- EPUB: epub.js paginado, tamaño de letra, temas, posición guardada como CFI.
- Índice, salto a página, marcador de página, resaltados (se ven sobre el texto), notas con la cita
  y el capítulo, modo sin distracciones y pantalla completa.
- Progreso: se guarda la página actual y la más lejana leída. El libro pasa a «Leyendo» al abrirlo y
  la app ofrece marcarlo como «Terminado» en la última página.
- Tiempo de lectura: sólo cuenta mientras la pestaña está visible y hubo actividad en los últimos
  2 minutos. Se guarda cada 30 s y al salir.

## Asistente de IA

- Ruta: `POST /api/books/chat`. La clave `ANTHROPIC_API_KEY` vive sólo en el servidor (en
  Cloudflare: Settings → Variables and Secrets, tipo Secret). Sin clave la ruta responde 503 y la
  interfaz lo explica. Con Supabase activo exige sesión.
- Recuperación en el navegador: el texto del libro se divide en pasajes y se ordenan con BM25.
  Se envían la página actual, sus vecinas, el texto seleccionado y los pasajes más relevantes.
  Para «Resumen del capítulo» y «Conceptos clave» sólo se envía el capítulo actual.
- Reglas del modelo:
  - responder sólo con los pasajes enviados;
  - citas literales cortas con su página;
  - decir claramente cuando algo no aparece en el libro;
  - separar «Lo que dice el libro» de «Explicación del asistente» y de los ejemplos;
  - no atribuir al autor ideas que no están en el texto; no dar señales de trading.
- El servidor verifica cada cita: si el texto citado no aparece en los pasajes enviados, se descarta.
  Una respuesta sin citas verificadas no puede marcarse como «encontrada».
- Las respuestas se pueden guardar como nota del libro.
