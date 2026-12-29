/**
 * Builds or updates the whole server. Safe to run again: it finds what already exists by name and never deletes anything.
 *   DISCORD_TOKEN=... DISCORD_GUILD_ID=... npm run discord:setup
 */
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { discord } from "./discord.mjs";
import { AUTOMOD, CATEGORIES, COMMANDS, ROLES, WELCOME_SCREEN, label, messages, plain } from "./content.mjs";

export const BITS = {
  KICK_MEMBERS: 1n << 1n, ADMINISTRATOR: 1n << 3n, ADD_REACTIONS: 1n << 6n, VIEW_AUDIT_LOG: 1n << 7n, VIEW_CHANNEL: 1n << 10n, SEND_MESSAGES: 1n << 11n,
  MANAGE_MESSAGES: 1n << 13n, MENTION_EVERYONE: 1n << 17n, CONNECT: 1n << 20n, SPEAK: 1n << 21n, MUTE_MEMBERS: 1n << 22n, MOVE_MEMBERS: 1n << 24n,
  MANAGE_THREADS: 1n << 34n, CREATE_PUBLIC_THREADS: 1n << 35n, CREATE_PRIVATE_THREADS: 1n << 36n, SEND_MESSAGES_IN_THREADS: 1n << 38n, MODERATE_MEMBERS: 1n << 40n,
};
const bits = (...names) => String(names.reduce((a, n) => a | BITS[n], 0n));
const TYPE = { text: 0, voice: 2, category: 4, news: 5, forum: 15 };
const WRITE = ["SEND_MESSAGES", "CREATE_PUBLIC_THREADS", "CREATE_PRIVATE_THREADS"];

export function overwrites(access, { guild, me, roles, mute }) {
  const role = (id, allow, deny = []) => ({ id, type: 0, allow: bits(...allow), deny: bits(...deny) });
  const team = [role(roles.equipo, ["VIEW_CHANNEL", "SEND_MESSAGES", "SEND_MESSAGES_IN_THREADS", "CONNECT"]), role(roles.soporte, ["VIEW_CHANNEL", "SEND_MESSAGES_IN_THREADS"])];
  const bot = { id: me, type: 1, allow: bits("VIEW_CHANNEL", "SEND_MESSAGES", "MANAGE_MESSAGES", "MANAGE_THREADS", ...WRITE, "SEND_MESSAGES_IN_THREADS"), deny: "0" };
  if (access === "public") return [role(guild, ["VIEW_CHANNEL"], [...WRITE, "ADD_REACTIONS"]), ...team, bot];
  const hidden = role(guild, [], ["VIEW_CHANNEL"]);
  if (access === "staff") return [hidden, ...team, bot];
  if (access === "prompts") return [hidden, role(roles.prompts, ["VIEW_CHANNEL", "SEND_MESSAGES", "SEND_MESSAGES_IN_THREADS", "CREATE_PUBLIC_THREADS"]), bot];
  if (access === "readonly") return [hidden, role(roles.miembro, ["VIEW_CHANNEL"], WRITE), ...team, bot];
  if (access === "forum-only") return [hidden, role(roles.miembro, ["VIEW_CHANNEL", "SEND_MESSAGES_IN_THREADS"], WRITE), ...team, bot];
  return [hidden, role(roles.miembro, ["VIEW_CHANNEL", "SEND_MESSAGES", "SEND_MESSAGES_IN_THREADS", "CREATE_PUBLIC_THREADS", "CONNECT"], mute ? ["SPEAK"] : []), ...team, bot];
}

export async function setup(api, guild, { log = console.log, icon } = {}) {
  const reason = "Penguin setup";
  const me = await api("GET", "/users/@me");
  const g = await api("GET", `/guilds/${guild}`);
  log(`Servidor: ${g.name}`);

  // roles
  const existing = await api("GET", `/guilds/${guild}/roles`);
  const roles = {};
  for (const r of ROLES) {
    const body = { name: r.name, color: r.color, hoist: !!r.hoist, mentionable: !!r.mentionable, permissions: bits(...r.permissions) };
    const found = existing.find((x) => x.name === r.name && !x.managed);
    const saved = found ? await api("PATCH", `/guilds/${guild}/roles/${found.id}`, body, { reason }) : await api("POST", `/guilds/${guild}/roles`, body, { reason });
    roles[r.key] = saved.id;
    log(`${found ? "Actualizado" : "Creado"} rol ${r.name}`);
  }

  // channels: plain text first, because announcement and forum channels need Community to be on
  const live = await api("GET", `/guilds/${guild}/channels`);
  const ids = {};
  const parents = {};
  const ensure = async (body, match) => {
    const found = live.find(match);
    const { type, ...rest } = body;
    const saved = found ? await api("PATCH", `/channels/${found.id}`, rest, { reason }) : await api("POST", `/guilds/${guild}/channels`, body, { reason });
    if (!found) live.push(saved);
    log(`${found ? "Actualizado" : "Creado"} ${type === TYPE.category ? "grupo" : "canal"} ${body.name}`);
    return saved.id;
  };
  for (const [i, cat] of CATEGORIES.entries()) parents[cat.name] = await ensure({ name: cat.name, type: TYPE.category, position: i }, (c) => c.type === TYPE.category && c.name === cat.name);
  const all = CATEGORIES.flatMap((cat) => cat.channels.map((c, position) => ({ ...c, position, parent_id: parents[cat.name], type: c.type ?? "text" })));
  const build = async (c) => {
    const type = TYPE[c.type];
    ids[c.key] = await ensure(
      {
        name: label(c), type, parent_id: c.parent_id, position: c.position,
        permission_overwrites: overwrites(c.access, { guild, me: me.id, roles, mute: c.mute }),
        ...(c.topic ? { topic: c.topic } : {}),
        ...(c.slow ? { rate_limit_per_user: c.slow } : {}),
        ...(c.tags && !live.some((x) => plain(x.name) === c.name && x.type === type) ? { available_tags: c.tags.map((name) => ({ name })) } : {}),
      },
      (x) => plain(x.name) === c.name && x.type === type,
    );
  };
  const needsCommunity = (c) => c.type === "news" || c.type === "forum";
  for (const c of all.filter((c) => !needsCommunity(c))) await build(c);
  await api("PATCH", `/guilds/${guild}`, {
    features: [...new Set([...g.features, "COMMUNITY"])], rules_channel_id: ids.reglas, public_updates_channel_id: ids.registro,
    verification_level: Math.max(2, g.verification_level ?? 0), explicit_content_filter: 2, default_message_notifications: 1,
    preferred_locale: "es-419", system_channel_id: null, description: "Comunidad y soporte de Penguin Companion.", ...(icon ? { icon } : {}),
  }, { reason });
  log("Comunidad activada");
  for (const c of all.filter(needsCommunity)) await build(c);

  // fixed messages: edit the bot's own message if it is already there
  for (const [key, body] of Object.entries(messages(roles, ids))) {
    const recent = await api("GET", `/channels/${ids[key]}/messages?limit=50`);
    const mine = recent.filter((m) => m.author.id === me.id && m.embeds?.length).at(-1);
    if (mine) await api("PATCH", `/channels/${ids[key]}/messages/${mine.id}`, body);
    else await api("POST", `/channels/${ids[key]}/messages`, body);
    log(`Mensaje listo en ${key}`);
  }

  // moderation
  const rules = await api("GET", `/guilds/${guild}/auto-moderation/rules`);
  const exempt_roles = [roles.direccion, roles.equipo];
  for (const r of AUTOMOD(ids)) {
    const body = { event_type: 1, enabled: true, exempt_roles, ...r };
    const found = rules.find((x) => x.name === r.name) ?? (r.trigger_type !== 1 ? rules.find((x) => x.trigger_type === r.trigger_type) : undefined);
    const create = () => api("POST", `/guilds/${guild}/auto-moderation/rules`, body, { reason });
    if (found) {
      const { trigger_type: _fixed, ...patch } = body;
      // Discord lists a sample spam rule that does not exist until it is created
      await api("PATCH", `/guilds/${guild}/auto-moderation/rules/${found.id}`, patch, { reason }).catch((e) => (e.message.includes(": 404 ") ? create() : Promise.reject(e)));
    } else await create();
  }
  log("Moderación automática lista");
  await api("PATCH", `/guilds/${guild}/welcome-screen`, WELCOME_SCREEN(ids), { reason });
  await api("PUT", `/applications/${me.id}/guilds/${guild}/commands`, COMMANDS);
  log("Comandos registrados");
  return { roles, channels: ids };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { DISCORD_TOKEN: token, DISCORD_GUILD_ID: guild } = process.env;
  if (!token || !guild) {
    console.error("Faltan DISCORD_TOKEN o DISCORD_GUILD_ID.");
    process.exit(1);
  }
  const icon = `data:image/png;base64,${(await readFile(new URL("../public/icons/icon-512.png", import.meta.url))).toString("base64")}`;
  await setup(discord({ token }), guild, { icon });
  console.log("Servidor listo.");
}
