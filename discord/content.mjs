/** Everything the server says and how it is organized. Edit here and run `npm run setup` again. */
export const APP_URL = "https://trading-companion.penguinsnq.workers.dev";
export const BLUE = 0x4a93ff;

export const ROLES = [
  { key: "direccion", name: "Dirección", color: 0xf4f7ff, hoist: true, permissions: ["ADMINISTRATOR"] },
  { key: "equipo", name: "Equipo Penguin", color: BLUE, hoist: true, permissions: ["MANAGE_MESSAGES", "MANAGE_THREADS", "MODERATE_MEMBERS", "KICK_MEMBERS", "VIEW_AUDIT_LOG", "MOVE_MEMBERS", "MUTE_MEMBERS"] },
  { key: "soporte", name: "Soporte", color: 0x38d6ff, hoist: true, mentionable: true, permissions: ["MANAGE_THREADS", "MODERATE_MEMBERS"] },
  { key: "prompts", name: "Prompts", color: 0xa78bfa, permissions: [] },
  { key: "colaborador", name: "Colaborador", color: 0xffb648, hoist: true, permissions: [] },
  { key: "miembro", name: "Miembro", color: 0x9fb0d6, hoist: true, permissions: [] },
  { key: "londres", name: "Sesión Londres", color: 0, permissions: [] },
  { key: "nuevayork", name: "Sesión Nueva York", color: 0, permissions: [] },
  { key: "asia", name: "Sesión Asia", color: 0, permissions: [] },
  { key: "avisos", name: "Avisos de producto", color: 0, permissions: [] },
];

/** How a channel's name is written in Discord, and the plain name back from it: the code always looks channels up by the plain one. */
export const label = (c) => `${c.emoji}•${c.name}`;
export const plain = (name) => name.slice(name.indexOf("•") + 1);

/**
 * access: "public" everyone reads, nobody writes · "members" members read and write
 *         "readonly" members read · "forum-only" members open threads only through the bot · "staff" team only
 *         "prompts" only who has the role Prompts: what they post there gets built and published
 */
export const CATEGORIES = [
  {
    name: "Información",
    channels: [
      { key: "bienvenida", emoji: "👋", name: "bienvenida", access: "public", topic: "Qué es Penguin Companion y cómo empezar." },
      { key: "reglas", emoji: "📜", name: "reglas-y-acceso", access: "public", topic: "Lee las reglas y acéptalas para entrar." },
      { key: "novedades", emoji: "📣", name: "actualizaciones", type: "news", access: "public", topic: "Cada versión nueva de la app se publica aquí sola." },
      { key: "guia", emoji: "🧭", name: "guía-de-la-app", access: "public", topic: "Para qué sirve cada sección de la app." },
      { key: "faq", emoji: "❓", name: "preguntas-frecuentes", access: "public", topic: "Respuestas cortas a lo que más se pregunta." },
    ],
  },
  {
    name: "Soporte y producto",
    channels: [
      { key: "perfil", emoji: "👤", name: "tu-perfil", access: "readonly", topic: "Elige tus sesiones y los avisos que quieres recibir." },
      { key: "soporte", emoji: "🎫", name: "soporte-técnico", access: "forum-only", topic: "Abre un caso privado con el equipo." },
      { key: "ideas", emoji: "💡", name: "sugerencias", type: "forum", access: "members", topic: "Propón una mejora. Una idea por publicación.", tags: ["Trading", "Rutina", "Gym", "Mascota", "Diseño", "En revisión", "Aprobada", "Publicada"] },
      { key: "errores", emoji: "🐛", name: "reportar-errores", type: "forum", access: "members", topic: "Di qué hiciste, qué esperabas y qué pasó. Incluye tu dispositivo y una captura.", tags: ["iPhone", "Android", "PC", "En revisión", "Resuelto"] },
    ],
  },
  {
    name: "Trading",
    channels: [
      { key: "plan", emoji: "📝", name: "plan-del-día", access: "members", topic: "Tu plan antes de operar. El bot abre el hilo de cada día a las 8:30 de Nueva York." },
      { key: "londres", emoji: "💂", name: "sesión-londres", access: "members", topic: "Conversación durante la sesión de Londres. Sin señales." },
      { key: "ny", emoji: "🗽", name: "sesión-nueva-york", access: "members", topic: "Conversación durante la sesión de Nueva York. Sin señales." },
      { key: "recaps", emoji: "📊", name: "recaps", access: "members", topic: "Qué hiciste bien, qué mejorarías y qué aprendiste.", slow: 60 },
      { key: "estudio", emoji: "📚", name: "biblioteca-de-estudio", type: "forum", access: "members", topic: "Apuntes, libros y vídeos con tu resumen.", tags: ["Estructura", "Psicología", "Riesgo", "Libro", "Vídeo"] },
    ],
  },
  {
    name: "Rutina",
    channels: [
      { key: "habitos", emoji: "✅", name: "hábitos", access: "members", topic: "Tus hábitos y tu racha de la semana." },
      { key: "gym", emoji: "💪", name: "gym", access: "members", topic: "Entrenos, dudas de técnica y constancia." },
    ],
  },
  {
    name: "Comunidad",
    channels: [
      { key: "general", emoji: "💬", name: "general", access: "members", topic: "Conversación abierta y con respeto." },
      { key: "presentaciones", emoji: "🤝", name: "presentaciones", access: "members", topic: "Quién eres, qué mercado sigues y qué quieres mejorar.", slow: 300 },
      { key: "logros", emoji: "🏆", name: "logros", access: "members", topic: "Pines, rachas y metas cumplidas. Sin capturas de ganancias." },
    ],
  },
  {
    name: "Salas de voz",
    channels: [
      { key: "vGeneral", emoji: "🔊", name: "Sala general", type: "voice", access: "members" },
      { key: "vEstudio", emoji: "📖", name: "Sala de estudio", type: "voice", access: "members" },
      { key: "vSesion", emoji: "📈", name: "Sesión en vivo", type: "voice", access: "members" },
      { key: "vFocus", emoji: "🎧", name: "Focus en silencio", type: "voice", access: "members", mute: true },
    ],
  },
  {
    name: "Equipo",
    channels: [
      {
        key: "prompts", emoji: "🚀", name: "prompts", type: "forum", access: "prompts",
        topic: "Un cambio de la app por publicación. Claude lo revisa cada tres horas, lo hace y lo publica en la app. Etiqueta «Urgente» para que vaya primero y «Para después» para que espere.",
        tags: ["Urgente", "Para después", "En proceso", "Publicado", "App", "Gym", "Trading", "Discord", "Error"],
      },
      { key: "equipo", emoji: "🐧", name: "equipo", access: "staff", topic: "Coordinación interna." },
      { key: "registro", emoji: "🚨", name: "registro-de-moderación", access: "staff", topic: "Avisos automáticos de moderación y de Discord." },
      { key: "contenido", emoji: "🎬", name: "contenido", access: "staff", topic: "Posts, reels y anuncios en preparación." },
    ],
  },
];

export const SECTIONS = {
  inicio: ["Inicio", "Tu próxima sesión con cuenta atrás, las tareas de hoy, tu regla del día y el progreso del mes.", "/app"],
  sesiones: ["Sesiones", "Crea tus sesiones de mercado. La app las convierte a tu hora, ajusta el horario de verano y lleva el checklist previo.", "/app/sessions"],
  tareas: ["Tareas y hábitos", "Tareas de un día, repetidas o una vez por semana. Las que se repiten son tus hábitos.", "/app/tasks"],
  reglas: ["Reglas", "Tu biblioteca de reglas. Las favoritas rotan como regla del día.", "/app/rules"],
  dias: ["Días tradeados", "Marca los días que operas, anota si salió TP o SL y tu profit, y mira el ranking del mes.", "/app/trading"],
  recap: ["Session Recap", "Cierra el día: qué salió bien, qué aprendiste y cómo te sentiste.", "/app/recap"],
  revision: ["Revisión semanal", "Constancia, cumplimiento y evolución de tus hábitos semana a semana.", "/app/review"],
  progreso: ["Mi progreso", "Cada mes empieza de cero y se mide con lo que registras. Ganas pines por tareas completadas.", "/app/progress"],
  gym: ["Gym Zone", "Entrenamientos, mapa muscular, pines, agua y el ranking: Penguin Cup, Penguin Athlete, consistencia y nivel.", "/app/gym"],
  mascota: ["Mi pingüino", "Una mascota en 3D que come tus tareas, entrenos y lectura. Si la cuidas, crece y saca músculo.", "/app/pet"],
  focus: ["Focus Mode", "Temporizador, checklist y tus reglas. Nada más en pantalla.", "/app/focus"],
  apariencia: ["Apariencia", "Tema oscuro, gris o claro, fondos, color del texto, tipografía y brillo.", "/app/settings/appearance"],
};

const embed = (title, description, extra = {}) => ({ title, description, color: BLUE, ...extra });
const button = (label, custom_id, style = 1) => ({ type: 2, style, label, custom_id });
const link = (label, url) => ({ type: 2, style: 5, label, url });
const row = (...components) => ({ type: 1, components });

/** Fixed messages, one per channel. `r` = role ids, `c` = channel ids. */
export const messages = (r, c) => ({
  bienvenida: {
    embeds: [
      embed("Penguin Companion", "Tu trading, con sistema.\n\nEste es el espacio de trabajo de quienes usan Penguin Companion: soporte directo del equipo, novedades de la app y una comunidad que trabaja con rutina, reglas y registro.", { thumbnail: { url: `${APP_URL}/icons/icon-512.png` } }),
      embed("Empieza aquí", `**1.** Lee y acepta las reglas en <#${c.reglas}>.\n**2.** Elige tus sesiones en <#${c.perfil}>.\n**3.** Preséntate en <#${c.presentaciones}>.\n**4.** Abre la app y prepara tu primer día.`),
    ],
    components: [row(link("Abrir la app", `${APP_URL}/app`), link("Conocer Penguin Companion", APP_URL))],
  },
  reglas: {
    embeds: [
      embed("Reglas del servidor", [
        "**Respeto profesional.** Se debaten ideas, no personas.",
        "**Sin señales ni promesas.** No se venden ni se piden señales, y no se prometen ganancias.",
        "**Sin gestión de dinero ajeno.** Nadie del equipo te pedirá fondos, contraseñas ni claves.",
        "**Sin publicidad.** Nada de enlaces de referido, invitaciones a otros servidores ni mensajes privados no pedidos.",
        "**Privacidad.** No compartas datos personales ni capturas con información de cuentas.",
        "**Cada tema en su canal.** Así todos encuentran lo que buscan.",
      ].join("\n\n")),
      embed("Aviso importante", "El contenido de este servidor es educativo y de organización personal. No es asesoría financiera. Operar implica riesgo de pérdida y cada persona es responsable de sus decisiones."),
    ],
    components: [row(button("Acepto las reglas", `accept:${r.miembro}`, 3))],
  },
  guia: {
    embeds: [embed("Guía de la app", "Qué hace cada sección. Usa `/guia` en cualquier canal para consultar una.", { fields: Object.values(SECTIONS).map(([name, text, path]) => ({ name, value: `${text}\n[Abrir](${APP_URL}${path})`, inline: false })) })],
  },
  faq: {
    embeds: [
      embed("Preguntas frecuentes", undefined, {
        fields: [
          { name: "¿Cuánto cuesta?", value: "Puedes empezar gratis." },
          { name: "¿Funciona en el celular?", value: "Sí. Ábrela en el navegador y añádela a tu pantalla de inicio: se usa como una app." },
          { name: "¿Se sincroniza entre PC y celular?", value: "Sí, si entras con la misma cuenta en los dos." },
          { name: "¿Da señales o se conecta a mi bróker?", value: "No. Penguin Companion organiza tu rutina, tus reglas y tu registro. Las decisiones son tuyas." },
          { name: "No veo una novedad", value: "Cierra la app por completo y ábrela de nuevo." },
          { name: "¿Dónde pido ayuda?", value: `En <#${c.soporte}>. Tu caso es privado.` },
        ],
      }),
    ],
  },
  perfil: {
    embeds: [embed("Tu perfil", "Elige lo que sigues. Puedes cambiarlo cuando quieras: vuelve a abrir el menú y guarda la nueva selección.")],
    components: [
      row({
        type: 3,
        custom_id: "profile",
        placeholder: "Sesiones y avisos",
        min_values: 0,
        max_values: 4,
        options: [
          { label: "Sesión Londres", value: r.londres },
          { label: "Sesión Nueva York", value: r.nuevayork },
          { label: "Sesión Asia", value: r.asia },
          { label: "Avisos de producto", value: r.avisos, description: "Te mencionamos cuando sale una versión nueva" },
        ],
      }),
    ],
  },
  soporte: {
    embeds: [embed("Soporte", "Abre un caso y el equipo te responde en un hilo privado. Solo lo ven tú y el equipo.\n\nPara resolverlo antes, dinos qué dispositivo usas y qué estabas haciendo. Nunca compartas tu contraseña.")],
    components: [row(button("Abrir un caso", `ticket:${r.soporte}`))],
  },
});

export const WELCOME_SCREEN = (c) => ({
  enabled: true,
  description: "Rutina, reglas y registro para tu trading. Soporte directo del equipo de Penguin Companion.",
  welcome_channels: [
    { channel_id: c.bienvenida, description: "Qué es y cómo empezar" },
    { channel_id: c.reglas, description: "Acepta las reglas para entrar" },
    { channel_id: c.novedades, description: "Lo nuevo de la app" },
    { channel_id: c.guia, description: "Para qué sirve cada sección" },
  ],
});

export const AUTOMOD = (c) => {
  const block = (custom_message) => [{ type: 1, metadata: { custom_message } }, { type: 2, metadata: { channel_id: c.registro } }];
  return [
    { name: "Penguin: invitaciones", trigger_type: 1, trigger_metadata: { keyword_filter: ["*discord.gg/*", "*discord.com/invite/*", "*t.me/*", "*chat.whatsapp.com/*"] }, actions: block("No se permiten invitaciones a otros grupos.") },
    { name: "Penguin: promesas y estafas", trigger_type: 1, trigger_metadata: { keyword_filter: ["*ganancias garantizadas*", "*ganancia garantizada*", "*señales gratis*", "*señales vip*", "*duplico tu*", "*duplica tu dinero*", "*gestiono tu cuenta*", "*manejo tu cuenta*", "*free nitro*", "*nitro gratis*"] }, actions: block("Este servidor no permite señales ni promesas de ganancias.") },
    { name: "Penguin: spam", trigger_type: 3, trigger_metadata: {}, actions: block("Tu mensaje parece spam.") },
    { name: "Penguin: menciones masivas", trigger_type: 5, trigger_metadata: { mention_total_limit: 6 }, actions: block("Demasiadas menciones en un solo mensaje.") },
  ];
};

const str = (name, description, extra = {}) => ({ type: 3, name, description, required: true, ...extra });
export const COMMANDS = [
  { name: "app", description: "Abre Penguin Companion" },
  { name: "guia", description: "Qué hace una sección de la app", options: [str("seccion", "Sección", { choices: Object.entries(SECTIONS).map(([value, [name]]) => ({ name, value })) })] },
  { name: "sesiones", description: "Próximas aperturas de Asia, Londres y Nueva York en tu hora" },
  { name: "checklist", description: "Checklist antes de operar" },
  { name: "ayuda", description: "Qué puede hacer el bot" },
  { name: "anuncio", description: "Publica una novedad (solo equipo)", default_member_permissions: String(1n << 13n), options: [str("titulo", "Título", { max_length: 200 }), str("texto", "Texto. Usa \\n para saltos de línea", { max_length: 3500 }), { type: 5, name: "avisar", description: "Mencionar a quienes activaron los avisos", required: false }] },
].map((c) => ({ type: 1, dm_permission: false, ...c }));

export const CHECKLIST = ["¿Marcaste tus niveles?", "¿Hay noticias de alto impacto?", "¿Definiste tu riesgo del día?", "¿Sabes cuándo vas a parar?", "¿Lo que ves está en tu plan?"];
