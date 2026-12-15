// Where the cells stand. The far rack (toward -X) holds the cell that is changed; the near one is the same, turned half round. Current runs
// along one row of a rack and back along the other. A cell has its plus posts on one side and its minus posts on the other, so each is turned
// half round against the one before it, and the bars of a joint lie on one side of the row, by turns on the one and the other.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { extrude, merge, place, rotate } from "../../../generator/lattice.ts";

export type C = Parameters<GroupModule["components"][string]>[0];
export const FAR = 0, NEAR = 1, FRONT = 0, BACK = 1;
/** One of the sixty: its rack, its row, which of the row (from 0, along y), the middle of its underside, and its turn about the upright axis. */
export interface Cell { rack: number; row: number; nth: number; at: Vec3; turn: number; changed: boolean }

/** The racks are made with x across the aisle (the far rack toward -x) and y along them; the model has them along X, the far rack toward +Y,
 *  and its origin under the middle of the far rack's front row, so that a cut through it goes across the plates of that row. */
export const toModel = (c: C, parts: Part | Part[]): Part[] => [parts].flat().map((p) => ({ ...p, mesh: place(rotate(p.mesh, [0, 0, 1], -Math.PI / 2), [0, -(c.p("rack.aisle") / 2 + (c.arr("rack.rows") as number[])[0]!), 0]) }));
/** A place given out from a rack's front, along its middle, and up. */
export const spot = (c: C, rack: number, out: number, along: number, z: number): Vec3 => [(rack === FAR ? -1 : 1) * (c.p("rack.aisle") / 2 + out), c.p("rack.middle") + along, z];
/** A mesh made for a rack (x toward the aisle from its front, y along it), brought to that rack. */
export const toRack = (c: C, rack: number, m: Mesh): Mesh => place(rack === FAR ? m : rotate(m, [0, 0, 1], Math.PI), spot(c, rack, 0, 0, 0));
export const pitch = (c: C) => (c.arr("cell.size") as number[])[0]! + c.p("cell.gap");
/** Along a row: the middle of cell `nth`, or of the gap after it with half a step more. */
export const along = (c: C, nth: number) => (nth - (c.p("cell.in_row") - 1) / 2) * pitch(c);
/** Which way the current runs along a row: from its first cell to its last. */
export const way = (rack: number, row: number) => (row === (rack === FAR ? FRONT : BACK) ? 1 : -1);
/** Where a cell of a row comes in the current's order, from 0. */
const order = (c: C, rack: number, row: number, nth: number) => (way(rack, row) > 0 ? nth : c.p("cell.in_row") - 1 - nth);
export function cells(c: C): Cell[] {
  const rows = c.arr("rack.rows") as number[], shelf = c.arr("rack.shelf") as number[], n = c.p("cell.in_row");
  return [FAR, NEAR].flatMap((rack) => [FRONT, BACK].flatMap((row) => Array.from({ length: n }, (_, nth) => ({
    rack, row, nth, at: spot(c, rack, rows[row]!, along(c, nth), shelf[row]!), turn: (way(rack, row) * Math.PI) / 2 + (order(c, rack, row, nth) % 2) * Math.PI, changed: rack === FAR && row === BACK && nth === c.p("cell.changed") - 1 }))));
}
/** Which way across the racks (x, 1 or -1) the plus posts of a cell look: they are at -y of its own frame. */
export const plusSide = (q: Cell) => Math.sign(Math.round(Math.sin(q.turn)));
/** The side of the bars between cell `nth` of a row and the next one along it: where the plus posts of the one the current reaches first are. */
export function jointSide(c: C, rack: number, row: number, nth: number): number {
  const first = way(rack, row) > 0 ? nth : nth + 1;
  return Math.sign(Math.round(Math.sin((way(rack, row) * Math.PI) / 2 + (order(c, rack, row, first) % 2) * Math.PI)));
}
/** The cell at one end of a row (`end` -1 or 1 along it), and the side of its two posts that no bar joins to a neighbour. */
export function free(c: C, rack: number, row: number, end: number): { cell: Cell; side: number } {
  const n = c.p("cell.in_row"), nth = end > 0 ? n - 1 : 0, cell = cells(c).find((q) => q.rack === rack && q.row === row && q.nth === nth)!;
  return { cell, side: -jointSide(c, rack, row, end > 0 ? n - 2 : 0) };
}
/** A mesh made for one cell, at each of these. */
export const atCells = (m: Mesh, list: readonly Cell[]): Mesh => merge(list.map((q) => place(rotate(m, [0, 0, 1], q.turn), q.at)));

/** A box given by its limits. */
export const block = (c: C, x: readonly number[], y: readonly number[], z: readonly number[], bevel = 0) => place(c.kit.box(x[1]! - x[0]!, y[1]! - y[0]!, z[1]! - z[0]!, { bevel }), [(x[0]! + x[1]!) / 2, (y[0]! + y[1]!) / 2, z[0]!]);
/** An outline in y and z, pushed along x from x0 to x1. */
export const alongX = (m: Mesh, x0: number): Mesh => place(rotate(rotate(m, [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [x0, 0, 0]);
/** An outline in x and z, pushed along y from y0 (upright plates that face the aisle or the wall). */
export const alongY = (m: Mesh, y1: number): Mesh => place(rotate(m, [1, 0, 0], Math.PI / 2), [0, y1, 0]);
/** The square of a size round a middle. */
export const square = (x: number, y: number, w: number, d = w): Vec2[] => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]];
export const sixSided = (flats: number): Vec2[] => Array.from({ length: 6 }, (_, i) => [(flats / Math.sqrt(3)) * Math.cos((i * Math.PI) / 3), (flats / Math.sqrt(3)) * Math.sin((i * Math.PI) / 3)]);
export { extrude, merge, place, rotate };

/** A closed solid on z = 0 with few points, for what is drawn hundreds of times: its base, and its top without `lit`, lie against something and
 *  take the points of the sides, whose normals lean a little that way. `round`: the sides are one round face, not flat ones. */
export function stub(outline: Vec2[], h: number, o: { round?: boolean; lit?: boolean } = {}): Mesh {
  const n = outline.length, m: Mesh = { positions: [], normals: [], indices: [] }, next = (i: number) => (i + 1) % n, lit = o.lit ?? true;
  const add = (p: Vec2, z: number, q: Vec3) => { m.positions.push(p[0], p[1], z); m.normals.push(...q); return m.positions.length / 3 - 1; };
  const out = (i: number): Vec2 => { const a = outline[i]!, b = outline[next(i)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; };
  const low: number[] = [], high: number[] = [], lean = 1 / 10, r = Math.hypot(1, lean), bent = ([x, y]: Vec2, s: number): Vec3 => [x / r, y / r, (s * lean) / r], up = lit ? 0 : 1;
  outline.forEach((p, i) => {
    const q = out(i), before = out((i + n - 1) % n), l = Math.hypot(q[0] + before[0], q[1] + before[1]);
    if (o.round) { const at: Vec2 = [(q[0] + before[0]) / l, (q[1] + before[1]) / l]; low.push(add(p, 0, bent(at, -1))); high.push(add(p, h, up ? bent(at, 1) : [...at, 0])); }
    else { const e = outline[next(i)]!, hi: Vec3 = up ? bent(q, 1) : [...q, 0], a = add(p, 0, bent(q, -1)), b = add(e, 0, bent(q, -1)), c = add(e, h, hi), d = add(p, h, hi); low.push(a); high.push(d); m.indices.push(a, b, c, a, c, d); }
  });
  if (o.round) low.forEach((a, i) => m.indices.push(a, low[next(i)]!, high[next(i)]!, a, high[next(i)]!, high[i]!));
  const top = lit ? outline.map((p) => add(p, h, [0, 0, 1])) : high;
  for (let i = 1; i + 1 < n; i++) m.indices.push(top[0]!, top[i]!, top[i + 1]!, low[0]!, low[i + 1]!, low[i]!);
  return m;
}
/** The same for a box given by its limits. */
export const post = (x: readonly number[], y: readonly number[], z: readonly number[], lit = true) => place(stub(square((x[0]! + x[1]!) / 2, (y[0]! + y[1]!) / 2, x[1]! - x[0]!, y[1]! - y[0]!), z[1]! - z[0]!, { lit }), [0, 0, z[0]!]);
/** A plate across y whose upper rim is lit as if rounded: sixteen points instead of twenty-four. */
export function sheet(x: readonly number[], y: readonly number[], z: readonly number[]): Mesh {
  const m: Mesh = { positions: [], normals: [], indices: [] }, add = (p: Vec3, q: Vec3) => { m.positions.push(...p); m.normals.push(...q); return m.positions.length / 3 - 1; }, r = Math.SQRT1_2;
  for (const s of [0, 1]) { const q: Vec3 = [0, s ? 1 : -1, 0], a = [[s, 0], [1 - s, 0], [1 - s, 1], [s, 1]].map(([i, k]) => add([x[i!]!, y[s]!, z[k!]!], q)) as [number, number, number, number]; m.indices.push(a[0], a[1], a[2], a[0], a[2], a[3]); }
  const side = [0, 1].map((i) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([j, k]) => add([x[i]!, y[j!]!, z[k!]!], k ? [i ? r : -r, 0, r] : [i ? 1 : -1, 0, 0]))) as [number, number, number, number][], [a, b] = side as [[number, number, number, number], [number, number, number, number]];
  m.indices.push(a[0], a[2], a[1], a[0], a[3], a[2], b[0], b[1], b[2], b[0], b[2], b[3], a[3], b[3], b[2], a[3], b[2], a[2], a[0], a[1], b[1], a[0], b[1], b[0]);
  return m;
}
/** A thin line lying on a face, on z = 0: eight points. */
export function strip(x: number, y: number, h: number): Mesh {
  const at = square(0, 0, x, y), m: Mesh = { positions: [], normals: [], indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7] }, s = 7 / 10, d = Math.sqrt(1 - 2 * s * s);
  for (const [z, n] of [[0, -1], [h, 1]] as const) for (const p of at) { m.positions.push(...p, z); m.normals.push(...(n > 0 ? [0, 0, 1] : [Math.sign(p[0]) * s, Math.sign(p[1]) * s, -d])); }
  for (const i of [0, 1, 2, 3]) { const j = (i + 1) % 4; m.indices.push(i, j, 4 + j, i, 4 + j, 4 + i); }
  return m;
}
