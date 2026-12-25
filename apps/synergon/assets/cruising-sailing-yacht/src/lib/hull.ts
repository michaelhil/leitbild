// A yacht's hull, deck, cabin roof and cockpit as one shell with a wall: sections along the boat, each a ring of the same stops, between an outer
// and an inner skin. Every size is an argument. x ahead, y to port, z up; the sections stand across the boat.
import type { Kit, Mesh, Part } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";

export type Line = readonly (readonly [number, number])[];
/** A smooth line through points that never overshoots them: y at x. */
export function curve(pts: Line): (x: number) => number {
  const n = pts.length, h = pts.slice(1).map((p, i) => p[0] - pts[i]![0]), d = pts.slice(1).map((p, i) => (p[1] - pts[i]![1]) / h[i]!);
  const m = pts.map((_, i) => (i === 0 ? d[0]! : i === n - 1 ? d[n - 2]! : d[i - 1]! * d[i]! <= 0 ? 0 : (d[i - 1]! + d[i]!) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i]! / d[i]!, b = m[i + 1]! / d[i]!, s = a * a + b * b; if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]!; m[i + 1] = t * b * d[i]!; }
  }
  return (x) => {
    let i = pts.findIndex((p) => p[0] > x) - 1; if (i < 0) i = x < pts[0]![0] ? 0 : n - 2;
    const t = (x - pts[i]![0]) / h[i]!, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i]![1] + (t3 - 2 * t2 + t) * h[i]! * m[i]! + (3 * t2 - 2 * t3) * pts[i + 1]![1] + (t3 - t2) * h[i]! * m[i + 1]!;
  };
}

export interface Hull {
  /** Half the breadth at the deck's edge, the deck's edge above the water, the bottom's middle line, and how full a section is (2 a half ellipse, more is boxier), each along the boat. */
  breadth: Line; sheer: Line; keel: Line; fullness: Line;
  /** Where sections are drawn, stern to bow. Two close together make a wall across the boat. */
  stations: readonly number[];
  /** Cells of half a section: under the paint line, and between it and the stripe. */
  cells: readonly [number, number];
  /** The bottom paint reaches so far above the water; the stripe lies between these two depths below the deck's edge. */
  paint: number; stripe: readonly [number, number];
  /** Wall thickness, and how much the deck rises to its middle. */
  shell: number; camber: number;
  /** The cabin roof: from where to where, its height above the deck along the boat, the side deck's width along the boat, how far its side leans in, its crown, and where its windows are. */
  roof: { height: Line; deck: Line; lean: number; crown: number; windows: readonly [number, number] };
  /** The cockpit: aft of here. Levels of sole, seats and coaming top above the water; the side deck's width beside it; the coaming's width and how far its two faces lean; benches as [from, to, front edge]. */
  pit: { from: number; sole: number; seat: number; coaming: number; deck: number; rim: readonly [number, number, number]; benches: readonly (readonly [number, number, number])[] };
}

const TOP = 7;   // cells from the deck's edge to the middle
/** What a cell of the shell is painted with. */
export type Paint = "bottom" | "side" | "stripe" | "deck" | "wood" | "window";

export function hull(h: Hull) {
  const breadth = curve(h.breadth), sheer = curve(h.sheer), keel = curve(h.keel), full = curve(h.fullness), roofHigh = curve(h.roof.height), sideDeck = curve(h.roof.deck);
  const [nb, ns] = h.cells, half = nb + ns + 2 + TOP, highest = Math.max(...h.roof.height.map((p) => p[1]));
  const inPit = (x: number) => x < h.pit.from;
  /** The side of a section at height z: the angle of its point, a quarter turn at the bottom's middle, nought at the deck's edge. */
  const angle = (x: number, z: number) => { const zs = sheer(x), D = zs - keel(x); return Math.asin(Math.min(1, Math.max(0, (zs - z) / D)) ** (full(x) / 2)); };
  const side = (x: number, a: number): Vec2 => { const e = 2 / full(x), zs = sheer(x); return [breadth(x) * Math.cos(a) ** e, zs - (zs - keel(x)) * Math.sin(a) ** e]; };
  const deck = (x: number, y: number) => sheer(x) + h.camber * (1 - (y / breadth(x)) ** 2);
  /** The top of a section from the deck's edge to the middle: eight stops. */
  function top(x: number): Vec2[] {
    const B = breadth(x);
    if (inPit(x)) {
      const p = h.pit, [wide, out, inn] = p.rim, yo = B - p.deck, bench = p.benches.find(([a, b]) => x >= a && x < b), back = yo - out - wide - inn, front = bench ? Math.min(bench[2], back) : back;
      return [[B, sheer(x)], [yo, deck(x, yo)], [yo - out, p.coaming], [yo - out - wide, p.coaming], [back, p.seat], [front, p.seat], [front, p.sole], [0, p.sole]];
    }
    const up = roofHigh(x), share = up / highest, yc = Math.max(B - sideDeck(x), B / 2), ye = yc - h.roof.lean * share;
    return [[B, sheer(x)], [yc, deck(x, yc)], ...Array.from({ length: TOP - 1 }, (_, k): Vec2 => { const f = 1 - k / (TOP - 2), y = ye * f; return [y, deck(x, y) + up + h.roof.crown * share * (1 - f * f)]; })];
  }
  /** Half a section, port side: from the bottom's middle up the side and over the top to the middle. */
  function ring(x: number): Vec2[] {
    const zs = sheer(x), aPaint = angle(x, h.paint), a1 = angle(x, zs - h.stripe[0]), a2 = angle(x, zs - h.stripe[1]), out: Vec2[] = [];
    for (let i = 0; i < nb; i++) out.push(side(x, Math.PI / 2 + (aPaint - Math.PI / 2) * (i / nb)));
    for (let i = 0; i < ns; i++) out.push(side(x, aPaint + (a1 - aPaint) * (i / ns)));
    out.push(side(x, a1), side(x, a2), ...top(x));
    return out;
  }
  /** The same ring, drawn inward by the wall's thickness. */
  function inner(x: number, r: Vec2[]): Vec2[] {
    const t = Math.min(h.shell, breadth(x) / 4), n = r.length, apart = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-7;
    return r.map((p, i) => {
      // the neighbours that are not at the same place; beyond the ends, the mirror image
      let a: Vec2 | undefined, b: Vec2 | undefined;
      for (let k = i - 1; !a; k--) { const q: Vec2 = k < 0 ? [-r[-k]![0], r[-k]![1]] : r[k]!; if (apart(q, p) || k < -n) a = q; }
      for (let k = i + 1; !b; k++) { const q: Vec2 = k >= n ? [-r[2 * n - 2 - k]![0], r[2 * n - 2 - k]![1]] : r[k]!; if (apart(q, p) || k > 2 * n) b = q; }
      const u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(u[0]!, u[1]!) || 1, lv = Math.hypot(v[0]!, v[1]!) || 1;
      // the ring runs clockwise seen from astern (y to the right... port), so inward is to the left of its way
      const nu = [-u[1]! / lu, u[0]! / lu], nv = [-v[1]! / lv, v[0]! / lv], m = [nu[0]! + nv[0]!, nu[1]! + nv[1]!], l = m[0]! * m[0]! + m[1]! * m[1]!, k = l < 1e-9 ? 0 : Math.min(2, 2 / l) * t;
      return [Math.max(0, p[0] + m[0]! * k), p[1] + m[1]! * k] as Vec2;
    });
  }
  const paintOf = (cell: number, x: number): Paint => {
    if (cell < nb) return "bottom"; if (cell < nb + ns) return "side"; if (cell === nb + ns) return "stripe"; if (cell === nb + ns + 1) return "side";
    const c = cell - (nb + ns + 2);
    if (inPit(x)) return c === 4 || c === 6 ? "wood" : "deck";
    return c === 1 && x > h.roof.windows[0] && x < h.roof.windows[1] ? "window" : "deck";
  };
  return { half, ring, inner, paintOf, breadth, sheer, keel, deck, inPit };
}

/** The shell as parts, one for each paint. `face`: only the outer skin, for a version that is never cut. */
export function shell(k: Kit, h: Hull, materials: Record<Paint, string>, face = false): Part[] {
  const s = hull(h), xs = h.stations, rings = xs.map((x) => s.ring(x)), inners = xs.map((x, j) => s.inner(x, rings[j]!)), nu = 2 * s.half;
  const at = (i: number, j: number, sd: 0 | 1): Vec3 => { const st = i <= s.half ? i : nu - i, p = (sd ? rings : inners)[j]![st]!; return [xs[j]!, i <= s.half ? p[0] : -p[0], p[1]]; };
  const paint = (i: number, j: number) => s.paintOf(i < s.half ? i : nu - 1 - i, (xs[j]! + xs[j + 1]!) / 2);
  return (Object.keys(materials) as Paint[]).flatMap((m): Part[] => {
    let any = false; for (let i = 0; i < nu && !any; i++) for (let j = 0; j < xs.length - 1; j++) if (paint(i, j) === m) { any = true; break; }
    return any ? [k.part(materials[m], lattice(nu, xs.length - 1, at, { wrap: true, open: (i, j) => paint(i, j) !== m, crease: 40, ...(face ? { face: 1 as const } : {}) }))] : [];
  });
}

/** The plate that closes the shell at one of its stations: the section's outline, as thick as the wall. `within`: inside the wall, so that no face of it lies in one of the shell's. */
export function plate(k: Kit, h: Hull, x: number, ahead: boolean, within = false): Mesh {
  const s = hull(h), r = within ? s.inner(x, s.ring(x)) : s.ring(x), outline: Vec2[] = [...r, ...r.slice(1, -1).reverse().map(([y, z]): Vec2 => [-y, z])];
  const clean = outline.filter((p, i) => { const q = outline[(i + 1) % outline.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
  // the outline lies in y and z; extrude pushes it up its own third axis, and a third of a turn about the line through all three brings each axis onto the next
  const turned = k.rotate(k.extrude(clean, h.shell), [1, 1, 1], (2 * Math.PI) / 3);
  return k.translate(turned, [ahead ? x - h.shell : x, 0, 0]);
}

/** A bulkhead: a plate across the boat that fills the inside of the shell at x. */
export function bulkhead(k: Kit, h: Hull, x: number, thick: number): Mesh {
  const s = hull(h), r = s.inner(x, s.ring(x)), outline: Vec2[] = [...r, ...r.slice(1, -1).reverse().map(([y, z]): Vec2 => [-y, z])];
  const clean = outline.filter((p, i) => { const q = outline[(i + 1) % outline.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
  return k.translate(k.rotate(k.extrude(clean, thick), [1, 1, 1], (2 * Math.PI) / 3), [x - thick / 2, 0, 0]);
}

/** Half the breadth of the inside at height z, at x: where a floor ends. */
export function insideAt(h: Hull, x: number, z: number): number {
  const s = hull(h), r = s.inner(x, s.ring(x)); let y = 0;
  for (let i = 0; i + 1 < r.length; i++) { const [a, b] = [r[i]!, r[i + 1]!]; if ((a[1] - z) * (b[1] - z) <= 0 && a[1] !== b[1] && b[1] > a[1]) { y = a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]); break; } }
  return y;
}

/** What the shell pushes aside below the water, in cubic metres, and how long and wide it is there. */
export function afloat(h: Hull, steps: number): { volume: number; length: number; breadth: number } {
  const s = hull(h), x0 = h.stations[0]!, x1 = h.stations.at(-1)!, dx = (x1 - x0) / steps; let volume = 0, first = NaN, last = NaN, breadth = 0;
  for (let i = 0; i < steps; i++) {
    const x = x0 + (i + 1 / 2) * dx, r = s.ring(x); let area = 0, wide = 0;
    for (let j = 0; j + 1 < r.length; j++) { let [y0, a] = r[j]!, [y1, b] = r[j + 1]!; if (a >= 0 || b <= a) break; if (b > 0) { y1 = y0 + ((y1 - y0) * -a) / (b - a); b = 0; } area += ((y1 - y0) * -(a + b)) / 2; wide = y1; }
    volume += 2 * area * dx; if (wide > 0) { if (Number.isNaN(first)) first = x; last = x; } breadth = Math.max(breadth, 2 * wide);
  }
  return { volume, length: last - first + dx, breadth };
}
