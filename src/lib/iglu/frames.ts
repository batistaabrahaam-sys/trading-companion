/**
 * Profile frames. Who can wear each one is decided by the database (migrations 0025 and 0026); this says how they look.
 * Pictures: public/frames/<id>.webp, made by scripts/frames (moving ones are animated WebP) and <id>-still.webp.
 */
export type FrameGroup = "member" | "progress" | "active" | "special";

export interface FrameDef {
  id: string;
  label: string;
  group: FrameGroup;
  /** a plain ring painted with this gradient, without pictures */
  ring?: string;
  /** half the side of the picture, in radius of the photo */
  half: number;
  /** the photo gets this much smaller, so that the whole does not take too much space */
  fit: number;
  /** how far to the right and up the centre of the picture is from the centre of the photo, in radius of the photo */
  x?: number;
  y?: number;
  /** a helmet: the picture is a strip of ten steps, from closed to open */
  opens?: boolean;
  moves?: boolean;
}

const RING = { half: 1, fit: 1 };
export const FRAMES: FrameDef[] = [
  { id: "newyear", label: "Año nuevo 2027", group: "member", half: 1.78, fit: 0.84, moves: true },
  { id: "neon", label: "Neón", group: "member", half: 1.5, fit: 0.86, moves: true },
  { id: "fire", label: "Fuego", group: "member", half: 1.72, fit: 0.86, moves: true },
  { id: "ice", label: "Hielo", group: "member", half: 1.7, fit: 0.86, moves: true },
  { id: "electric", label: "Eléctrico", group: "member", half: 1.6, fit: 0.88, moves: true },
  { id: "chrome", label: "Cromo", group: "member", ring: "conic-gradient(from 210deg,#fff,#6f7887,#f4f6fa,#8d96a5,#fff,#59616f,#e8ecf2,#fff)", ...RING },
  { id: "aurora", label: "Aurora", group: "member", ring: "conic-gradient(from 40deg,#5ef2c2,#4f8dfd,#a56bff,#ff7ac0,#5ef2c2)", ...RING },
  { id: "gold", label: "Oro", group: "member", ring: "conic-gradient(from 210deg,#fff3c4,#b9801f,#ffe08a,#8a5a12,#fff3c4,#d6a23a,#fff3c4)", ...RING },
  { id: "wheel", label: "Rueda deportiva", group: "progress", half: 1.62, fit: 0.78, moves: true },
  { id: "lights", label: "Luces", group: "progress", half: 1.5, fit: 0.88, moves: true },
  { id: "leaves", label: "Hojas", group: "progress", half: 1.66, fit: 0.84, moves: true },
  { id: "flag", label: "Banderas", group: "progress", half: 1.5, fit: 0.86, moves: true },
  { id: "water", label: "Agua", group: "progress", half: 1.6, fit: 0.86, moves: true },
  { id: "snake", label: "Serpiente", group: "active", half: 1.62, fit: 0.84 },
  { id: "peak", label: "Montaña nevada", group: "active", half: 1.8, fit: 0.8, y: 0.18 },
  { id: "shark", label: "Boca de tiburón", group: "active", half: 1.8, fit: 0.8, y: 0.2 },
  { id: "spartan", label: "Guerrero espartano", group: "special", half: 1.88, fit: 0.8, y: 0.09, opens: true },
  { id: "knight", label: "Caballero", group: "special", half: 2.055, fit: 0.8, y: 0.2, opens: true },
  { id: "moto", label: "Casco de moto", group: "special", half: 1.88, fit: 0.8, y: 0.09, opens: true },
  { id: "hero", label: "Armadura roja y dorada", group: "special", half: 1.88, fit: 0.8, y: 0.09, opens: true },
  { id: "penguin", label: "Pingüino cromado", group: "special", half: 1.835, fit: 0.84, x: -0.274, y: -0.199 },
];
export const frameOf = (id: string | null | undefined) => FRAMES.find((f) => f.id === id) ?? null;
/** Month's progress that opens the ones of the group "progress". */
export const PROGRESS_GOAL = 0.2;
/** Different days in the app that open the ones of the group "active" (migration 0026). */
export const ACTIVE_GOAL = 5;

/** Every country with its own code, and the four that compete with their own flag. */
const CODES = "ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bv bw by bz ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg eh er es et fi fj fk fm fo fr ga gb gb-eng gb-sct gb-wls gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug um us uy uz va vc ve vg vi vn vu wf ws xk ye yt za zm zw".split(" ");
const OWN: Record<string, string> = { "gb-eng": "Inglaterra", "gb-sct": "Escocia", "gb-wls": "Gales", xk: "Kosovo" };
export function countries(): { code: string; name: string }[] {
  const names = new Intl.DisplayNames(["es"], { type: "region" });
  return CODES.map((code) => ({ code, name: OWN[code] ?? names.of(code.toUpperCase()) ?? code })).sort((a, b) => a.name.localeCompare(b.name, "es"));
}
