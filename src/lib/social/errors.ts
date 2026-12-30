/** Turns Social Hub errors (database codes, network) into clear Spanish messages. */

const MESSAGES: Record<string, string> = {
  "social:min_age": "Social Hub está disponible a partir de los 14 años.",
  "social:bad_birth_date": "Revisa la fecha de nacimiento.",
  "social:username_reserved":
    "Ese nombre de usuario no está permitido. Evita palabras como «admin», «soporte» u «oficial».",
  "social:username_taken": "Ese nombre de usuario ya está en uso.",
  "social:already_member": "Ya tienes un perfil en Social Hub.",
  "social:auth_required": "Inicia sesión para continuar.",
  "social:rate_limited":
    "Vas demasiado rápido. Espera un momento y vuelve a intentarlo.",
  "social:bad_path": "El archivo no es válido.",
  "social:duplicate": "Ya publicaste esto hace un momento.",
  "social:new_account_links":
    "Las cuentas nuevas pueden compartir enlaces pasadas 24 horas.",
  "social:blocked": "No puedes interactuar con esta cuenta.",
  "social:dm_not_allowed": "Esta persona no acepta mensajes tuyos.",
  "social:dm_request_pending":
    "Tu solicitud de mensaje está pendiente. Podrás escribir más cuando la acepte.",
  "social:protected":
    "Por seguridad, las cuentas protegidas solo pueden hacer esto con seguidores mutuos.",
  "social:not_member": "Únete a la comunidad para participar.",
  "social:forbidden": "No tienes permiso para hacer esto.",
  "social:comments_off":
    "Los comentarios están desactivados en esta publicación.",
  "social:poll_closed": "La encuesta ya está cerrada.",
  "social:adults_only": "Esta comunidad es solo para mayores de 18 años.",
  "social:not_started": "Todavía no ha empezado.",
  "social:room_full": "La sala está llena.",
  "social:room_ended": "La sala ya terminó.",
  "social:group_limit": "Un grupo admite como máximo 100 personas.",
  "social:group_empty": "Añade al menos a una persona al grupo.",
  "social:group_not_allowed":
    "Solo puedes añadir a personas que te siguen (y, si alguien tiene cuenta protegida, que os sigáis mutuamente).",
  "social:bad_title": "Escribe un nombre de entre 1 y 60 caracteres.",
  "social:empty": "Escribe algo antes de enviar.",
  "social:new_account_requests":
    "Las cuentas nuevas pueden enviar solicitudes de mensaje a desconocidos pasadas 24 horas.",
  "social:not_in_community": "Únete a la comunidad para participar.",
  "social:timed_out":
    "Un moderador te ha silenciado en esta comunidad por un tiempo.",
  "social:announcements_only":
    "En los canales de anuncios solo escriben quienes tienen ese permiso.",
  "social:new_account_communities":
    "Podrás crear comunidades cuando tu cuenta tenga más de 24 horas.",
  "social:bad_slug":
    "La dirección solo puede tener minúsculas, números y guiones (3-40).",
  "social:slug_taken": "Esa dirección ya la usa otra comunidad.",
  "social:banned": "No puedes unirte a esta comunidad.",
  "social:event_in_past": "El evento debe empezar en el futuro.",
  "social:limit": "Has llegado al máximo permitido.",
  "social:iglu_communities": "Las comunidades son para Iglu Member.",
  "social:iglu_challenges": "Con la cuenta gratis puedes participar en un reto a la vez.",
  "social:not_found": "No se encontró.",
  "social:resource_url": "Un recurso necesita un enlace https://.",
  "social:challenge_over": "Este reto ya terminó para ti.",
  "social:already_checked_in": "Ya hiciste el check-in de hoy. Vuelve mañana.",
  "social:challenge_money":
    "Los retos premian la constancia y el aprendizaje: no pueden tratar de dinero, ganancias ni resultados.",
  "social:new_account":
    "Podrás hacer esto cuando tu cuenta tenga más de 24 horas.",
  "social:listener_only":
    "Las cuentas protegidas pueden escuchar las salas, pero no crearlas ni hablar en ellas.",
  "social:removed_from_room": "El anfitrión te ha sacado de esta sala.",
  "social:live_not_configured":
    "Las salas de voz no están activadas en este servidor.",
  "social:bad_request": "La petición no es válida.",
  "social:challenge_in_use":
    "No se puede eliminar: ya hay más personas participando.",
};

interface ErrLike {
  code?: string;
  message?: string;
}

export function socialErrorMessage(e: unknown): string {
  const err = (e ?? {}) as ErrLike;
  const msg = err.message ?? String(e ?? "");
  const code = /social:[a-z_]+/.exec(msg)?.[0];
  if (code && MESSAGES[code]) return MESSAGES[code];
  if (err.code === "42501" || /row-level security|permission denied/i.test(msg))
    return MESSAGES["social:forbidden"];
  if (err.code === "23505") return "Eso ya existe.";
  if (err.code === "23514") return "Revisa los datos: alguno no es válido.";
  if (/failed to fetch|network|load failed/i.test(msg))
    return "Sin conexión. Revisa tu red y vuelve a intentarlo.";
  return "Algo salió mal. Vuelve a intentarlo.";
}

/** The function or table is missing: the Social Hub migrations are not applied yet. */
export function isMissingSchema(e: unknown) {
  const err = (e ?? {}) as ErrLike;
  return (
    err.code === "PGRST202" ||
    err.code === "PGRST205" ||
    err.code === "42P01" ||
    err.code === "42883" ||
    /could not find the (function|table)/i.test(err.message ?? "")
  );
}
