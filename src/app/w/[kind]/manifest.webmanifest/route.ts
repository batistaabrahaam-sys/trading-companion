import { STUDIO_KINDS, WIDGET_INFO, isStudioKind } from "@/lib/widgets/config";

export function generateStaticParams() {
  return STUDIO_KINDS.map((kind) => ({ kind }));
}

/** Per-widget manifest so each compact view installs as its own home-screen shortcut. */
export async function GET(_req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!isStudioKind(kind)) return new Response("Not found", { status: 404 });
  const name = WIDGET_INFO[kind].name.replace(" Widget", "");
  const body = {
    name: `${name} · Trading Companion`,
    short_name: name,
    id: `/w/${kind}`,
    start_url: `/w/${kind}`,
    scope: "/",
    display: "standalone",
    background_color: "#05080f",
    theme_color: "#05080f",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return Response.json(body, { headers: { "content-type": "application/manifest+json" } });
}
