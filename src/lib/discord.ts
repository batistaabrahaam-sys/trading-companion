import "server-only";
import { discord } from "../../discord/discord.mjs";

/** The bot's settings, or null until the three secrets are saved in Cloudflare. */
export function discordEnv() {
  const { DISCORD_TOKEN: token, DISCORD_PUBLIC_KEY: publicKey, DISCORD_GUILD_ID: guild } = process.env;
  if (!token || !publicKey || !guild) return null;
  return { token, publicKey, env: { GUILD_ID: guild }, api: discord({ token }) };
}
