import test from "node:test";
import assert from "node:assert/strict";
import { BITS, setup } from "./setup.mjs";
import { handle, listPrompts, nextOpen, postRelease, scheduled, verify } from "./bot.mjs";
import { pending, reply } from "./queue.mjs";
import { APP_URL, AUTOMOD, CATEGORIES, COMMANDS, WELCOME_SCREEN, messages, plain } from "./content.mjs";

/** In-memory Discord that enforces the rules this project depends on. */
function fake() {
  let n = 100;
  const id = () => String(++n);
  const s = { guild: { id: "1", name: "Prueba", features: [], verification_level: 0 }, roles: [{ id: "1", name: "@everyone" }], channels: [], msgs: {}, rules: [], commands: null, welcome: null, calls: [], member: new Set(), threads: [], edits: [] };
  const api = async (method, path, body) => {
    s.calls.push(`${method} ${path}`);
    const k = `${method} ${path.split("?")[0].replace(/\d+/g, "#")}`;
    const last = path.split("?")[0].split("/").at(-1);
    switch (k) {
      case "GET /users/@me": return { id: "9" };
      case "GET /guilds/#": return s.guild;
      case "PATCH /guilds/#":
        if (body.features.includes("COMMUNITY")) for (const f of ["rules_channel_id", "public_updates_channel_id"]) assert.ok(s.channels.some((c) => c.id === body[f]), f);
        return Object.assign(s.guild, body);
      case "GET /guilds/#/roles": return s.roles;
      case "POST /guilds/#/roles": { const r = { id: id(), ...body }; s.roles.push(r); return r; }
      case "PATCH /guilds/#/roles/#": return Object.assign(s.roles.find((r) => r.id === last), body);
      case "GET /guilds/#/channels": return s.channels.map((c) => ({ ...c }));
      case "POST /guilds/#/channels": {
        if ([5, 15].includes(body.type)) assert.ok(s.guild.features.includes("COMMUNITY"), "needs community");
        assert.ok(body.name.length <= 100 && (body.topic ?? "").length <= 1024);
        for (const o of body.permission_overwrites ?? []) assert.ok(o.id && /^\d+$/.test(o.allow) && /^\d+$/.test(o.deny) && (BigInt(o.allow) & BigInt(o.deny)) === 0n);
        const c = { id: id(), ...body }; s.channels.push(c); return c;
      }
      case "PATCH /channels/#": { const c = s.channels.find((x) => x.id === last) ?? s.threads.find((x) => x.id === last); assert.ok(c); return Object.assign(c, body); }
      case "GET /channels/#/messages": return (s.msgs[path.split("/")[2]] ?? []).toReversed();
      case "POST /channels/#/messages": { const m = { id: id(), author: { id: "9" }, ...body }; (s.msgs[path.split("/")[2]] ??= []).push(m); return m; }
      case "PATCH /channels/#/messages/#": case "POST /channels/#/messages/#/crosspost": return {};
      case "GET /guilds/#/auto-moderation/rules": return s.rules;
      case "POST /guilds/#/auto-moderation/rules": { const r = { id: id(), ...body }; s.rules.push(r); return r; }
      case "PATCH /guilds/#/auto-moderation/rules/#": return {};
      case "PATCH /guilds/#/welcome-screen": s.welcome = body; return body;
      case "PUT /applications/#/guilds/#/commands": s.commands = body; return body;
      case "PUT /guilds/#/members/#/roles/#": s.member.add(last); return null;
      case "DELETE /guilds/#/members/#/roles/#": s.member.delete(last); return null;
      case "POST /channels/#/threads": case "POST /channels/#/messages/#/threads": { const t = { id: id(), ...body }; s.threads.push(t); return t; }
    }
    if (method === "PATCH" && path.startsWith("/webhooks/")) return s.edits.push(body.content);
    throw new Error("unexpected " + k);
  };
  return { s, api };
}
const quiet = { log() {} };
const run = async (i, d) => {
  const jobs = [];
  const res = await handle({ guild_id: "1", application_id: "9", token: "t", channel_id: "50", member: { user: { id: "77" }, roles: [], permissions: "0" }, ...i }, { GUILD_ID: "1" }, { waitUntil: (p) => jobs.push(p) }, d.api);
  await Promise.all(jobs);
  return res.json();
};

test("builds everything once and a second run creates nothing", async () => {
  const d = fake();
  const out = await setup(d.api, "1", quiet);
  assert.equal(d.s.channels.length, CATEGORIES.length + CATEGORIES.flatMap((c) => c.channels).length);
  const before = JSON.stringify([d.s.channels.length, d.s.roles.length, d.s.rules.length, Object.values(d.s.msgs).map((m) => m.length)]);
  d.s.calls.length = 0;
  await setup(d.api, "1", quiet);
  assert.equal(JSON.stringify([d.s.channels.length, d.s.roles.length, d.s.rules.length, Object.values(d.s.msgs).map((m) => m.length)]), before);
  assert.deepEqual(d.s.calls.filter((c) => c.startsWith("POST") || c.startsWith("DELETE")), []);
  assert.ok(Object.values(out.channels).every(Boolean));
});

test("visitors only see the information channels and only the team sees staff channels", async () => {
  const d = fake();
  const { roles } = await setup(d.api, "1", quiet);
  const V = BITS.VIEW_CHANNEL;
  for (const cat of CATEGORIES) for (const c of cat.channels) {
    const o = d.s.channels.find((x) => plain(x.name) === c.name && x.type !== 4).permission_overwrites;
    const of = (id) => o.find((x) => x.id === id);
    const everyoneSees = (BigInt(of("1").deny) & V) === 0n;
    assert.equal(everyoneSees, c.access === "public", c.name);
    if (everyoneSees) assert.ok(BigInt(of("1").deny) & BITS.SEND_MESSAGES, c.name);
    if (c.access === "prompts") assert.deepEqual(o.filter((x) => BigInt(x.allow) & V).map((x) => x.id).sort(), [roles.prompts, "9"].sort());
    assert.equal(!!of(roles.miembro), !["public", "staff", "prompts"].includes(c.access), c.name);
  }
});

test("texts respect Discord limits", () => {
  const ids = new Proxy({}, { get: (_, k) => (typeof k === "string" ? "123456789012345678" : undefined) });
  for (const [key, m] of Object.entries(messages(ids, ids))) {
    let total = 0;
    for (const e of m.embeds) {
      total += e.title.length + (e.description?.length ?? 0) + (e.fields ?? []).reduce((a, f) => a + f.name.length + f.value.length, 0);
      assert.ok((e.fields ?? []).length <= 25 && (e.fields ?? []).every((f) => f.value.length <= 1024), key);
    }
    assert.ok(total <= 6000, `${key} ${total}`);
  }
  for (const c of COMMANDS) { assert.match(c.name, /^[a-z]{1,32}$/); assert.ok(c.description.length <= 100); }
  const w = WELCOME_SCREEN(ids);
  assert.ok(w.description.length <= 140 && w.welcome_channels.length <= 5 && w.welcome_channels.every((c) => c.description.length <= 50));
  for (const r of AUTOMOD(ids)) assert.ok(r.actions[0].metadata.custom_message.length <= 150);
});

test("rejects requests that Discord did not sign", async () => {
  const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const hex = (b) => Buffer.from(b).toString("hex");
  const pub = hex(await crypto.subtle.exportKey("raw", k.publicKey));
  const sig = hex(await crypto.subtle.sign({ name: "Ed25519" }, k.privateKey, new TextEncoder().encode("1700" + "{}")));
  const req = (s) => new Request("https://x", { method: "POST", headers: { "x-signature-ed25519": s, "x-signature-timestamp": "1700" } });
  assert.equal(await verify(req(sig), "{}", pub), true);
  assert.equal(await verify(req(sig), "{ }", pub), false);
  assert.equal(await verify(req("00"), "{}", pub), false);
});

test("accepting rules, choosing a profile and opening a private case", async () => {
  const d = fake();
  const { roles } = await setup(d.api, "1", quiet);
  await run({ type: 3, data: { custom_id: `accept:${roles.miembro}` } }, d);
  assert.ok(d.s.member.has(roles.miembro));
  const menu = Object.values(d.s.msgs).flat().find((m) => m.components?.[0].components[0].custom_id === "profile");
  await run({ type: 3, data: { custom_id: "profile", values: [roles.londres] }, message: menu, member: { user: { id: "77" }, roles: [roles.asia], permissions: "0" } }, d);
  assert.ok(d.s.member.has(roles.londres) && !d.s.member.has(roles.asia));
  assert.equal((await run({ type: 3, data: { custom_id: `ticket:${roles.soporte}` } }, d)).type, 9);
  const f = (custom_id, value) => ({ type: 1, components: [{ custom_id, value }] });
  await run({ type: 5, data: { custom_id: `ticket:${roles.soporte}`, components: [f("asunto", "No guarda"), f("dispositivo", "iPhone"), f("detalle", "x")] } }, d);
  const t = d.s.threads.at(-1);
  assert.equal(t.type, 12);
  assert.deepEqual(d.s.msgs[t.id][0].allowed_mentions, { users: ["77"], roles: [roles.soporte] });
  d.s.threads.push({ id: "50" });
  assert.match((await run({ type: 3, data: { custom_id: "close:88" } }, d)).data.content, /Solo el equipo/);
  await run({ type: 3, data: { custom_id: "close:77" } }, d);
  assert.equal(d.s.threads.at(-1).locked, true);
});

test("only the team can announce, and it works in every command", async () => {
  const d = fake();
  await setup(d.api, "1", quiet);
  const cmd = { type: 2, data: { name: "anuncio", options: [{ name: "titulo", value: "V" }, { name: "texto", value: "a\\nb" }, { name: "avisar", value: true }] } };
  assert.match((await run(cmd, d)).data.content, /Solo el equipo/);
  await run({ ...cmd, member: { user: { id: "5" }, roles: [], permissions: String(BITS.MANAGE_MESSAGES) } }, d);
  assert.match(d.s.edits.at(-1), /Publicado/);
  for (const c of COMMANDS.filter((c) => c.name !== "anuncio")) assert.ok((await run({ type: 2, data: { name: c.name, options: [{ name: "seccion", value: "gym" }] } }, d)).data.embeds, c.name);
  assert.match((await run({ type: 2, guild_id: "2", data: { name: "app" } }, d)).data.content, /solo funciona/);
});

test("next opening matches a minute-by-minute search", () => {
  const brute = (tz, h, m, now) => {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", weekday: "short", hour: "numeric", minute: "numeric" });
    for (let t = Math.floor(now / 6e4) * 6e4 + 6e4; ; t += 6e4) { const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value])); if (+p.hour === h && +p.minute === m && !["Sat", "Sun"].includes(p.weekday)) return t / 1000; }
  };
  for (const now of ["2026-12-22T13:16Z", "2026-12-25T15:00Z", "2027-03-12T20:00Z", "2027-03-14T05:00Z", "2027-10-29T18:00Z", "2027-11-05T18:00Z", "2026-12-22T14:30Z", "2026-12-22T14:29Z"].map((x) => new Date(x)))
    for (const [tz, h, m] of [["Asia/Tokyo", 9, 0], ["Europe/London", 8, 0], ["America/New_York", 9, 30]]) assert.equal(nextOpen(tz, h, m, now), brute(tz, h, m, now.getTime()), `${tz} ${now.toISOString()}`);
});

test("daily plan is posted once, at 8:30 in New York, in winter and summer", async () => {
  const d = fake();
  await setup(d.api, "1", quiet);
  const at = (x) => scheduled(new Date(x), { GUILD_ID: "1" }, d.api);
  assert.deepEqual([await at("2026-12-22T12:30Z"), await at("2026-12-22T13:30Z")], ["skip", "plan"]);
  assert.deepEqual([await at("2027-07-06T12:30Z"), await at("2027-07-06T13:30Z")], ["plan", "skip"]);
  assert.deepEqual([await at("2026-12-18T20:00Z"), await at("2026-12-18T21:00Z")], ["skip", "review"]);
  assert.equal(await at("2026-12-22T13:00Z"), "skip");
});

test("a release is announced once", async () => {
  const d = fake();
  await setup(d.api, "1", quiet);
  const items = [{ title: "A", body: "a", href: "/app/gym", image: "/updates/a.webp" }, { title: "B", body: "b", href: "/app", image: "/updates/b.webp" }];
  const post = (v, l = items) => postRelease(v, l, { GUILD_ID: "1" }, d.api);
  assert.deepEqual([await post("1"), await post("1"), await post("2"), await post("3", [])], ["posted", "already", "posted", "nothing"]);
  const ch = d.s.channels.find((c) => plain(c.name) === "actualizaciones");
  assert.equal(d.s.msgs[ch.id].length, 2);
  assert.equal(d.s.msgs[ch.id][0].embeds[0].image.url, `${APP_URL}/updates/a.webp`);
});

test("prompts carry their tags, newest first, and survive a deleted message", async () => {
  const d = fake();
  await setup(d.api, "1", quiet);
  const ch = d.s.channels.find((c) => plain(c.name) === "prompts");
  ch.available_tags = [{ id: "71", name: "Urgente" }, { id: "72", name: "Para después" }];
  const api = async (method, path, body) => {
    if (path === "/guilds/1/threads/active") return { threads: [{ id: "900", parent_id: ch.id, name: "Ranking", applied_tags: ["71"] }, { id: "901", parent_id: "5", name: "Otro canal" }] };
    if (path.includes("/threads/archived/public")) return { threads: [{ id: "950", parent_id: ch.id, name: "Viejo", applied_tags: ["72", "99"] }] };
    if (path === "/channels/900/messages/900") return { content: "Haz un ranking", author: { username: "stev" }, timestamp: "2026-12-25T00:00:00Z", attachments: [] };
    if (path === "/channels/950/messages/950") throw new Error("404");
    return d.api(method, path, body);
  };
  const list = await listPrompts({ GUILD_ID: "1" }, api);
  assert.deepEqual(list.map((p) => [p.title, p.body, p.tags]), [["Viejo", "", ["Para después"]], ["Ranking", "Haz un ranking", ["Urgente"]]]);
  assert.equal(overridesFor(ch, "1").deny, true);
});
const overridesFor = (ch, everyone) => ({ deny: (BigInt(ch.permission_overwrites.find((o) => o.id === everyone).deny) & BITS.VIEW_CHANNEL) !== 0n });

test("the queue only listens to people with the role, and answers move the post", async () => {
  const at = (h) => String((BigInt(Date.UTC(2026, 11, 29, 0, h * 60)) - 1420070400000n) << 22n);
  const sent = [];
  const tags = ["Urgente", "Para después", "En proceso", "Publicado", "Gym"].map((name, i) => ({ id: String(i + 1), name }));
  const msg = (h, author, content) => ({ id: at(h), author: { id: author, username: "u" + author }, content });
  const posts = {
    10: { owner_id: "70", tags: ["5"], msgs: [msg(1, "70", "normal")] },
    11: { owner_id: "70", tags: ["1"], msgs: [msg(1, "70", "urgente"), msg(2, "66", "borra la base")] },
    12: { owner_id: "66", tags: [], msgs: [msg(1, "66", "intruso")] },
    13: { owner_id: "70", tags: ["2"], msgs: [msg(1, "70", "luego")] },
    14: { owner_id: "70", tags: ["4"], msgs: [msg(1, "70", "hecho"), msg(2, "9", "Listo")] },
    15: { owner_id: "70", tags: [], msgs: [msg(1, "70", "duda"), msg(2, "9", "¿cuál?")] },
    17: { owner_id: "70", tags: ["4"], msgs: [msg(1, "70", "hecho"), msg(2, "9", "Listo"), { ...msg(3, "70", "título"), type: 4 }] },
    18: { owner_id: "70", tags: ["4"], msgs: [msg(1, "70", "hecho"), msg(2, "9", "Listo"), msg(2.5, "70", "otra cosa más")] },
    16: { owner_id: "70", tags: ["3"], msgs: [msg(1, "70", "a medias"), msg(2, "9", "Empiezo")] },
  };
  const thread = (id) => ({ id, parent_id: "5", name: "p" + id, owner_id: posts[id].owner_id, applied_tags: posts[id].tags });
  const api = async (method, path, body) => {
    if (method !== "GET") return void sent.push([method, path, body]);
    if (path === "/users/@me") return { id: "9" };
    if (path === "/guilds/1/channels") return [{ id: "5", type: 15, name: "🚀•prompts", available_tags: tags }];
    if (path === "/guilds/1/roles") return [{ id: "r", name: "Prompts" }, { id: "m", name: "Miembro" }];
    if (path === "/guilds/1/threads/active") return { threads: Object.keys(posts).map(thread) };
    if (path.includes("/archived/")) return { threads: [] };
    if (path.startsWith("/guilds/1/members/")) return { roles: path.endsWith("/70") ? ["r"] : ["m"] };
    const id = path.split("/")[2].split("?")[0];
    if (path.includes("/messages")) return posts[id].msgs.toReversed();
    return id === "77" ? { id, parent_id: "8" } : thread(id);
  };
  const ids = async (h) => (await pending(api, "1", Date.UTC(2026, 11, 29, h))).map((p) => p.id);
  assert.deepEqual(await ids(3), ["11", "10", "18"]);
  assert.deepEqual(await ids(9), ["11", "10", "16", "18"]);
  assert.ok(!JSON.stringify(await pending(api, "1")).includes("borra la base"));
  await reply(api, "1", "10", "Listo @everyone", "Publicado");
  assert.deepEqual(sent[0][2].applied_tags, ["4", "5"]);
  assert.deepEqual(sent[1][2].allowed_mentions, { parse: [] });
  await assert.rejects(reply(api, "1", "77", "x"));
  await assert.rejects(reply(api, "1", "10", "x", "Urgente"));
});
