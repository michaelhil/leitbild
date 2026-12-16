// What a visitor's builder would otherwise search for on every visit, found once when the release is built: the cars' ways and
// starts, and the people's walks. Packed as a small JSON head and the ways' numbers, exactly as found; the drive from them is the same.
import { ground, setGround, type P, type Place } from "./data.ts";
import { prepare } from "./squares.ts";
import { wallsNear } from "./drive.ts";
import { routes, type Routes } from "./traffic.ts";
import { walkers, type Walkers } from "./walkers.ts";

export interface Moves { routes: Routes; walkers: Walkers }

/** The searches of a visitor's builder (no own car), on the place, its heights and its number of cars (where.json): one function for the
 *  release now, and for any piece of land that is made while somebody looks at it later. */
export function findMoves(place: Place & { focus: P; base: number }, heights: Int16Array, cars: number): Moves {
  setGround(heights, place.base); const plan = prepare(place, place.focus), near = wallsNear(place.houses), clear = wallsNear(place.houses, plan.kerbside);
  const found = routes(place.roads, plan.houses.map((q) => q.m), ground, clear, near, plan.bridges, undefined, cars, place.things.filter((q) => q.kind === "yield").map((q) => q.p));
  return { routes: found, walkers: walkers(plan, place.roads, ground, near, undefined, undefined, true) };
}

/** Into one buffer: the head's length (4 bytes), the head, nothing up to a whole four bytes, then every way's numbers in the head's order.
 *  Only the walks somebody walks are kept, numbered anew. */
export function packMoves({ routes: r, walkers: w }: Moves): Uint8Array {
  const used = [...new Set(w.people.map((p) => p.walk))].sort((a, b) => a - b), to = new Map(used.map((k, i) => [k, i])), blocks: Float32Array[] = [];
  const courses = r.courses.map((c) => { blocks.push(c.path, c.v, c.rank); return { closed: c.closed, n: [c.path.length, c.v.length, c.rank.length] }; });
  const walks = used.map((k) => { const a = w.walks[k]!; blocks.push(a.path); return { long: a.long, n: a.path.length }; });
  const head = new TextEncoder().encode(JSON.stringify({ courses, list: r.list, cars: r.cars, none: r.none, walks, people: w.people.map((p) => ({ ...p, walk: to.get(p.walk)! })) }));
  const at = 4 + Math.ceil(head.length / 4) * 4, out = new Uint8Array(at + blocks.reduce((s, b) => s + b.byteLength, 0)); new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4);
  let k = at; for (const b of blocks) { out.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), k); k += b.byteLength; }
  return out;
}

/** Back from the buffer; every array its own copy, so that one can be handed on without the others. */
export function readMoves(buf: ArrayBuffer): Moves {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  let k = 4 + Math.ceil(n / 4) * 4; const next = (m: number) => { const a = new Float32Array(buf, k, m).slice(); k += m * 4; return a; };
  const courses = head.courses.map((c: { closed: boolean; n: [number, number, number] }) => ({ path: next(c.n[0]), v: next(c.n[1]), rank: next(c.n[2]), closed: c.closed }));
  const walks = head.walks.map((w: { long: number; n: number }) => ({ path: next(w.n), long: w.long }));
  if (k !== buf.byteLength) throw new Error("moves: the file does not match its head");
  return { routes: { courses, list: head.list, cars: head.cars, ...(head.none && { none: true as const }) }, walkers: { walks, people: head.people } };
}
