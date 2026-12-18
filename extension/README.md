# Penguin Companion · Floating AI (extensión de Chrome)

Asistente flotante de Penguin Companion dentro de TradingView. Manifest V3, sin dependencias ni
paso de compilación: la carpeta `extension/` se carga tal cual en Chrome (también en ChromeOS).

## Qué hace

- Burbuja con una corona morada en TradingView. Al pulsarla se abre una ventana de 340×430 px.
- La ventana se puede arrastrar desde la cabecera, minimizar (vuelve a ser burbuja, también con
  `Esc`) y cerrar (se oculta del todo). La posición se guarda.
- Accesos rápidos: **Analizar gráfico**, **Estrategia**, **Conceptos** y **Mi plan**.
- Adjuntar captura: «Capturar esta pestaña», «Elegir imagen…» o pegar con `Ctrl+V`.
- Mostrar u ocultar: el icono de la extensión en la barra de Chrome o `Alt+Shift+K`.

La interfaz vive en un Shadow DOM con estilos propios. Fuera de la burbuja y la ventana no recibe
clics, y las teclas o la rueda del ratón usadas dentro del asistente no llegan a los atajos de
TradingView.

## Cómo se conecta con la IA

```
TradingView (content.js) ─► background.js ─► POST /api/ai  { client: "extension", messages, images, snapshot }
                                             GET  /api/ai  → { configured, authRequired, signedIn }
Penguin Companion (bridge.js) ─► background.js   (copia del resumen que usa el AI Companion de la app)
```

- **Un solo backend.** Las peticiones van al `/api/ai` existente. La clave `ANTHROPIC_API_KEY`
  vive sólo en el servidor y la extensión no la contiene.
- **Sesión.** Si Penguin Companion usa Supabase, la extensión envía las cookies de tu sesión
  (`credentials: "include"`). Inicia sesión en la app en el mismo Chrome.
- **Tus datos.** La IA de la app recibe un resumen (tareas, reglas, notas, sesiones…) generado en
  el navegador. Cuando abres Penguin Companion con la extensión instalada, `bridge.js` pide ese
  mismo resumen a la app y lo guarda en `chrome.storage.local`. El asistente indica cuándo se copió.
  Puedes borrarlo en las opciones.
- **Sólo lectura.** Con `client: "extension"` el servidor ofrece a la IA únicamente las
  herramientas de consulta. Crear tareas o notas se sigue haciendo en la app.

## Capturas

Nada se captura ni se envía sin una acción tuya:

1. Pulsa «Analizar gráfico» o el botón de la cámara.
2. Si abriste el asistente con el icono de la barra o con `Alt+Shift+K`, Chrome ya autorizó esa
   pestaña (`activeTab`). Si no, Chrome muestra su diálogo para compartir la pestaña y tienes que
   aceptarlo.
3. El asistente se oculta durante la captura. Verás una miniatura con «Quitar».
4. La imagen sólo se envía cuando pulsas **Enviar**. Se reduce a 1600 px de ancho como máximo, en
   JPEG, y no se guarda en el historial.

## Permisos

| Permiso | Para qué |
|---|---|
| `https://*.tradingview.com/*` | Mostrar el asistente en TradingView |
| `https://trading-companion.penguinsnq.workers.dev/*`, `http://localhost/*` | Hablar con `/api/ai` y copiar el resumen de la app |
| `storage` | Posición, historial del chat (últimos 30 mensajes, sin imágenes) y resumen |
| `activeTab` | Capturar la pestaña tras pulsar el icono o el atajo |
| `scripting` | Activar el puente en otra URL de Penguin Companion si la cambias en las opciones |
| `https://*/*` (opcional) | Sólo si configuras otra URL; Chrome la pide en ese momento |

## Instalar (modo desarrollador)

1. Descarga el repositorio (Code → Download ZIP) y descomprímelo.
2. Abre `chrome://extensions` y activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta `extension`.
4. Abre Penguin Companion una vez para que la extensión copie tus datos.
5. Abre un gráfico de TradingView: verás la burbuja abajo a la derecha.

Tras actualizar los archivos, pulsa ↻ en la tarjeta de la extensión y recarga TradingView.

## Requisitos del servidor

- `ANTHROPIC_API_KEY` configurada en el servidor (Cloudflare → Workers → Settings → Variables and
  Secrets). Sin ella, el asistente muestra «IA no configurada en el servidor».
- **Seguridad:** si Supabase no está configurado, `/api/ai` no exige sesión. Cualquiera que conozca
  la URL podría gastar tu clave. Configura Supabase antes de añadir la clave en un despliegue
  público.

## Archivos

| Archivo | Función |
|---|---|
| `manifest.json` | Manifest V3 |
| `background.js` | Service worker: estado, chat, captura, almacenamiento del resumen |
| `content.js` / `content.css` | Interfaz flotante en TradingView (Shadow DOM) |
| `bridge.js` | Copia el resumen desde la app de Penguin Companion |
| `options.html` / `options.js` / `options.css` | Estado de la conexión, URL del servidor, restablecer posición |
| `icons/` | Corona (`crown.svg`) y PNG de 16, 32, 48 y 128 px |
