/**
 * Contents of the "Novedades" card, newest first. To announce a new release: change CURRENT_UPDATE,
 * edit the list and put the pictures in public/updates.
 */
export const CURRENT_UPDATE = "2026-12-30e";

export interface UpdateItem {
  /** release that brought it; the ones of CURRENT_UPDATE are announced in Discord */
  release?: string;
  title: string;
  body: string;
  image: string;
  alt: string;
  href: string;
  cta: string;
}

export const UPDATES: UpdateItem[] = [
  {
    release: "2026-12-30e",
    title: "Marcos de perfil y misión de enero",
    body: "Llegan 15 marcos nuevos. Si alcanzas el 20 % de tu mes ganas cinco en movimiento, con banderas de todos los países. Los Iglu Member tienen fuego, hielo o neón, y cada mes les toca un especial al azar, como los cascos que se abren al tocarlos. Y en enero, registra 10 entrenos en Gym Zone y pide una semana de Iglu Member.",
    image: "/updates/frames.webp",
    alt: "Marcos de perfil de fuego, año nuevo, neón, hojas y cascos en 3D",
    href: "/app/gym",
    cta: "Ver la misión",
  },
  {
    release: "2026-12-30d",
    title: "Llega Iglu Member",
    body: "Es la nueva membresía, con tarjeta 3D y marcos de perfil. El calendario, las rutinas y las comunidades pasan a ser para miembros, y la cuenta gratis tiene límites en lo nuevo que crees. Todo lo que ya tenías sigue guardado. El pago abrirá pronto.",
    image: "/updates/iglu.webp",
    alt: "Las dos tarjetas de Iglu Member, plata y negra, con el pingüino cromado",
    href: "/app",
    cta: "Entendido",
  },
  {
    release: "2026-12-30c",
    title: "Blocs de notas en Station",
    body: "Un bloc para solo escribir, con títulos, listas y tareas para marcar. Elige el papel y la tipografía. Además, la madera, el mármol y el cuero del escritorio se ven ahora con el máximo detalle.",
    image: "/updates/pads.webp",
    alt: "Bloc de notas y carpetas sobre un escritorio de cuero",
    href: "/app/station?tab=studio",
    cta: "Abrir Station",
  },
  {
    release: "2026-12-30b",
    title: "Llega Station",
    body: "Pizarras para escribir, dibujar y guardar imágenes, enlaces y vídeos. En Studio tienes un escritorio visto desde arriba: ordena tus carpetas y elige su material y su color. Tus puntos, de 0 a 100, suben con lo que creas.",
    image: "/updates/station.webp",
    alt: "Escritorio de madera visto desde arriba con carpetas de colores y pizarras",
    href: "/app/station?tab=studio",
    cta: "Abrir Station",
  },
  {
    release: "2026-12-30",
    title: "Comparte cada entrenamiento",
    body: "Crea una imagen de cualquier sesión de Gym Zone, con sus ejercicios, series y pesos, y publícala en Instagram o WhatsApp. Puedes usar tu propia foto de fondo. Además, Penguin Companion estrena logo.",
    image: "/updates/workout.webp",
    alt: "Imagen de un entrenamiento lista para compartir en historias",
    href: "/app/gym",
    cta: "Ir a Gym Zone",
  },
  {
    release: "2026-12-29d",
    title: "Damos la bienvenida al oro",
    body: "Ya puedes añadir la sesión del oro con un toque: de 08:20 a 13:30 de Nueva York, el horario clásico del COMEX. Ves la cuenta regresiva en tu hora, con su aviso y su checklist.",
    image: "/updates/gold.webp",
    alt: "Sesión del oro en Session Planner, con su cuenta regresiva y su color dorado",
    href: "/app/sessions",
    cta: "Añadir el oro",
  },
  {
    release: "2026-12-29c",
    title: "Ajusta tu foto de perfil",
    body: "Al elegir una foto puedes moverla y cambiarle el tamaño antes de guardarla. También funciona con las portadas, y con la foto que ya tienes.",
    image: "/updates/photo.webp",
    alt: "Ventana para mover y ampliar una foto de perfil dentro de un círculo",
    href: "/app/social/profile",
    cta: "Ir a mi perfil",
  },
  {
    release: "2026-12-29b",
    title: "Tu tipo de usuario",
    body: "Cada perfil muestra ahora una insignia: Usuario Penguin, Moderador, Co-Founder o Founder. En iPhone, las ventanas ya no quedan tapadas por la barra de la hora.",
    image: "/updates/roles.webp",
    alt: "Las cuatro insignias de tipo de usuario de Penguin Companion",
    href: "/app/settings",
    cta: "Ver mi insignia",
  },
  {
    release: "2026-12-29",
    title: "Tus datos y hábitos, más fiables",
    body: "Al entrar con tu cuenta en otro dispositivo se conservan tus ajustes y se descarga todo. Los hábitos que creas por la noche aparecen ese mismo día, y el calendario muestra todos tus recordatorios repetidos.",
    image: "/updates/fixes.webp",
    alt: "Lista de tareas de hoy con hábitos diarios recién creados",
    href: "/app/tasks",
    cta: "Ver mis tareas",
  },
  {
    release: "2026-12-28",
    title: "Libros en alta definición",
    body: "Tus PDF se ven con toda la nitidez de tu pantalla, también al ampliar con dos dedos. Con el tema Original se ven como el archivo, y puedes descargarlo cuando quieras.",
    image: "/updates/book-hd.webp",
    alt: "El mismo texto de un libro antes, borroso, y ahora, nítido",
    href: "/app/books",
    cta: "Abrir mis libros",
  },
  {
    release: "2026-12-27",
    title: "Avisos con la app cerrada",
    body: "Tus recordatorios, sesiones y mensajes te llegan aunque no tengas la app abierta. En iPhone, añádela primero a tu pantalla de inicio.",
    image: "/updates/push.webp",
    alt: "Notificación de un recordatorio en la pantalla bloqueada de un teléfono",
    href: "/app/settings",
    cta: "Activar notificaciones",
  },
  {
    release: "2026-12-25",
    title: "Compite en Gym Zone",
    body: "Penguin Cup para quien más peso levanta, Penguin Athlete para el mejor cardio de la semana, y rankings de consistencia y nivel. Solo apareces si te apuntas.",
    image: "/updates/ranking.webp",
    alt: "Ranking Penguin Cup con los pesos de cada participante",
    href: "/app/gym",
    cta: "Ir a Gym Zone",
  },
  {
    release: "2026-12-25",
    title: "TP, SL y profit de cada día",
    body: "Anota cómo terminó tu día de trading. Verás tu profit del mes y tu mejor racha, y podrás entrar al ranking de trading.",
    image: "/updates/results.webp",
    alt: "Calendario de días tradeados con ganancias y pérdidas",
    href: "/app/trading",
    cta: "Anotar mis resultados",
  },
  {
    title: "Conoce a tu pingüino",
    body: "Una mascota en 3D que come lo que tú haces: tareas, entrenos y lectura. Si la cuidas crece y saca músculo. Si la descuidas, se pone triste y se enferma.",
    image: "/updates/pet.webp",
    alt: "Pingüino musculoso en 3D con sus barras de energía, humor y músculo",
    href: "/app/pet",
    cta: "Adoptar mi pingüino",
  },
  {
    title: "¿No haces trading? Ocúltalo",
    body: "Un interruptor en Configuración quita sesiones, reglas, recaps y todo lo de trading. Lo demás se queda, y tus datos no se borran.",
    image: "/updates/mode.webp",
    alt: "Inicio sin opciones de trading",
    href: "/app/settings",
    cta: "Ir a Configuración",
  },
  {
    title: "Personas cerca, en desarrollo",
    body: "Pronto podrás ver a quienes usan la app en tu zona. Ya puedes elegir si quieres aparecer. Por ahora no usamos tu ubicación.",
    image: "/updates/nearby.webp",
    alt: "Sección Personas cerca con el interruptor de ubicación",
    href: "/app/nearby",
    cta: "Ver la sección",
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
];
