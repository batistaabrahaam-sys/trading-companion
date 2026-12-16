import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const safeNext = next && next.startsWith("/app") ? next : "/app";
  if (code) {
    const sb = await getServerSupabase();
    const { error } = (await sb?.auth.exchangeCodeForSession(code)) ?? { error: new Error("Supabase no configurado") };
    if (!error) return NextResponse.redirect(new URL(safeNext, url.origin));
  }
  return NextResponse.redirect(new URL("/login?error=auth", url.origin));
}
