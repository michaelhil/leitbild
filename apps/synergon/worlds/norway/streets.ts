// The roads of the squares about a visitor, as the street engine takes them (Leitbild's package, packages/street in the house), read once for whoever
// has cars drive on them: the visitor's own (./drive.ts), and those about somebody who walks or flies (`Among`, below).
import { addRoads, network, street, type Box, type Parcel, type Stepper, type Stretch } from "@leitbild/street"; import { now, span } from "./trace.ts"; import { ALONE, DRIVEN, ENDS_A, ENDS_B, SIDE, YIELD_A, YIELD_B } from "./facts.ts"; import { overNet, Packs } from "./packs.ts"; import { atPlace, changer } from "./register.ts"; import type { Place } from "./along.ts"; import type { Folk } from "./folk.ts"; import { Cars, PER_KM } from "./traffic.ts"; import type { Spot } from "./visit.ts"; import { walled, walledWay } from "./walled.ts"; import { wayOf, type Way } from "./ways.ts"; import type { World } from "./world.ts";

/** Metres round the start whose junctions the engine begins with, and milliseconds a picture it is given for more of them while nobody looks yet. */
export const BEGIN = 250, FILL_MS = 16;
/** The same while somebody looks: after this many no further part is begun, and a part takes about one (measured in Oslo, three junctions each). */
export const SEEN_MS = 2;
const TICK = street.step, CM = SIDE * 100;
const PLACE = atPlace();
/** A square's roads as the engine takes them: every road ordinary cars may use and traffic keeps, whole, in the order of id and `from`; the
 *  nodes that lie in the square (south-west edges in, north-east edges out), named by their whole centimetres; lines in metres of the grid.
 *  A road that only ends, and ends at a special place, is quiet on the way there: a car that came by chance would turn round across the gate. */
export function parcelOf(i: number, j: number, ways: readonly Way[], place = PLACE): Parcel {
  const roads: Stretch[] = [], nodes = new Set<string>(), mine = (e: number, n: number) => Math.floor(e / CM) === i && Math.floor(n / CM) === j;
  for (const w of ways) {
    const s = w.street ?? 0, l = w.line, m = l.length; if (w.closed || s & ALONE || m < 4 || !DRIVEN.test(w.kind)) continue; const a = `${l[0]},${l[1]}`, b = `${l[m - 2]},${l[m - 1]}`, line: [number, number][] = [];
    for (let k = 0; k < m; k += 2) line.push([l[k]! / 100, l[k + 1]! / 100]);
    roads.push({ id: [w.id, w.from], a, b, line, kind: w.kind, ...(w.speed ? { speed: w.speed } : {}), oneway: w.oneway, round: w.round, level: w.bridge ? Math.max(1, w.layer) : w.tunnel ? Math.min(-1, w.layer) : 0,
      signs: [s & YIELD_B ? "give_way" : undefined, s & YIELD_A ? "give_way" : undefined], ends: [!!(s & ENDS_B), !!(s & ENDS_A)], ...(place ? { quiet: [!!(s & ENDS_B) && place(...line.at(-1)!), !!(s & ENDS_A) && place(...line[0]!)] as const } : {}) });
    if (mine(l[0]!, l[1]!)) nodes.add(a); if (mine(l[m - 2]!, l[m - 1]!)) nodes.add(b);
  }
  roads.sort((p, q) => p.id[0]! - q.id[0]! || p.id[1]! - q.id[1]!); return { roads, nodes: [...nodes] };
}
/** A square's roads in parts of a few junctions each: the engine takes a whole town square in 0.1 to 0.2 s, a part in a few thousandths, so
 *  that a drive goes on while the roads ahead come in. Each road comes with the first of its junctions. */
export function partsOf(p: Parcel, many = 3): Parcel[] {
  const at = new Map<string, Stretch[]>(), given = new Set<Stretch>(), out: Parcel[] = []; for (const r of p.roads) for (const k of [r.a, r.b]) { const had = at.get(k); if (had) had.push(r); else at.set(k, [r]); }
  for (let k = 0; k < p.nodes.length; k += many) { const nodes = p.nodes.slice(k, k + many), roads = new Set(nodes.flatMap((n) => at.get(n) ?? []).filter((r) => !given.has(r))); for (const r of roads) given.add(r); out.push({ roads: [...roads], nodes }); }
  const rest = p.roads.filter((r) => !given.has(r)); if (rest.length) out.push({ roads: rest, nodes: [] }); return out;
}
/** The parts of all these squares, the nearest to where a drive starts first (the ends of its own road before all), each with how far off its nearest
 *  junction lies, m: the engine begins on the first of them, and the others come in while the scenery does. */
export function nearFirst(parcels: readonly Parcel[], from: { east: number; north: number; on?: Stretch }): { off: number; part: Parcel }[] {
  const off = (key: string) => { if (from.on && (key === from.on.a || key === from.on.b)) return 0; const [e, n] = key.split(",").map(Number) as [number, number]; return Math.hypot(e / 100 - from.east, n / 100 - from.north); };
  return parcels.flatMap((p) => { const far = new Map(p.nodes.map((k) => [k, off(k)])); return partsOf({ roads: p.roads, nodes: [...p.nodes].sort((a, b) => far.get(a)! - far.get(b)!) }).map((part) => ({ off: part.nodes.length ? far.get(part.nodes[0]!)! : Infinity, part })); }).sort((a, b) => a.off - b.off);
}
/** The squares in which a square's roads end, itself left out. The engine drives a road once it knows all that meets at both its ends, and in
 *  the country the next junction can lie many squares on. */
export function endsOf(p: Parcel, i: number, j: number): [number, number][] {
  const out = new Map<string, [number, number]>(); for (const r of p.roads) for (const k of [r.a, r.b]) { const [e, n] = k.split(",").map((v) => Math.floor(Number(v) / CM)) as [number, number]; if (e !== i || n !== j) out.set(e + "/" + n, [e, n]); } return [...out.values()];
}
/** Every square's roads, once each (a square that comes again is the same), in the order they first came. */
export class Streets {
  readonly parcels = new Map<string, Parcel>(); /** All ways of those squares, for whoever goes on foot. */ readonly ways = new Map<string, readonly Way[]>(); /** The squares that are drawn or were; those read for their roads alone, while they are on their way. */ private readonly drawn = new Set<string>(); private readonly asked = new Map<string, Promise<void>>(); private packs?: Packs; /** What the special places change, as the builders have it: a road that ends at a pit ends there for the engine too. The builders say what is amiss with it. */ private readonly change = changer(undefined, () => {}); private readonly told: ((p: Parcel) => void)[] = [];
  /** `f` is told of the roads of every square that comes from now on. */
  hear(f: (p: Parcel) => void) { this.told.push(f); }
  /** Joined to the world at a go, before the go waits for any square; from then on it keeps the roads of every square that comes. */
  see(world: World) { if (this.packs) return; this.packs = new Packs(overNet(world.files.facts)); world.country.onSquare = (i, j, ways) => { void this.stood(i, j, this.take(i, j, ways)); }; }
  /** A square that is drawn, and the roads of every square its own roads end in, so that the engine can drive all of them. */
  private stood(i: number, j: number, p: Parcel) { this.drawn.add(i + "/" + j); return Promise.allSettled(endsOf(p, i, j).map(([a, b]) => this.roads(a, b))); }   // one that fails is asked for again with the next square that needs it
  private take(i: number, j: number, ways: readonly Way[]) { const key = i + "/" + j, had = this.parcels.get(key); if (had) return had; const p = parcelOf(i, j, ways); this.parcels.set(key, p); this.ways.set(key, ways); for (const f of this.told) f(p); return p; }
  /** Reads a square's roads, unless they are here or on their way. */
  roads(i: number, j: number) { const key = i + "/" + j; if (this.parcels.has(key)) return Promise.resolve(); let a = this.asked.get(key); if (!a) { a = this.packs!.facts(i, j).then((raw) => { const f = raw && this.change(raw), w = f && walled(f); this.take(i, j, f?.roads.map((r) => walledWay(wayOf(r, i, j), w!)) ?? []); }).finally(() => this.asked.delete(key)); this.asked.set(key, a); } return a; }
  /** The squares that stood before anybody asked for their roads are read for them as a square on its way is. */
  before(world: World) { return Promise.allSettled(world.country.state.squares.filter((k) => !this.drawn.has(k)).map((k) => { const [i, j] = k.split("/").map(Number) as [number, number]; return this.roads(i, j).then(() => this.stood(i, j, this.parcels.get(k)!)); })); }
  /** All that are on their way now are here. */
  come() { return Promise.allSettled(this.asked.values()); }
}

const NOBODY: ReadonlyMap<string, Place> = new Map();
/** s: somebody on foot who has stood this long at the side of the road is driven past, as a vehicle at its edge is. */ const LINGERS = 10;
/** The cars about somebody who walks or flies: an engine of their own that nobody waits for. They keep clear of the walker and drive past the visitor's
 *  car where it was left. */
export class Among {
  private S?: Stepper; private parts: { off: number; part: Parcel }[] = []; /** Every road within reach that was here at the start is in the engine. */ private ready = false; private clock = 0; private from: Spot = { east: 0, north: 0, turn: 0 }; private stood = 0; private side?: Box; readonly cars: Cars; /** Whoever was in the middle goes along with one of them now (./along.ts): it goes on, about that one, and nobody stands there. */ lent = false; get people(): ReadonlyMap<string, Place> { return this.folk?.places ?? NOBODY; }
  /** The car they go along with, while it is lent: the engine never takes it away for standing. */ rides?: string | undefined;
  /** `reach`: m, how far about it there are cars; never more than `most`; `foot`: it stands on the ground, and cars mind it; `left`: the visitor's car. */
  constructor(private readonly streets: Streets, private readonly how: { reach: number; most: number; foot: boolean }, private readonly left: () => Box | undefined = () => undefined, private readonly folk?: Folk) { this.cars = new Cars(how.most); streets.hear((p) => { if (this.S) this.parts.push(...partsOf(p).map((part) => ({ off: Infinity, part }))); }); }
  see(world: World) { this.streets.see(world); }
  /** Where somebody stands who has just got out of the visitor's car near this place: at its side away from the traffic, looking ahead past it; nothing where it was not left here. */
  out(at: Spot): Spot | undefined { const c = this.left(); if (!c || Math.hypot(c.at.east - at.east, c.at.north - at.north) > 60) return undefined; const { east, north, yaw } = c.at, r = (c.width ?? 2) / 2 + 1.2, b = c.long / 2 + 2.5; return { east: east + Math.sin(yaw) * r - Math.cos(yaw) * b, north: north - Math.cos(yaw) * r - Math.sin(yaw) * b, turn: Math.PI / 2 - yaw }; }
  begin(world: World, at: Spot) {
    if (this.lent) { this.lent = false; this.from = { ...at }; this.stood = 0; this.side = undefined; return; }
    const T = now(), R = network(); void this.streets.before(world); this.cars.clear(); this.parts = []; this.ready = false; this.clock = 0; this.stood = 0; this.side = undefined; this.from = { ...at };
    for (const p of nearFirst([...this.streets.parcels.values()], at)) if (p.off <= BEGIN) addRoads(R, p.part); else this.parts.push(p);
    this.S = street.begin({ roads: R, seed: "visit", cars: 0, things: [], perKm: PER_KM, most: this.how.most }); span("among.street", T);
  }
  leave() { if (this.lent) return; this.cars.clear(); this.folk?.clear(); this.S = undefined; this.parts = []; }
  /** One picture, `dt` s after the last, with the visitor `at` a place. The first cars are spread over the roads that are here, so they come once all of those within reach are in the engine. */
  step(world: World, dt: number, at: Spot) {
    const S = this.S; if (!S) return; const unseen = world.pieces.unseen, T = now(), until = performance.now() + (unseen ? FILL_MS : SEEN_MS);
    if (this.parts.length && (dt || unseen)) { do try { S.fill(this.parts.shift()!.part); } catch (e) { console.warn(e); } while (this.parts.length && performance.now() < until); span("among.street", T); }
    this.ready ||= !this.parts.length || this.parts[0]!.off > this.how.reach; if (!dt || !this.ready) return;
    for (this.clock += dt; this.clock >= TICK; this.clock -= TICK) {
      const foot = this.how.foot && !this.lent, v = Math.hypot(at.east - this.from.east, at.north - this.from.north) / TICK, car = this.left(); this.from = { ...at }; this.stood = v > .1 ? 0 : this.stood + TICK; if (!this.stood) this.side = undefined;
      const me: Box = { at: { east: at.east, north: at.north, yaw: Math.PI / 2 - at.turn }, long: .6, width: .6, speed: v }; if (this.stood >= LINGERS) this.side ??= beside(this.streets.parcels.values(), me);
      S.wake([{ east: at.east, north: at.north, radius: this.how.reach }], this.lent && this.rides ? [{ east: at.east, north: at.north, radius: 0, rides: this.rides }] : []); const about = [...(foot ? [me] : []), ...(car ? [car] : [])], onFoot = this.folk?.step(world, at, about) ?? [], { rows } = S.step([], [...(foot ? [this.side ?? me] : []), ...(car ? [car] : []), ...onFoot]); this.cars.hear(world, S, rows, ""); this.folk?.told(rows);
    }
    this.cars.show(world, Math.min(1, this.clock / TICK), dt); this.folk?.show(world, Math.min(1, this.clock / TICK));
  }
}
/** Somebody who stands on the road, told as one who stands at its edge, headed as the traffic on that side goes; in the middle of the road or
 *  of a lane, where a car that passes would touch them, or beside the road, they stay what they are, and the cars wait. */
export function beside(parcels: Iterable<Parcel>, me: Box): Box { const s = sideOf(parcels, me.at); return !s || s.right < 1.9 ? me : { ...me, at: { ...me.at, yaw: s.yaw }, road: {} }; }
/** Of the road a place is on, or within 6 m of: how far right of its middle the place is, m, and where the traffic on that side goes. */
export function sideOf(parcels: Iterable<Parcel>, { east, north }: { east: number; north: number }) {
  let best = { d: 6, right: 0, yaw: 0, oneway: 0 };
  for (const p of parcels) for (const r of p.roads) for (let k = 1; k < r.line.length; k++) { const [ax, ay] = r.line[k - 1]!, [bx, by] = r.line[k]!, dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, u = Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) / (L * L))), d = Math.hypot(ax + dx * u - east, ay + dy * u - north); if (d < best.d) best = { d, right: ((east - ax) * dy - (north - ay) * dx) / L, yaw: Math.atan2(dy, dx), oneway: r.oneway ?? 0 }; }
  const on = best.oneway || (best.right > 0 ? 1 : -1); return best.d === 6 ? undefined : { right: best.right * on, yaw: on > 0 ? best.yaw : best.yaw + Math.PI, oneway: !!best.oneway };
}
