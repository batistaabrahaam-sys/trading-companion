/**
 * The prompts forum as a work queue. The scheduled task that builds what the team asks for uses it:
 *   node discord/queue.mjs list
 *   node discord/queue.mjs reply POST_ID [--tag "En proceso" | "Publicado"] < message.txt
 * Only people with the role "Prompts" or "Dirección" are listened to. Nobody else's text is even shown.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { discord } from "./discord.mjs";
import { plain } from "./content.mjs";

const WRITERS = ["Prompts", "Dirección"];
const STATUS = ["En proceso", "Publicado"];
/** work left half done by a run that stopped (its last word was "Empiezo...") is offered again */
const STALE_MS = 5 * 60 * 60_000;
const when = (id) => Number((BigInt(id) >> 22n) + 1420070400000n);

async function forum(api, guild) {
  const ch = (await api("GET", `/guilds/${guild}/channels`)).find((c) => c.type === 15 && plain(c.name) === "prompts");
  if (!ch) throw new Error("no prompts forum");
  return { ch, name: Object.fromEntries((ch.available_tags ?? []).map((t) => [t.id, t.name])) };
}

/** Posts waiting for work, urgent first and then oldest first. */
export async function pending(api, guild, now = Date.now()) {
  const [{ ch, name }, me, roles, active] = await Promise.all([forum(api, guild), api("GET", "/users/@me"), api("GET", `/guilds/${guild}/roles`), api("GET", `/guilds/${guild}/threads/active`)]);
  const archived = await api("GET", `/channels/${ch.id}/threads/archived/public?limit=50`);
  const writerRoles = roles.filter((r) => WRITERS.includes(r.name)).map((r) => r.id);
  const known = new Map();
  const writer = (id) => {
    if (!known.has(id)) known.set(id, api("GET", `/guilds/${guild}/members/${id}`).then((m) => m.roles.some((r) => writerRoles.includes(r)), () => false));
    return known.get(id);
  };
  const out = [];
  for (const t of [...active.threads.filter((t) => t.parent_id === ch.id), ...archived.threads]) {
    const tags = (t.applied_tags ?? []).map((x) => name[x]).filter(Boolean);
    if (tags.includes("Para después") || t.thread_metadata?.locked) continue;
    if (!(await writer(t.owner_id))) continue;
    const all = (await api("GET", `/channels/${t.id}/messages?limit=100`)).toReversed();
    const messages = [];
    // 0 and 19 are written messages and replies; the rest are notices such as "changed the title"
    for (const m of all) if (![undefined, 0, 19].includes(m.type)) continue;
    else if (m.author.id === me.id || (!m.author.bot && (await writer(m.author.id)))) messages.push(m);
    const last = messages.at(-1);
    if (!last) continue;
    // the bot spoke last: it is done, waiting for an answer, or working. Anything written after it is new work
    if (last.author.id === me.id && !(tags.includes("En proceso") && last.content?.startsWith("Empiezo") && now - when(last.id) > STALE_MS)) continue;
    out.push({
      id: t.id,
      title: t.name,
      tags,
      url: `https://discord.com/channels/${guild}/${t.id}`,
      messages: messages.map((m) => ({ from: m.author.id === me.id ? "bot" : (m.author.global_name ?? m.author.username), text: m.content, files: (m.attachments ?? []).map((a) => a.url) })),
    });
  }
  const urgent = (p) => (p.tags.includes("Urgente") ? 0 : 1);
  return out.sort((a, b) => urgent(a) - urgent(b) || (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
}

/** Answers in a post and, with `tag`, moves it to that status. The other tags stay. */
export async function reply(api, guild, id, text, tag) {
  const { ch, name } = await forum(api, guild);
  const thread = await api("GET", `/channels/${id}`);
  if (thread.parent_id !== ch.id) throw new Error("not a post of the prompts forum");
  if (!text.trim()) throw new Error("empty message");
  if (thread.thread_metadata?.archived) await api("PATCH", `/channels/${id}`, { archived: false });
  if (tag) {
    const target = ch.available_tags.find((t) => t.name === tag);
    if (!STATUS.includes(tag) || !target) throw new Error(`unknown status ${tag}`);
    const keep = (thread.applied_tags ?? []).filter((x) => name[x] && !STATUS.includes(name[x]));
    await api("PATCH", `/channels/${id}`, { applied_tags: [target.id, ...keep].slice(0, 5) });
  }
  await api("POST", `/channels/${id}/messages`, { content: text.trim().slice(0, 2000), allowed_mentions: { parse: [] } });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [cmd, id, flag, tag] = process.argv.slice(2);
  const { DISCORD_GUILD_ID: guild = "1587270708159971401", DISCORD_TOKEN: token = "proxy-injected" } = process.env;
  const api = discord({ token });
  if (cmd === "list") console.log(JSON.stringify(await pending(api, guild), null, 2));
  else if (cmd === "reply" && id) await reply(api, guild, id, readFileSync(0, "utf8"), flag === "--tag" ? tag : undefined).then(() => console.log("ok"));
  else {
    console.error('Uso: queue.mjs list | reply POST_ID [--tag "En proceso"]');
    process.exit(1);
  }
}
