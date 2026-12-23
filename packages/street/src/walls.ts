// Which ways lead through a house: the map draws some footways through an archway or a corner, and the edge of some narrow streets lies inside a
// wall as drawn. Nobody walks there (./people.ts); cars drive on as before.
import { WIDE } from "./roads.ts";

/** A way as it lies on the map: its line in centimetres, in the same frame as the walls. */
export interface Drawn { id: number; from: number; kind: string; bridge: boolean; tunnel: boolean; line: ArrayLike<number> }
const wideOf = (kind: string) => kind.endsWith("_link") ? kind === "tertiary_link" ? 5.5 : 6 : WIDE[kind];

/** m: the cells the walls are looked up in; how far outside a street's edge and beside a footway's middle people walk (people.ts EDGE and RIGHT). */ const CELL = 16, EDGE = .4, ASIDE = .35, ROOM = [1, 2];
/** On which sides somebody who walks along a way comes through a wall: 1 going on along its line, 2 going back; a footway has both or none, and 4 where a wall is within 2 m on its right, 8 on its left: people have no room there to keep off a road it is drawn on. Ways without are left out. */
export function walled(roads: readonly Drawn[], houses: Iterable<ArrayLike<number>>): Map<string, number> {
  const walls: number[] = [], cells = new Map<number, number[]>(), out = new Map<string, number>(), key = (x: number, y: number) => (Math.floor(x / CELL) + 4096) * 8192 + Math.floor(y / CELL) + 4096;
  const over = (ax: number, ay: number, bx: number, by: number, f: (k: number) => boolean | void) => { for (let x = Math.floor(Math.min(ax, bx) / CELL) * CELL; x <= Math.max(ax, bx); x += CELL) for (let y = Math.floor(Math.min(ay, by) / CELL) * CELL; y <= Math.max(ay, by); y += CELL) if (f(key(x, y))) return true; return false; };
  for (const ring of houses) for (let k = 0, m = ring.length; k < m; k += 2) { const a = ring[k]! / 100, b = ring[k + 1]! / 100, c = ring[(k + 2) % m]! / 100, d = ring[(k + 3) % m]! / 100, id = walls.length; if (a === c && b === d) continue; walls.push(a, b, c, d); over(a, b, c, d, (q) => { const l = cells.get(q); if (l) l.push(id); else cells.set(q, [id]); }); }
  const side = (px: number, py: number, qx: number, qy: number, x: number, y: number) => (qx - px) * (y - py) - (qy - py) * (x - px);
  /** Whether the piece from one point to the other meets a wall. */
  const meets = (px: number, py: number, qx: number, qy: number) => over(px, py, qx, qy, (c) => cells.get(c)?.some((w) => { const a = walls[w]!, b = walls[w + 1]!, d = walls[w + 2]!, e = walls[w + 3]!; return side(px, py, qx, qy, a, b) > 0 !== side(px, py, qx, qy, d, e) > 0 && side(a, b, d, e, px, py) > 0 !== side(a, b, d, e, qx, qy) > 0; }));
  /** Whether a way's line, `off` m to its right, does. */
  const through = (r: Drawn, off: number) => { const l = r.line; for (let k = 2; k < l.length; k += 2) { const ax = l[k - 2]! / 100, ay = l[k - 1]! / 100, bx = l[k]! / 100, by = l[k + 1]! / 100, d = Math.hypot(bx - ax, by - ay) || 1, u = (by - ay) / d * off, v = -(bx - ax) / d * off; if (meets(ax + u, ay + v, bx + u, by + v)) return true; } return false; };
  for (const r of roads) { if (r.bridge || r.tunnel) continue; const w = wideOf(r.kind), b = w ? (through(r, w / 2 + EDGE) ? 1 : 0) + (through(r, -w / 2 - EDGE) ? 2 : 0) : (through(r, ASIDE) || through(r, -ASIDE) ? 3 : 0) + (ROOM.some((m) => through(r, m)) ? 4 : 0) + (ROOM.some((m) => through(r, -m)) ? 8 : 0); if (b) out.set(`${r.id}:${r.from}`, b); }
  return out;
}
