/**
 * Contents of the "Novedades" card, newest first. To announce a new release: change CURRENT_UPDATE,
 * edit the list and put the pictures in public/updates.
 */
export const CURRENT_UPDATE = "2026-12-22b";

export interface UpdateItem {
  title: string;
  body: string;
  image: string;
  alt: string;
  href: string;
  cta: string;
}

export const UPDATES: UpdateItem[] = [
  {
    title: "Tu GT3 RS en 3D",
    body: "Da vueltas en Inicio y puedes girarlo con el dedo. Cambia el color de la carrocería, los rines y las pinzas, o elige acabado mate o metalizado.",
    image: "/updates/car.webp",
    alt: "GT3 RS en 3D dentro de una tarjeta de Inicio",
    href: "/app",
    cta: "Ver mi auto",
  },
  {
    title: "Tu agua de cada día",
    body: "Registra los litros que bebes en Gym Zone. Tu meta sube sola los días de calor.",
    image: "/updates/water.webp",
    alt: "Anillo con los litros de agua de hoy y botones para añadir",
    href: "/app/gym",
    cta: "Registrar agua",
  },
  {
    title: "Hábitos una vez por semana",
    body: "Un hábito semanal se marca una sola vez cada semana, el día que quieras. También puedes marcar semanas anteriores, y la Revisión semanal muestra tu evolución.",
    image: "/updates/habits.webp",
    alt: "Hábito semanal con una casilla por semana",
    href: "/app/routines",
    cta: "Ver mis hábitos",
  },
  {
    title: "Contador de días tradeados",
    body: "Marca los días que operas y ponte un objetivo mensual. Está en Mi trading.",
    image: "/updates/trading.webp",
    alt: "Anillo con los días tradeados y el objetivo del mes",
    href: "/app/trading",
    cta: "Poner mi objetivo",
  },
  {
    title: "Tu letra, tu color, tu brillo",
    body: "Cambia el color del texto y la tipografía. Si la pantalla se ve muy oscura, sube el brillo.",
    image: "/updates/text.webp",
    alt: "Ajustes de brillo, color del texto y tipografía",
    href: "/app/settings/appearance",
    cta: "Personalizar",
  },
  {
    title: "Comparte con tu propia foto",
    body: "Tu resumen del mes o solo el del gym, con la foto que quieras de fondo y estilo Liquid Glass.",
    image: "/updates/share.webp",
    alt: "Tarjeta para compartir con estilo de vidrio",
    href: "/app/progress",
    cta: "Ir a Mi progreso",
  },
];
