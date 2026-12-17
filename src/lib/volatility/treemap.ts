/**
 * Squarified treemap layout (Bruls, Huizing & van Wijk, 2000).
 *
 * Areas are exactly proportional to the values and tile the rectangle with no
 * overlap. Items keep the order they are given in; pass them sorted from
 * largest to smallest for the squarest tiles. Pure and dependency-free so it
 * can be unit-tested and re-run on every resize or filter change.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Tile<T> = Rect & { item: T };

function worst(areas: number[], side: number): number {
  let sum = 0;
  let max = 0;
  let min = Infinity;
  for (const a of areas) {
    sum += a;
    if (a > max) max = a;
    if (a < min) min = a;
  }
  const s2 = sum * sum;
  const side2 = side * side;
  return Math.max((side2 * max) / s2, s2 / (side2 * min));
}

export function squarify<T>(items: { value: number; item: T }[], rect: Rect): Tile<T>[] {
  const valid = items.filter((d) => Number.isFinite(d.value) && d.value > 0);
  const total = valid.reduce((s, d) => s + d.value, 0);
  if (!valid.length || rect.w <= 0 || rect.h <= 0 || total <= 0) return [];
  const scale = (rect.w * rect.h) / total;
  const areas = valid.map((d) => d.value * scale);
  const out: Tile<T>[] = [];
  let { x, y, w, h } = rect;

  const place = (from: number, to: number) => {
    const row = areas.slice(from, to);
    const sum = row.reduce((s, a) => s + a, 0);
    if (w >= h) {
      // column on the left, full height
      const thick = h > 0 ? sum / h : 0;
      let cy = y;
      row.forEach((a, k) => {
        const hh = thick > 0 ? a / thick : 0;
        out.push({ x, y: cy, w: thick, h: k === row.length - 1 ? y + h - cy : hh, item: valid[from + k].item });
        cy += hh;
      });
      x += thick;
      w -= thick;
    } else {
      // row along the top, full width
      const thick = w > 0 ? sum / w : 0;
      let cx = x;
      row.forEach((a, k) => {
        const ww = thick > 0 ? a / thick : 0;
        out.push({ x: cx, y, w: k === row.length - 1 ? x + w - cx : ww, h: thick, item: valid[from + k].item });
        cx += ww;
      });
      y += thick;
      h -= thick;
    }
  };

  let start = 0;
  let i = 0;
  while (i < areas.length) {
    const side = Math.min(w, h);
    if (i === start || worst(areas.slice(start, i + 1), side) <= worst(areas.slice(start, i), side)) {
      i++;
    } else {
      place(start, i);
      start = i;
    }
  }
  place(start, areas.length);
  return out;
}

export interface Group<T> {
  key: string;
  label: string;
  items: { value: number; item: T }[];
}

export interface GroupTile<T> extends Rect {
  key: string;
  label: string;
  /** whether there is room to draw the group's title strip */
  header: boolean;
  tiles: Tile<T>[];
}

/**
 * Two-level layout: groups are sized by the sum of their values (kept in the
 * given order), then each group's items are squarified inside it, below a
 * title strip when the group is large enough to carry one.
 *
 * Title strips and padding take area away from each group, and not in equal
 * proportion. Group weights are corrected over a few passes so that every
 * item's final area stays proportional to its value across groups too.
 */
export interface GroupRect extends Rect {
  index: number;
  header: boolean;
  inner: Rect;
}

/**
 * Lays out group rectangles sized by `totals`, each with a title strip (when
 * large enough) and padding. Because strips and padding cost each group a
 * different share of its area, weights are corrected over a few passes so the
 * area left for content (`usable`, by default the inner rectangle) stays
 * proportional to each group's total.
 */
export function groupRects(totals: number[], rect: Rect, opts: { header: number; pad: number }, usable?: (index: number, inner: Rect) => number): GroupRect[] {
  // Which groups get a title strip is decided once, on the first layout: letting it flip between
  // passes makes the correction oscillate instead of converge.
  const headers = new Map<number, boolean>();
  const innerOf = (o: Tile<number>) => {
    if (!headers.has(o.item)) headers.set(o.item, o.h >= opts.header * 3 && o.w >= 64);
    const header = headers.get(o.item)!;
    const top = header ? opts.header : opts.pad;
    return { header, inner: { x: o.x + opts.pad, y: o.y + top, w: Math.max(0, o.w - opts.pad * 2), h: Math.max(0, o.h - top - opts.pad) } };
  };
  const area = usable ?? ((_: number, r: Rect) => r.w * r.h);
  const layoutOf = (w: number[]) =>
    squarify(
      w.map((value, i) => ({ value, item: i })),
      rect,
    );
  // Row breaks can change between passes, so the correction is damped and the best pass is kept.
  let weights = totals.slice();
  let outer = layoutOf(weights);
  let best = { outer, err: Infinity };
  for (let pass = 0; pass < 24 && outer.length > 1; pass++) {
    const areas = outer.map((o) => area(o.item, innerOf(o).inner));
    const k = areas.reduce((s, a) => s + a, 0) / outer.reduce((s, o) => s + totals[o.item], 0);
    let err = 0;
    const next = weights.slice();
    outer.forEach((o, j) => {
      if (areas[j] <= 0) return;
      const f = (totals[o.item] * k) / areas[j];
      err = Math.max(err, Math.abs(f - 1));
      next[o.item] = weights[o.item] * Math.pow(f, pass < 6 ? 1 : 0.6);
    });
    if (err < best.err) best = { outer, err };
    if (err < 0.002) break;
    weights = next;
    outer = layoutOf(weights);
  }
  outer = best.outer;
  return outer.map((o) => ({ index: o.item, x: o.x, y: o.y, w: o.w, h: o.h, ...innerOf(o) }));
}

/**
 * Two-level layout: groups are sized by the sum of their values (kept in the
 * given order), then each group's items are squarified inside it, below a
 * title strip when the group is large enough to carry one. Item areas stay
 * proportional to their values across groups (see `groupRects`).
 */
export function squarifyGroups<T>(groups: Group<T>[], rect: Rect, opts: { header: number; pad: number }): GroupTile<T>[] {
  const totals = groups.map((g) => g.items.reduce((s, d) => s + (d.value > 0 ? d.value : 0), 0));
  return groupRects(totals, rect, opts).map((o) => {
    const g = groups[o.index];
    return { key: g.key, label: g.label, x: o.x, y: o.y, w: o.w, h: o.h, header: o.header, tiles: squarify(g.items, o.inner) };
  });
}

export interface NestedTile<T> extends GroupTile<T> {
  /** second-level groups inside this one */
  children: GroupTile<T>[];
}

/**
 * Three-level layout (e.g. sector → industry → stock). Outer groups are
 * corrected against the area their leaves actually get, so leaf areas stay
 * proportional to their values across the whole map.
 */
export function squarifyNested<T>(
  groups: { key: string; label: string; children: Group<T>[] }[],
  rect: Rect,
  outer: { header: number; pad: number },
  inner: { header: number; pad: number },
): NestedTile<T>[] {
  const totals = groups.map((g) => g.children.reduce((s, c) => s + c.items.reduce((a, d) => a + (d.value > 0 ? d.value : 0), 0), 0));
  const leafArea = (i: number, r: Rect) => squarifyGroups(groups[i].children, r, inner).reduce((s, c) => s + c.tiles.reduce((a, t) => a + t.w * t.h, 0), 0);
  return groupRects(totals, rect, outer, leafArea).map((o) => {
    const g = groups[o.index];
    const children = squarifyGroups(g.children, o.inner, inner);
    return { key: g.key, label: g.label, x: o.x, y: o.y, w: o.w, h: o.h, header: o.header, tiles: children.flatMap((c) => c.tiles), children };
  });
}
