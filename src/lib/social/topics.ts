/** Topics that posts, communities and knowledge entries can be tagged with. */
export const SOCIAL_TOPICS = [
  { slug: "nasdaq", label: "NASDAQ" },
  { slug: "forex", label: "Forex" },
  { slug: "futures", label: "Futures" },
  { slug: "price-action", label: "Price Action" },
  { slug: "psicologia", label: "Psicología" },
  { slug: "risk-management", label: "Risk Management" },
  { slug: "ict", label: "ICT" },
  { slug: "indices", label: "Índices" },
  { slug: "backtesting", label: "Backtesting" },
  { slug: "journaling", label: "Journaling" },
  { slug: "disciplina", label: "Disciplina" },
  { slug: "principiantes", label: "Principiantes" },
] as const;

export type TopicSlug = (typeof SOCIAL_TOPICS)[number]["slug"];

const LABEL = new Map<string, string>(
  SOCIAL_TOPICS.map((t) => [t.slug, t.label]),
);
export const topicLabel = (slug: string) => LABEL.get(slug) ?? slug;
export const isTopic = (slug: string): slug is TopicSlug => LABEL.has(slug);
