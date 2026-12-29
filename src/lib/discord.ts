import "server-only";
import { discord } from "../../discord/discord.mjs";

/** The bot's settings, or null until DISCORD_TOKEN is saved as a Secret in Cloudflare (the other two are in wrangler.jsonc). */
export function discordEnv() {
  const { DISCORD_TOKEN: token, DISCORD_PUBLIC_KEY: publicKey, DISCORD_GUILD_ID: guild } = process.env;
  if (!token || !publicKey || !guild) return null;
  return { token, publicKey, env: { GUILD_ID: guild }, api: discord({ token }) };
}
