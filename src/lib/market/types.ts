export type Universe = "sp500" | "ndx";

/** One constituent with its latest quote. */
export interface MapStock {
  symbol: string;
  name: string;
  sector: string;
  industry: string;
  /** market capitalisation, USD */
  cap: number;
  price: number;
  /** change vs. previous close, % */
  changePct: number;
}

export interface MarketMapSnapshot {
  universe: Universe;
  generatedAt: string;
  /** time of the most recent quote (ISO), if the provider sends one */
  quoteTime: string | null;
  stocks: MapStock[];
  /** constituents for which the provider returned no usable quote */
  missing: string[];
  source: {
    name: string;
    url: string;
    status: "ok" | "stale" | "unavailable" | "not-configured";
    fetchedAt: string | null;
    message: string | null;
  };
}
