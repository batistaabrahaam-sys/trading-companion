/** Entry point on Cloudflare: the Next.js app, plus the scheduled jobs of the Discord bot. */
import app from "./.open-next/worker.js";

export { BucketCachePurge, DOQueueHandler, DOShardedTagCache } from "./.open-next/worker.js";

const worker = {
  fetch: app.fetch,
  async scheduled(event, env, ctx) {
    if (!env.DISCORD_TOKEN) return; // Discord is not connected yet
    const res = await app.fetch(new Request("https://penguin.internal/api/discord/cron", { method: "POST", headers: { authorization: `Bot ${env.DISCORD_TOKEN}`, "x-time": String(event.scheduledTime) } }), env, ctx);
    console.log("discord cron", res.status, await res.text());
  },
};
export default worker;
