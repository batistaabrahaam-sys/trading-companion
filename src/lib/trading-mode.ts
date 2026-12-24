import type { WidgetId } from "@/types/domain";

/**
 * "Opciones de trading" can be turned off (settings.showTrading). Nothing is deleted: the pages, widgets and
 * collections below stop being shown, and come back as they were when it is turned on again.
 */
export const TRADING_PATHS = ["/app/trading", "/app/rules", "/app/recap", "/app/knowledge", "/app/sessions", "/app/social/knowledge"];
export const TRADING_WIDGETS: WidgetId[] = ["next-session", "session-clocks", "rule"];
export const TRADING_COLLECTIONS: ReadonlySet<string> = new Set(["sessions", "rules", "recaps"]);

export const isTradingPath = (path: string) => TRADING_PATHS.some((p) => path === p || path.startsWith(p + "/"));

