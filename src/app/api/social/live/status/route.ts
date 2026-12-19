import { NextResponse } from "next/server";
import { livekitConfig } from "@/lib/social/livekit";

export const dynamic = "force-dynamic";

/** Whether voice rooms can work: LiveKit is configured on the server. Never returns the keys. */
export function GET() {
  return NextResponse.json(
    { configured: livekitConfig() !== null },
    { headers: { "cache-control": "no-store" } },
  );
}
