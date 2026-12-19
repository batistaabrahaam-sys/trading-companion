import {
  Aperture,
  Bell,
  CircleUserRound,
  Compass,
  Flag,
  Home,
  MessageCircle,
  Network,
  Radio,
  Settings2,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import type { NavItem } from "@/lib/nav";

export const SOCIAL_ROOT = "/app/social";

/**
 * Sections whose pages exist. A section is listed in the navigation only once it is built,
 * so there are never links to pages that are not there yet.
 */
const BUILT = new Set([
  "/app/social",
  "/app/social/moments",
  "/app/social/explore",
  "/app/social/messages",
  "/app/social/communities",
  "/app/social/live",
  "/app/social/knowledge",
  "/app/social/challenges",
  "/app/social/profile",
]);

/** Social Hub sections. `profile` points to the signed-in user's own profile. */
const SECTIONS: NavItem[] = [
  {
    href: "/app/social",
    label: "Home",
    short: "Home",
    icon: Home,
    hint: "Tu feed: Following y Discover",
  },
  {
    href: "/app/social/moments",
    label: "Moments",
    short: "Moments",
    icon: Aperture,
    hint: "Historias de 24 horas",
  },
  {
    href: "/app/social/explore",
    label: "Explore",
    short: "Explore",
    icon: Compass,
    hint: "Personas, temas y tendencias",
  },
  {
    href: "/app/social/messages",
    label: "Messenger",
    short: "Mensajes",
    icon: MessageCircle,
    hint: "Chats privados y grupos",
  },
  {
    href: "/app/social/communities",
    label: "Communities",
    short: "Comunidades",
    icon: UsersRound,
    hint: "Comunidades, canales y eventos",
  },
  {
    href: "/app/social/live",
    label: "Live Rooms",
    short: "Live",
    icon: Radio,
    hint: "Salas de voz en directo",
  },
  {
    href: "/app/social/knowledge",
    label: "Knowledge",
    short: "Knowledge",
    icon: Network,
    hint: "Guías, recursos y conceptos conectados",
  },
  {
    href: "/app/social/challenges",
    label: "Challenges",
    short: "Retos",
    icon: Flag,
    hint: "Retos de constancia y aprendizaje",
  },
  {
    href: "/app/social/profile",
    label: "Profile",
    short: "Perfil",
    icon: CircleUserRound,
    hint: "Tu perfil social",
  },
];

export const SOCIAL_NAV = SECTIONS.filter((n) => BUILT.has(n.href));

export const SOCIAL_EXTRA: NavItem[] = [
  {
    href: "/app/social/notifications",
    label: "Notificaciones",
    short: "Avisos",
    icon: Bell,
    hint: "Actividad y solicitudes",
  },
  {
    href: "/app/social/settings",
    label: "Privacidad y ajustes",
    short: "Ajustes",
    icon: Settings2,
    hint: "Privacidad, mensajes y bloqueos",
  },
];

/** Only for the moderation team (social_staff); the page itself also checks. */
export const SOCIAL_STAFF: NavItem = {
  href: "/app/social/moderation",
  label: "Moderación",
  short: "Moderación",
  icon: ShieldCheck,
  hint: "Denuncias y decisiones del equipo",
};

/** Mobile dock inside Social Hub: the first 4 built sections of this list, plus "Más". */
export const SOCIAL_DOCK = [
  "/app/social",
  "/app/social/explore",
  "/app/social/messages",
  "/app/social/communities",
  "/app/social/moments",
]
  .filter((h) => BUILT.has(h))
  .slice(0, 4);

export const isSocialPath = (p: string) =>
  p === SOCIAL_ROOT || p.startsWith(SOCIAL_ROOT + "/");

/** Active section for a path (Home only matches the root exactly). */
export function socialActive(pathname: string, href: string) {
  if (href === SOCIAL_ROOT) return pathname === SOCIAL_ROOT;
  if (href === "/app/social/profile")
    return (
      pathname.startsWith("/app/social/profile") ||
      pathname.startsWith("/app/social/u/")
    );
  return pathname === href || pathname.startsWith(href + "/");
}
