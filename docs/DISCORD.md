# Discord de Penguin Companion

- `discord/content.mjs`: roles, canales, textos, comandos y moderación. Es lo que hay que editar para cambiar el servidor.
- `discord/setup.mjs`: construye o actualiza el servidor. Se puede repetir: no duplica ni borra nada.
- `discord/bot.mjs`: comandos, botones, casos de soporte, anuncios de versión y lectura del foro de prompts.
- `/api/discord` recibe a Discord, `/api/discord/cron` lo llama `worker.mjs` cada media hora, y
  `/api/discord/prompts` alimenta «Prompts del equipo» (`/app/prompts`).

## Puesta en marcha

1. En Discord, crea un servidor vacío. Activa el modo desarrollador (Ajustes, Avanzado) y copia el ID del servidor.
2. En https://discord.com/developers/applications crea la aplicación «Penguin Companion». Copia *Application ID* y *Public Key*.
3. En **Bot**: genera el token y activa **Message Content Intent**. Sin él, los prompts llegan sin texto.
4. Invita al bot (cambia `APPLICATION_ID`):
   `https://discord.com/oauth2/authorize?client_id=APPLICATION_ID&scope=bot+applications.commands&permissions=8`
5. En Cloudflare, Workers, `trading-companion`, Settings, Variables and Secrets, guarda `DISCORD_TOKEN` como **Secret**.
   `DISCORD_PUBLIC_KEY` y `DISCORD_GUILD_ID` son públicos: van en `wrangler.jsonc`.
6. Construye el servidor: `DISCORD_TOKEN=… DISCORD_GUILD_ID=… npm run discord:setup`.
7. En **General Information**, *Interactions Endpoint URL*: `https://trading-companion.penguinsnq.workers.dev/api/discord`.
8. Date el rol «Dirección» y deja el rol del bot por encima de los que asigna.

El token da control total del bot: no lo compartas ni lo subas al repositorio.

## Uso diario

- **Actualizaciones:** al publicar una versión, pon su id en `release` en los elementos nuevos de `src/lib/updates.ts`. El bot
  la anuncia una sola vez, en media hora como máximo.
- **Prompts:** publica en el foro `prompts` y ponle etiqueta (Urgente, Para después...). La app lo muestra al momento.
- **Quién publica prompts:** solo quien tiene el rol **Prompts** ve el foro, y ese rol no abre nada más (Dirección lo ve todo).
  Una tarea programada mira el foro cada hora y avisa a la sesión principal de Claude, que los hace y los publica. `discord/queue.mjs` le da la cola: solo escucha a esos roles.
- **Equipo:** ven los prompts las cuentas que estén en la tabla `app_team`.

`npm run discord:test` prueba todo contra un Discord simulado.
