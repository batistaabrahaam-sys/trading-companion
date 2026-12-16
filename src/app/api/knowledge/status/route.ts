import { youtubeConfigured } from "@/lib/knowledge/youtube";

/** Which integrations the server has (never exposes the keys). */
export async function GET() {
  return Response.json(
    {
      youtube: youtubeConfigured(),
      ai: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
