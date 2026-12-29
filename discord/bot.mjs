/**
 * The bot. It lives inside the app: Discord calls /api/discord for every command and button, and Cloudflare calls
 * /api/discord/cron every half hour, so nothing else has to stay running.
 */
import { APP_URL, BLUE, CHECKLIST, SECTIONS, plain } from "./content.mjs";

const EPHEMERAL = 64;
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const reply = (data, hidden = true) => json({ type: 4, data: { ...(hidden ? { flags: EPHEMERAL } : {}), allowed_mentions: { parse: [] }, ...data } });
const card = (title, description, extra = {}) => ({ embeds: [{ title, description, color: BLUE, ...extra }] });
const appButton = (path = "/app") => [{ type: 1, components: [{ type: 2, style: 5, label: "Abrir en la app", url: APP_URL + path }] }];
const unhex = (s) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

export async function verify(req, body, publicKey) {
  const sig = req.headers.get("x-signature-ed25519");
  const ts = req.headers.get("x-signature-timestamp");
  if (!sig || !ts || !/^[0-9a-f]{128}$/i.test(sig)) return false;
  const key = await crypto.subtle.importKey("raw", unhex(publicKey), { name: "Ed25519" }, false, ["verify"]);
  return crypto.subtle.verify({ name: "Ed25519" }, key, unhex(sig), new TextEncoder().encode(ts + body));
}

const MARKETS = [
  ["Asia (Tokio)", "Asia/Tokyo", 9, 0],
  ["Londres", "Europe/London", 8, 0],
  ["Nueva York", "America/New_York", 9, 30],
];
const local = (date, timeZone) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", weekday: "short", hour: "numeric", minute: "numeric" }).formatToParts(date).map((p) => [p.type, p.value]));

/** Next weekday opening as unix seconds. Steps by minutes in the market's own clock, so daylight saving is right. */
export function nextOpen(timeZone, h, m, now = new Date()) {
  let t = Math.floor(now.getTime() / 60_000) * 60_000 + 60_000;
  for (let i = 0; i < 30; i++) {
    const p = local(new Date(t), timeZone);
    const minutes = (h * 60 + m - (Number(p.hour) * 60 + Number(p.minute)) + 1440) % 1440;
    const at = local(new Date(t + minutes * 60_000), timeZone);
    if (minutes === 0 && !["Sat", "Sun"].includes(p.weekday)) return t / 1000;
    // land on the opening minute, or move past a weekend one
    t += minutes === 0 ? 60_000 : Number(at.hour) === h && Number(at.minute) === m ? minutes * 60_000 : Math.max(1, minutes - 90) * 60_000;
  }
  throw new Error("no opening found");
}

const COMMANDS = {
  app: () => reply({ ...card("Penguin Companion", "Sesiones, tareas, reglas, recaps y progreso en un solo lugar."), components: appButton() }),
  guia: (o) => {
    const s = SECTIONS[o.seccion];
    return s ? reply({ ...card(s[0], s[1]), components: appButton(s[2]) }) : reply({ content: "No conozco esa sección." });
  },
  sesiones: () => {
    const rows = MARKETS.map(([name, tz, h, m]) => [name, nextOpen(tz, h, m)]).sort((a, b) => a[1] - b[1]);
    return reply(card("Próximas aperturas", rows.map(([n, t]) => `**${n}**\n<t:${t}:F>, <t:${t}:R>`).join("\n\n"), { footer: { text: "En tu hora. No tiene en cuenta los festivos de cada mercado." } }));
  },
  checklist: () => reply({ ...card("Antes de operar", CHECKLIST.map((x) => `• ${x}`).join("\n")), components: appButton("/app/sessions") }),
  ayuda: () => reply(card("Qué puedo hacer", "`/app` abre la aplicación\n`/guia` explica una sección\n`/sesiones` muestra las próximas aperturas en tu hora\n`/checklist` repasa lo básico antes de operar\n\nPara hablar con el equipo, abre un caso en el canal soporte-técnico.")),
};

const isStaff = (i) => (BigInt(i.member?.permissions ?? 0) & ((1n << 13n) | (1n << 3n) | (1n << 34n))) !== 0n;

/** Answers "thinking…" at once and edits the answer when the work ends (Discord allows 3 seconds). */
function later(i, api, ctx, work) {
  const done = (data) => api("PATCH", `/webhooks/${i.application_id}/${i.token}/messages/@original`, { allowed_mentions: { parse: [] }, ...data }, { auth: false });
  ctx.waitUntil(
    work().then(done, async (e) => {
      console.error(e);
      await done({ content: "No se pudo completar. Inténtalo de nuevo o avisa al equipo." }).catch(() => {});
    }),
  );
  return json({ type: 5, data: { flags: EPHEMERAL } });
}

async function channelByName(api, guild, name) {
  const found = (await api("GET", `/guilds/${guild}/channels`)).find((c) => plain(c.name) === name);
  if (!found) throw new Error(`channel ${name} not found`);
  return found;
}

export async function handle(i, env, ctx, api) {
  if (i.type === 1) return json({ type: 1 });
  if (i.guild_id !== env.GUILD_ID) return reply({ content: "Este bot solo funciona en el servidor de Penguin Companion." });
  const user = i.member.user.id;
  const at = `/guilds/${i.guild_id}/members/${user}/roles`;

  if (i.type === 2) {
    const o = Object.fromEntries((i.data.options ?? []).map((x) => [x.name, x.value]));
    if (i.data.name === "anuncio") {
      if (!isStaff(i)) return reply({ content: "Solo el equipo puede publicar anuncios." });
      return later(i, api, ctx, async () => {
        const ch = await channelByName(api, i.guild_id, "actualizaciones");
        const role = o.avisar ? (await api("GET", `/guilds/${i.guild_id}/roles`)).find((r) => r.name === "Avisos de producto")?.id : null;
        const msg = await api("POST", `/channels/${ch.id}/messages`, { ...card(o.titulo, o.texto.replaceAll("\\n", "\n")), components: appButton(), content: role ? `<@&${role}>` : undefined, allowed_mentions: { roles: role ? [role] : [] } });
        await api("POST", `/channels/${ch.id}/messages/${msg.id}/crosspost`).catch(() => {});
        return { content: `Publicado en <#${ch.id}>.` };
      });
    }
    return COMMANDS[i.data.name]?.(o) ?? reply({ content: "Comando desconocido." });
  }

  if (i.type === 3) {
    const [action, id] = i.data.custom_id.split(":");
    if (action === "accept") {
      if (i.member.roles.includes(id)) return reply({ content: "Ya tienes acceso." });
      return later(i, api, ctx, async () => {
        await api("PUT", `${at}/${id}`, undefined, { reason: "Aceptó las reglas" });
        return { content: "Acceso concedido. Elige tus sesiones en el canal tu-perfil y preséntate a la comunidad." };
      });
    }
    if (action === "profile") {
      const offered = i.message.components[0].components[0].options.map((x) => x.value);
      return later(i, api, ctx, async () => {
        for (const role of offered) {
          const want = i.data.values.includes(role);
          if (want !== i.member.roles.includes(role)) await api(want ? "PUT" : "DELETE", `${at}/${role}`, undefined, { reason: "Eligió su perfil" });
        }
        return { content: "Perfil guardado." };
      });
    }
    if (action === "ticket") {
      const field = (custom_id, label, style, max_length, placeholder) => ({ type: 1, components: [{ type: 4, custom_id, label, style, max_length, placeholder, required: true }] });
      return json({ type: 9, data: { custom_id: `ticket:${id}`, title: "Abrir un caso", components: [field("asunto", "Asunto", 1, 80, "Ej.: no se guardan mis tareas"), field("dispositivo", "Dispositivo", 1, 60, "Ej.: iPhone 13, Safari"), field("detalle", "Qué pasó", 2, 1500, "Qué hiciste, qué esperabas y qué pasó")] } });
    }
    if (action === "close") {
      if (!isStaff(i) && user !== id) return reply({ content: "Solo el equipo o quien abrió el caso puede cerrarlo." });
      ctx.waitUntil(api("PATCH", `/channels/${i.channel_id}`, { archived: true, locked: true }).catch(console.error));
      return reply({ content: `Caso cerrado por <@${user}>.` }, false);
    }
  }

  if (i.type === 5 && i.data.custom_id.startsWith("ticket:")) {
    const role = i.data.custom_id.split(":")[1];
    const v = Object.fromEntries(i.data.components.flatMap((r) => r.components).map((x) => [x.custom_id, x.value]));
    return later(i, api, ctx, async () => {
      const thread = await api("POST", `/channels/${i.channel_id}/threads`, { name: v.asunto.slice(0, 80), type: 12, invitable: false, auto_archive_duration: 10080 });
      await api("POST", `/channels/${thread.id}/messages`, {
        content: `<@${user}> <@&${role}>`,
        allowed_mentions: { users: [user], roles: [role] },
        embeds: [{ title: v.asunto, description: v.detalle, color: BLUE, fields: [{ name: "Dispositivo", value: v.dispositivo }], footer: { text: "Responde aquí. Puedes adjuntar capturas." } }],
        components: [{ type: 1, components: [{ type: 2, style: 2, label: "Cerrar caso", custom_id: `close:${user}` }] }],
      });
      return { content: `Tu caso está abierto: <#${thread.id}>` };
    });
  }
  return reply({ content: "Acción desconocida." });
}

/** Weekday plan thread at 08:30 and Friday review at 16:00, New York time. */
export async function scheduled(now, env, api) {
  const p = local(now, "America/New_York");
  const day = new Intl.DateTimeFormat("es", { timeZone: "America/New_York", weekday: "long", day: "numeric", month: "long" }).format(now);
  const post = async (channel, thread, body) => {
    const ch = await channelByName(api, env.GUILD_ID, channel);
    const msg = await api("POST", `/channels/${ch.id}/messages`, body);
    await api("POST", `/channels/${ch.id}/messages/${msg.id}/threads`, { name: thread, auto_archive_duration: 1440 });
  };
  if (Number(p.hour) === 8 && Number(p.minute) === 30) {
    if (["Sat", "Sun"].includes(p.weekday)) return "skip";
    await post("plan-del-día", `Plan del ${day}`, { ...card(`Plan del ${day}`, `Escribe en el hilo tu plan de hoy.\n\n${CHECKLIST.map((x) => `• ${x}`).join("\n")}`), components: appButton("/app/sessions") });
    return "plan";
  }
  if (Number(p.hour) === 16 && Number(p.minute) === 0 && p.weekday === "Fri") {
    await post("recaps", `Revisión de la semana, ${day}`, { ...card("Cierra tu semana", "Comparte en el hilo una cosa que hiciste bien, una que mejorarías y una que aprendiste."), components: appButton("/app/review") });
    return "review";
  }
  return "skip";
}

/**
 * Posts the release that is live, once. What was already posted is read from the channel itself (the id is in the
 * footer), so there is nothing to store and a repeated call does nothing.
 */
export async function postRelease(release, items, env, api) {
  if (!items.length) return "nothing";
  const ch = await channelByName(api, env.GUILD_ID, "actualizaciones");
  const footer = `Versión ${release}`;
  const recent = await api("GET", `/channels/${ch.id}/messages?limit=50`);
  if (recent.some((m) => m.embeds?.some((e) => e.footer?.text === footer))) return "already";
  const role = (await api("GET", `/guilds/${env.GUILD_ID}/roles`)).find((r) => r.name === "Avisos de producto")?.id;
  const embeds = items.slice(0, 10).map((u) => ({ title: u.title, description: u.body, url: APP_URL + u.href, color: BLUE, image: { url: APP_URL + u.image } }));
  embeds[embeds.length - 1].footer = { text: footer };
  const msg = await api("POST", `/channels/${ch.id}/messages`, { content: role ? `<@&${role}> Nueva versión de Penguin Companion` : "Nueva versión de Penguin Companion", allowed_mentions: { roles: role ? [role] : [] }, embeds, components: appButton() });
  await api("POST", `/channels/${ch.id}/messages/${msg.id}/crosspost`).catch(() => {});
  return "posted";
}

/** The team's prompts forum, newest first, read live: tags and edits made in Discord show at once. */
export async function listPrompts(env, api) {
  const ch = await channelByName(api, env.GUILD_ID, "prompts");
  const tags = Object.fromEntries((ch.available_tags ?? []).map((t) => [t.id, t.name]));
  const [active, archived] = await Promise.all([api("GET", `/guilds/${env.GUILD_ID}/threads/active`), api("GET", `/channels/${ch.id}/threads/archived/public?limit=50`)]);
  const threads = [...active.threads.filter((t) => t.parent_id === ch.id), ...archived.threads].sort((a, b) => (BigInt(b.id) > BigInt(a.id) ? 1 : -1)).slice(0, 60);
  const out = [];
  for (let i = 0; i < threads.length; i += 6)
    out.push(
      ...(await Promise.all(
        threads.slice(i, i + 6).map(async (t) => {
          // the first message of a forum post has the same id as the post; it can have been deleted
          const m = await api("GET", `/channels/${t.id}/messages/${t.id}`).catch(() => null);
          return {
            id: t.id,
            title: t.name,
            body: m?.content ?? "",
            author: m?.author?.global_name ?? m?.author?.username ?? "",
            createdAt: m?.timestamp ?? null,
            tags: (t.applied_tags ?? []).map((x) => tags[x]).filter(Boolean),
            images: (m?.attachments ?? []).filter((a) => a.content_type?.startsWith("image/")).length,
            url: `https://discord.com/channels/${env.GUILD_ID}/${t.id}`,
          };
        }),
      )),
    );
  return out;
}
