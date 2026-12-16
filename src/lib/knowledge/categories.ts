import { norm } from "./text";

export interface Category {
  id: string;
  label: string;
  /** matched against normalized title, description and transcript text */
  patterns: RegExp[];
}

/**
 * Keyword classification (Spanish and English). Transparent and deterministic:
 * it never edits titles, and the user can override categories per video.
 */
export const CATEGORIES: Category[] = [
  { id: "ict-concepts", label: "ICT Concepts", patterns: [/\bict\b/, /inner circle trader/, /\bhuddleston\b/, /\bconceptos? ict\b/] },
  { id: "market-structure", label: "Market Structure", patterns: [/estructura (de )?mercado/, /market structure/, /\bswing (high|low)s?\b/, /\bmaximos? y minimos?\b/, /\bhigher high|lower low\b/] },
  { id: "liquidity", label: "Liquidity", patterns: [/\bliquidez\b/, /\bliquidity\b/, /\b(buy|sell) ?side\b/, /\bbsl\b/, /\bssl\b/, /stop hunt/, /\bbarrid[ao]s?\b/, /\bsweeps?\b/, /\bequal (highs|lows)\b/] },
  { id: "fvg", label: "Fair Value Gap", patterns: [/fair value gaps?/, /\bfvgs?\b/, /\bimbalances?\b/, /\bdesequilibrios?\b/, /\bbisi\b|\bsibi\b/] },
  { id: "ifvg", label: "IFVG", patterns: [/\bifvgs?\b/, /inverse (fvg|fair value)/, /inversion (fvg|fair value)/, /fvg invertid/] },
  { id: "mss-bos", label: "MSS / BOS", patterns: [/\bmss\b/, /\bbos\b/, /\bchoch\b/, /market structure shift/, /break of structure/, /(ruptura|rompimiento|cambio) de estructura/] },
  { id: "order-blocks", label: "Order Blocks", patterns: [/order blocks?/, /\bobs?\b/, /bloques? de ordenes/, /\bbreakers?\b/, /\bmitigation block/] },
  { id: "po3", label: "Power of Three", patterns: [/power of (three|3)/, /\bpo3\b/, /\bamd\b/, /acumulacion,? manipulacion/, /accumulation,? manipulation/] },
  { id: "fractal-time", label: "Fractal Time", patterns: [/\bfractal(es|idad)?\b/, /\btemporalidad(es)?\b/, /\btime ?frames?\b/, /\b(ltf|htf)\b/, /\b(15|30) ?s(eg(undos)?)?\b/] },
  { id: "narrative", label: "Market Narrative", patterns: [/\bnarrativa\b/, /\bnarrative\b/, /\bsesgo\b/, /\bbias\b/, /draw on liquidity/, /\bdol\b/] },
  { id: "killzones", label: "Killzones", patterns: [/kill ?zones?/, /silver bullet/, /\bmacros?\b/, /\b(london|ny|new york) (open|session)\b/, /sesion de (londres|nueva york|asia)/, /apertura de (nueva york|londres)/] },
  { id: "psychology", label: "Trading Psychology", patterns: [/psicologia/, /psychology/, /mentalidad/, /mindset/, /disciplina/, /emocion/, /paciencia/, /\bmiedo\b/, /ansiedad/, /\bfomo\b/] },
  { id: "risk", label: "Risk Management", patterns: [/gestion (de|del) riesgo/, /risk management/, /\briesgo\b/, /\bstop ?loss\b/, /\blotaje\b/, /position siz/, /\bdrawdown\b/, /\brr\b|riesgo ?beneficio|risk ?reward/] },
  { id: "models", label: "Trading Models", patterns: [/\bmodelos?\b/, /\bmodels?\b/, /\bsetups?\b/, /\bestrategias?\b/, /\bstrateg(y|ies)\b/, /\bentradas?\b/, /como (tomar|entrar|operar)/] },
  { id: "backtesting", label: "Backtesting", patterns: [/back ?test/, /forward ?test/, /\breplay\b/, /\bjournal\b/, /bitacora/, /\bestadisticas?\b/] },
];

export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));

export function classify(...texts: (string | null | undefined)[]): string[] {
  const t = norm(texts.filter(Boolean).join(" \n "));
  if (!t) return [];
  return CATEGORIES.filter((c) => c.patterns.some((p) => p.test(t))).map((c) => c.id);
}
