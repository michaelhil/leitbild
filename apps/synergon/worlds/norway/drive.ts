// Driving: the third way of getting about (./visit.ts), the visitor's own car, alone. The street engine (Leitbild's package, packages/street
// in the house) drives it through its public calls only: this page hands it the roads square by square, steps it ten times a second
// and draws the moment between the last two steps, at the height of the road the car is on (country.onRoad: a bridge's deck, a tunnel's
// floor). The keys, the words and the table are the engine's (hands.ts). A lone visitor's car is no shared scene, so it runs in the page;
// traffic and shared drives come from the server (coordinator, 18 December).
import { addRoads, CAR, Hands as Hand, network, street, type HandsOut, type Input, type Parcel, type Row, type Stepper, type Stretch } from "@leitbild/street"; import { onKeyboard } from "../../packages/bar/input.ts"; import type { Control, Reading } from "../../shared/simulation.ts";
import { now, span } from "./trace.ts"; import { ALONE, DRIVEN, ENDS_A, ENDS_B, SIDE, YIELD_A, YIELD_B } from "./facts.ts"; import type { Hands, Look, Spot, Way as Going } from "./visit.ts"; import { overNet, Packs } from "./packs.ts"; import { pointAlong, wayKey, wayOf, type Way } from "./ways.ts"; import { choices, vehicle, type Vehicle } from "./vehicle.ts"; import type { World } from "./world.ts"; import { settings } from "./settings.ts";

/** Metres round the start whose junctions the engine begins with, and milliseconds a picture it is given for more of them while nobody looks yet. */
const BEGIN = 250, FILL_MS = 16;
const ME = "me", TICK = street.step, CM = SIDE * 100, REACH = 30;
/** Where each of a played vehicle's readings stands in its row, by the reading's id, and the lamp groups of the one that lights lamps: a bit each. */
const READS = street.plays["road-vehicle"].readings, AT = Object.fromEntries(READS.map((r, k) => [r.id, k])) as Record<string, number>, LAMPS = READS.find((r) => Array.isArray(r.lamps)), GROUPS = (LAMPS?.lamps ?? []) as readonly string[];
/** A square's roads as the engine takes them: every road ordinary cars may use and traffic keeps, whole, in the order of id and `from`; the
 *  nodes that lie in the square (south-west edges in, north-east edges out), named by their whole centimetres; lines in metres of the grid. */
export function parcelOf(i: number, j: number, ways: readonly Way[]): Parcel {
  const roads: Stretch[] = [], nodes = new Set<string>(), mine = (e: number, n: number) => Math.floor(e / CM) === i && Math.floor(n / CM) === j;
  for (const w of ways) {
    const s = w.street ?? 0, l = w.line, m = l.length; if (w.closed || s & ALONE || m < 4 || !DRIVEN.test(w.kind)) continue; const a = `${l[0]},${l[1]}`, b = `${l[m - 2]},${l[m - 1]}`, line: [number, number][] = [];
    for (let k = 0; k < m; k += 2) line.push([l[k]! / 100, l[k + 1]! / 100]);
    roads.push({ id: [w.id, w.from], a, b, line, kind: w.kind, ...(w.speed ? { speed: w.speed } : {}), oneway: w.oneway, round: w.round, level: w.bridge ? Math.max(1, w.layer) : w.tunnel ? Math.min(-1, w.layer) : 0,
      signs: [s & YIELD_B ? "give_way" : undefined, s & YIELD_A ? "give_way" : undefined], ends: [!!(s & ENDS_B), !!(s & ENDS_A)] });
    if (mine(l[0]!, l[1]!)) nodes.add(a); if (mine(l[m - 2]!, l[m - 1]!)) nodes.add(b);
  }
  roads.sort((p, q) => p.id[0]! - q.id[0]! || p.id[1]! - q.id[1]!); return { roads, nodes: [...nodes] };
}
/** A square's roads in parts of a few junctions each: the engine takes a whole town square in 0.1 to 0.2 s, a part in a few thousandths, so
 *  that a drive goes on while the roads ahead come in. Each road comes with the first of its junctions. */
export function partsOf(p: Parcel, many = 12): Parcel[] {
  const at = new Map<string, Stretch[]>(), given = new Set<Stretch>(), out: Parcel[] = []; for (const r of p.roads) for (const k of [r.a, r.b]) { const had = at.get(k); if (had) had.push(r); else at.set(k, [r]); }
  for (let k = 0; k < p.nodes.length; k += many) { const nodes = p.nodes.slice(k, k + many), roads = new Set(nodes.flatMap((n) => at.get(n) ?? []).filter((r) => !given.has(r))); for (const r of roads) given.add(r); out.push({ roads: [...roads], nodes }); }
  const rest = p.roads.filter((r) => !given.has(r)); if (rest.length) out.push({ roads: rest, nodes: [] }); return out;
}
/** The parts of all these squares, the nearest to where a drive starts first (the ends of its own road before all), each with how far off its nearest
 *  junction lies, m: the engine begins on the first of them, and the others come in while the scenery does. */
export function nearFirst(parcels: readonly Parcel[], from: { east: number; north: number; on: Stretch }): { off: number; part: Parcel }[] {
  const off = (key: string) => { if (key === from.on.a || key === from.on.b) return 0; const [e, n] = key.split(",").map(Number) as [number, number]; return Math.hypot(e / 100 - from.east, n / 100 - from.north); };
  return parcels.flatMap((p) => { const far = new Map(p.nodes.map((k) => [k, off(k)])); return partsOf({ roads: p.roads, nodes: [...p.nodes].sort((a, b) => far.get(a)! - far.get(b)!) }).map((part) => ({ off: part.nodes.length ? far.get(part.nodes[0]!)! : Infinity, part })); }).sort((a, b) => a.off - b.off);
}
/** The squares in which a square's roads end, itself left out. The engine drives a road once it knows all that meets at both its ends, and in
 *  the country the next junction can lie many squares on. */
export function endsOf(p: Parcel, i: number, j: number): [number, number][] {
  const out = new Map<string, [number, number]>(); for (const r of p.roads) for (const k of [r.a, r.b]) { const [e, n] = k.split(",").map((v) => Math.floor(Number(v) / CM)) as [number, number]; if (e !== i || n !== j) out.set(e + "/" + n, [e, n]); } return [...out.values()];
}
/** Where the visitor's car starts for a spot: on the nearest street of these squares whose two ends are `known` (any road but a service road:
 *  a car park, a driveway, a lane to a yard), so that a drive begins on a street; where they hold none, on the nearest service road. */
export function startOf(parcels: readonly Parcel[], east: number, north: number, known?: ReadonlySet<string>): { east: number; north: number; /** The road it is on. */ on: Stretch } | undefined {
  let best: { d: number; east: number; north: number; on?: Stretch } = { d: Infinity, east, north };
  for (const minor of [false, true]) if (best.d === Infinity) for (const p of parcels) for (const r of p.roads) { if ((r.kind === "service") !== minor || known && !(known.has(r.a) && known.has(r.b))) continue; for (let k = 1; k < r.line.length; k++) { const [ax, ay] = r.line[k - 1]!, [bx, by] = r.line[k]!, dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) / (dx * dx + dy * dy || 1))), x = ax + dx * u, y = ay + dy * u, d = Math.hypot(x - east, y - north); if (d < best.d) best = { d, east: x, north: y, on: r }; } }
  return best.on && { east: best.east, north: best.north, on: best.on };
}
/** `ms`: its speed, m/s, under nought going back; `low`: the height of its origin (the rear axle's ground); `level`: on a bridge (1), in a tunnel (-1). */
type C3 = [number, number, number];
interface Pose { east: number; north: number; yaw: number; y: number; kmh: number; ms: number; pitch: number; /** Leaning to the right, rad. */ roll: number; low: number; level: number; lamps: number }
/** Which way along a road's line (whole centimetres) a nose points that heads `yaw`, `along` metres from its first point: 1 as the line was drawn, -1 against it. */
export const noseAlong = (line: ArrayLike<number>, along: number, yaw: number) => { const k = pointAlong(line, along).k * 2; return (line[k + 2]! - line[k]!) * Math.cos(yaw) + (line[k + 3]! - line[k + 1]!) * Math.sin(yaw) < 0 ? -1 : 1; };
/** How a vehicle stands on four wheels, `base` m from axle to axle and `half` m from its middle to each wheel: the height of its rear axle's middle, its
 *  nose up and its lean to the right, rad. Where the four do not lie in one plane, each is missed by the same quarter of what they are out. */
export const seated = (w: { rl: number; rr: number; fl: number; fr: number }, base: number, half: number) => { const back = (w.rl + w.rr) / 2, front = (w.fl + w.fr) / 2; return { low: back, pitch: Math.atan2(front - back, base), roll: Math.atan2((w.rl + w.fl - w.rr - w.fr) / 2, 2 * half) }; };
/** How far a picture from `eye` to `aim` leans to the right, rad, when `top` is a point straight over the eye in the cab. */
export const leanOf = (eye: C3, aim: C3, top: C3) => { const f = [0, 1, 2].map((k) => aim[k]! - eye[k]!), u = [0, 1, 2].map((k) => top[k]! - eye[k]!), l = Math.hypot(f[0]!, f[2]!) || 1, r = [-f[2]! / l, 0, f[0]! / l], n = Math.hypot(...f) || 1, c = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!].map((v) => v / n), dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!; return Math.atan2(dot(u, r), dot(u, c)); };
const turned = (a: number, b: number, f: number) => { let d = b - a; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return a + d * f; };

/** By car: the arrows tell it (faster, slower, the next road left or right), Space stops, T turns round; W A S D drive with one's own hands. A controller has the same:
 *  its left stick and triggers are the hands, its right stick tells. */
const CONTROLS: readonly Control[] = [{ signal: "go", label: "Drive", ends: ["Brake, then back", "Go"], from: -1, by: [["KeyS"], ["KeyW"]], simple: true, stick: "Drive yourself", glyphs: ["drive-back", "drive-ahead"] }, { signal: "steer", label: "Steer", ends: ["Left", "Right"], from: -1, by: [["KeyA", "-axis0"], ["KeyD", "axis0"]], simple: true, stick: "Drive yourself", glyphs: ["steer-left", "steer-right"] },
  { signal: "brake", label: "Brake", ends: ["Up", "Down"], from: 0, by: [[], ["button6"]] }, { signal: "gas", label: "Go", ends: ["Up", "Down"], from: 0, by: [[], ["button7"]] },
  { signal: "stop", label: "Stop", ends: ["Off", "On"], from: 0, by: [[], ["Space", "button1"]], simple: true }, { signal: "round", label: "Turn round", ends: ["Off", "On"], from: 0, by: [[], ["KeyT", "button3"]], simple: true },
  { signal: "speed", label: "Speed it keeps", ends: ["Slower", "Faster"], from: -1, by: [["ArrowDown", "axis3"], ["ArrowUp", "-axis3"]], stick: "Tell it", glyphs: ["slower", "faster"] }, { signal: "road", label: "Next road", ends: ["Left", "Right"], from: -1, by: [["ArrowLeft", "-axis2"], ["ArrowRight", "axis2"]], stick: "Tell it", glyphs: ["road-left", "road-right"] }];
/** For a vehicle that has them; the engine drives faster with them. */
const BLUE: Control = { signal: "blue", label: "Blue lights", ends: ["Off", "On"], from: 0, by: [[], ["KeyB", "button12"]], simple: true };
/** For one whose body tips; the keys of its own page. */
const TIPS: readonly Control[] = [{ signal: "tip", label: "Tip", ends: ["Off", "On"], from: 0, by: [[], ["Digit1", "button12"]], simple: true }, { signal: "lower", label: "Lower", ends: ["Off", "On"], from: 0, by: [[], ["Digit2", "button13"]], simple: true }];
const CARRIES: Reading = { id: "load", label: "Load", unit: "t", from: 0, to: 25, digits: 1, simple: true };
const READINGS: readonly Reading[] = [{ id: "speed", label: "Speed", unit: "km/h", from: 0, to: 200, digits: 0, simple: true }, { id: "keeps", label: "Keeps", unit: "km/h", from: 0, to: 200, digits: 0, simple: true }, { id: "way", label: "Next road", unit: "m", from: 0, to: 1000, digits: 0, simple: true }];
export class Drive implements Going {
  readonly title = "Drive"; get controls() { return [...CONTROLS, ...(this.car?.blue ? [BLUE] : []), ...(this.car?.load ? TIPS : [])]; } get readings() { return this.car?.load ? [...READINGS, CARRIES] : READINGS; } readonly widest = { keeps: ["road limit"], way: ["← 995 m"] };
  readonly road = true; at: Spot = { east: 0, north: 0, turn: 0 };
  /** Every square's roads, once each (a square that comes again is the same), in the order they first came: a drive begun again takes
   *  them all, then those still to come. */
  private readonly parcels = new Map<string, Parcel>(); /** The squares that are drawn or were; those read for their roads alone, while they are on their way. */ private readonly drawn = new Set<string>(); private readonly asked = new Map<string, Promise<void>>(); private packs?: Packs; private begun = 0; /** Roads on their way into the engine, one part a picture. */ private parts: Parcel[] = [];
  private S?: Stepper; private hand = new Hand(CAR); private clock = 0; private was?: Pose; private now?: Pose;
  private said: Input[] = []; private levers: HandsOut["levers"]; private look: [number, number] = [0, -.06]; private note = ""; private noteUntil = 0; private t = 0; private failed = "";
  /** The vehicle drawn (./vehicle.ts), once the library has given it; where it was a step ago; the view from behind. */
  private car?: Vehicle; private coming?: Promise<Vehicle | undefined>; /** The asset it is, by its name; left out: the usual one. */ private asset?: string; private asks?: string; private blue = { on: false, held: false }; private pressed = 0; /** Whether a hand is on the levers (W A S D): an object from the hands sets it, null clears it. */ private hands = false; /** The engine's rows, while no ground is known under the car they place. */ private unlaid?: Row[]; private prev?: { east: number; north: number }; private behind = false; private wheel = 0;
  eye() { return this.behind ? { label: "Behind", next: "Driver's seat", icon: "view-around" as const } : { label: "Driver's seat", next: "Behind", icon: "view-cab" as const }; }
  view() { this.behind = !this.behind; }
  /** Told that a go by car begins, before the world is made where there is none yet: the vehicle is asked for at the pick, once, and comes while
   *  the world is made. Nobody who walks or flies asks for it. */
  going() { if (this.coming && this.asks === this.asset) return; this.asks = this.asset; this.coming = vehicle(this.asset); }
  /** What can be driven, and the choice of it for the next go. */
  readonly models = { all: choices, take: (asset: string) => { this.asset = asset; } };
  /** Joined to the world at a go by car, before the go waits for any square; from then on it keeps the roads of every square that comes. */
  see(world: World) { if (this.packs) return; this.packs = new Packs(overNet(world.files.facts)); world.country.onSquare = (i, j, ways) => { void this.stood(i, j, this.take(i, j, ways)); }; }
  /** A square that is drawn, and the roads of every square its own roads end in, so that the engine can drive all of them. */
  private stood(i: number, j: number, p: Parcel) { this.drawn.add(i + "/" + j); return Promise.allSettled(endsOf(p, i, j).map(([a, b]) => this.roads(a, b))); }   // one that fails is asked for again with the next square that needs it
  private take(i: number, j: number, ways: readonly Way[]) { const key = i + "/" + j, had = this.parcels.get(key); if (had) return had; const p = parcelOf(i, j, ways); this.parcels.set(key, p); if (this.S) this.parts.push(...partsOf(p)); return p; }
  /** Reads a square's roads, unless they are here or on their way. */
  private roads(i: number, j: number) { const key = i + "/" + j; if (this.parcels.has(key)) return Promise.resolve(); let a = this.asked.get(key); if (!a) { a = this.packs!.roads(i, j).then((r) => { this.take(i, j, r.map((f) => wayOf(f, i, j))); }).finally(() => this.asked.delete(key)); this.asked.set(key, a); } return a; }
  /** Of squares with a road, the nearest first: the first with one the engine drives (a forest track is none). */
  async first(squares: readonly [number, number][]) { for (let k = 0; k < squares.length; k += 8) { const some = squares.slice(k, k + 8); await Promise.all(some.map(([i, j]) => this.roads(i, j))); const q = some.find(([i, j]) => this.parcels.get(i + "/" + j)!.roads.length); if (q) return q; } return undefined; }
  async begin(world: World, at: Spot) {
    // the squares that stood before the car was first chosen (the visitor walked or flew here) are read for their roads as a square on its way is
    const B0 = now(), mine = ++this.begun, before = Promise.allSettled(world.country.state.squares.filter((k) => !this.drawn.has(k)).map((k) => { const [i, j] = k.split("/").map(Number) as [number, number]; return this.roads(i, j).then(() => this.stood(i, j, this.parcels.get(k)!)); }));
    const car = await this.coming, none = "There is no road open to cars near this spot."; if (!car) { this.coming = undefined; throw new Error("The library offers no vehicle for the road."); } if (this.car !== car) { this.car?.dispose(); this.car = car; car.load?.begin(); world.compile(car.root); } else car.load?.begin();   // its programs made beside the page before it is first drawn
    await before; await Promise.allSettled(this.asked.values()); if (mine !== this.begun) return;   // meanwhile somebody went elsewhere
    span("drive.wait", B0); const B1 = now(), R = network(), parcels = [...this.parcels.values()]; this.hand = new Hand(CAR); this.clock = 0; this.said = []; this.levers = undefined; this.look = [0, -.06]; this.failed = ""; this.blue = { on: false, held: false }; this.now = undefined; this.prev = undefined; this.wheel = 0;
    const s = startOf([...this.drawn].map((k) => this.parcels.get(k)!), at.east, at.north, new Set(parcels.flatMap((p) => p.nodes))); if (!s) throw new Error(none);
    this.parts = []; for (const { off, part } of nearFirst(parcels, s)) if (off <= BEGIN) addRoads(R, part); else this.parts.push(part);
    // what it plays, from its facts: its width keeps its body inside the road
    const me = { id: ME, at: { east: s.east, north: s.north, yaw: Math.PI / 2 - at.turn }, length: car.length, ...(car.width === undefined ? {} : { width: car.width }), ...(car.top === undefined ? {} : { top: car.top }) };
    try { this.S = street.begin({ roads: R, seed: "visit", cars: 0, things: [me] }); }
    catch (e) { console.warn(e); throw new Error(none); }
    span("drive.street", B1);
    this.now = this.was = this.pose(world, this.S.step([], []).rows); this.at = { east: this.now.east, north: this.now.north, turn: Math.PI / 2 - this.now.yaw }; world.scene.add(car.root);
  }
  /** Somebody walks or flies on: the car stays where it is, its lamps off. */
  leave() { this.car?.move(0, 0, 0, new Set()); }
  /** Where the car is after a step, and how it stands there: each wheel on the road it is on, at its axle's metres along it and its own side of the
   *  middle, or, off the roads, on the ground. */
  private pose(world: World, rows: Row[]): Pose {
    const r = rows.find((x) => x[0] === ME), c = world.country; if (!r) return this.now ?? { ...this.at, yaw: 0, y: 0, kmh: 0, ms: 0, pitch: 0, roll: 0, low: 0, level: 0, lamps: 0 };
    const { east, north, yaw } = r[1], w = this.S?.where(ME), [x, z] = c.into(east, north), was = this.prev, moved = was ? (east - was.east) * Math.cos(yaw) + (north - was.north) * Math.sin(yaw) : 0, v = this.car!, [id, from] = (w?.road.split(":").map(Number) ?? []) as [number, number], l = w && c.ways.get(wayKey({ id, from }))?.line, dir = w && l ? noseAlong(l, w.along, yaw) : 0, cos = Math.cos(yaw), sin = Math.sin(yaw), feet = (this.now?.y ?? c.height(x, z) ?? 0) + .5;
    const wheel = (ahead: number, left: number) => { const e = east + cos * ahead - sin * left, n = north + sin * ahead + cos * left; return (w && l ? c.onRoad(id, from, w.along + dir * ahead, undefined, { e, n }) : undefined) ?? c.stand(...c.into(e, n), feet); };
    const rl = wheel(-v.mid, v.half), rr = wheel(-v.mid, -v.half), fl = wheel(v.wheelbase - v.mid, v.half), fr = wheel(v.wheelbase - v.mid, -v.half), on = rl !== undefined && rr !== undefined && fl !== undefined && fr !== undefined ? seated({ rl, rr, fl, fr }, v.wheelbase, v.half) : undefined;
    let y = on && on.low + Math.tan(on.pitch) * v.mid; this.unlaid = y === undefined ? rows : undefined; y ??= this.now?.y ?? 0; this.prev = { east, north };
    const kmh = (r[2][AT.speed!] ?? 0) * 3.6;
    return { east, north, yaw, y, kmh, ms: (moved < -.005 ? -1 : 1) * kmh / 3.6, pitch: on?.pitch ?? 0, roll: on?.roll ?? 0, low: on?.low ?? y, level: r[2][AT.level!] ?? 0, lamps: LAMPS ? r[2][AT[LAMPS.id]!] ?? 0 : 0 };
  }
  /** Gives the engine the next part of the roads, and more of them for `ms` milliseconds. */
  private fill(S: Stepper, ms: number) { const T = now(), until = performance.now() + ms; do try { S.fill(this.parts.shift()!); } catch (e) { this.failed = (e as Error).message; } while (this.parts.length && performance.now() < until); span("drive.street", T); }
  step(world: World, dt: number, h: Hands): Look {
    // before the first picture: the ground under the car may have come since it was put there
    if (!dt && this.unlaid) this.now = this.was = this.pose(world, this.unlaid);
    const S = this.S!, ahead = S.ahead(ME), now = this.now!; this.t += dt;
    // the roads that came: one part a picture, or for a few milliseconds while nobody looks yet, so that the page goes on asking for scenery
    if (this.parts.length && (dt || world.pieces.unseen)) this.fill(S, world.pieces.unseen ? FILL_MS : 0);
    // where the land a second ahead has not come yet, the drive stands still until it has: nobody drives out over nothing
    if (dt) { const on = now.ms + Math.sign(now.ms) * 5; if (world.country.height(...world.country.into(now.east + Math.cos(now.yaw) * on, now.north + Math.sin(now.yaw) * on)) === undefined) { dt = 0; this.tell("the land ahead has not come yet"); } } this.look = [this.look[0] + h.look[0], Math.max(-1.2, Math.min(.9, this.look[1] + h.look[1]))];
    // the levers every picture, so that no tap is lost, each named as the key that moves it so; what they say goes to the engine at its next step
    const { steer = 0, gas = 0, brake = 0 } = h.at, go = Math.max(-1, Math.min(1, (h.at.go ?? 0) + gas - brake)), down = new Set(CONTROLS.flatMap(({ signal, by }) => { const v = signal === "go" ? go : h.at[signal] ?? 0, k = v && by[v > 0 ? 1 : 0].find(onKeyboard); return k ? [k] : []; }));
    const set = ahead?.set === undefined ? undefined : ahead.set === Infinity ? "road" as const : Math.round(ahead.set * 3.6 * 1000) / 1000, o = this.hand.step(dt, down, { allowsKmh: (ahead?.allows ?? 0) * 3.6, kmh: now.kmh, set, side: ahead?.choice?.side });
    const presses = (h.at.blue ?? 0) > .5; if (presses && !this.blue.held) { this.blue.on = !this.blue.on; this.said.push({ thing: ME, word: "blue", with: { on: this.blue.on } }); this.tell(this.blue.on ? "Blue lights on" : "Blue lights off"); } this.blue.held = presses;
    const load = this.car?.load, body = (h.at.tip ?? 0) > .5 ? 1 : (h.at.lower ?? 0) > .5 ? -1 : 0; if (load && body && body !== this.pressed) { const v = this.car!, p = this.stands(now, v); this.tell(load.press(body, now.ms, p, world.scene, (e, n) => world.country.stand(...world.country.into(e, n), now.y + .5))); } this.pressed = body;
    for (const s of o.words) this.said.push({ thing: ME, word: s.word, ...(s.with ? { with: s.with } : {}) }); if (o.levers !== undefined) { this.levers = o.levers && { steer: -steer, go }; this.hands = o.levers !== null; } if (o.hint) this.tell(o.hint.text);
    for (this.clock += dt; this.clock >= TICK; this.clock -= TICK) {
      if (load) this.said.push({ thing: ME, word: "pull", with: { most: load.pull(this.now!.ms, this.now!.pitch) } });
      const inputs = [...this.said, ...(this.levers !== undefined ? [{ thing: ME, levers: this.levers }] : [])]; this.said = []; this.levers = undefined;
      const out = S.step(inputs, []); for (const a of out.answers) if (a.refused) this.tell(a.refused); this.was = this.now; this.now = this.pose(world, out.rows);
    }
    const a = this.was ?? this.now!, b = this.now!, f = Math.min(1, this.clock / TICK), east = a.east + (b.east - a.east) * f, north = a.north + (b.north - a.north) * f, yaw = turned(a.yaw, b.yaw, f), y = a.y + (b.y - a.y) * f;
    this.at = { east, north, turn: Math.PI / 2 - yaw }; const [x, z] = world.country.into(east, north), car = this.car, pitch = a.pitch + (b.pitch - a.pitch) * f, roll = a.roll + (b.roll - a.roll) * f; let eye: C3 = [x, y, z], tilt = this.look[1], seat: Vehicle | undefined;
    // the road chosen, found, and 150 m or less ahead: the indicator and the arrow on the bar blink together, 1.5 times a second
    const ch = ahead?.choice, near = ch?.metres !== undefined && ch.metres <= 150, beat = Math.floor(this.t * 3) % 2 === 0;
    if (car) {
      // the vehicle where the engine has it: its origin half its length behind the engine's point, its nose as the road under its axles lies;
      // its steered wheels as its turning asks for (the bicycle's rule: wheelbase times the rate of turn over the speed); its lamps as the engine
      // says (every group whose bit is on), the indicators blinking with the arrow on the bar
      const ms = a.ms + (b.ms - a.ms) * f, [ox, oz] = world.country.into(east - Math.cos(yaw) * car.mid, north - Math.sin(yaw) * car.mid); car.put([ox, a.low + (b.low - a.low) * f, oz], yaw, pitch, roll);
      if (Math.abs(b.ms) > .5) this.wheel = Math.atan(car.wheelbase * (turned(a.yaw, b.yaw, 1) - a.yaw) / TICK / b.ms);
      const lit = new Set(GROUPS.filter((g, k) => b.lamps & (1 << k) && (beat || (g !== "left" && g !== "right"))));
      load?.step(dt, { ...this.stands(b, car), pitch: -pitch, roll }, (e, n) => world.country.into(e, n)); car.move(dt, ms, this.wheel, lit);
      if (this.behind) { const t = yaw - this.look[0], m = car.at([car.mid, 0, 1.4]); const back = settings.behind; eye = [m[0] - Math.cos(t) * back, m[1] + Math.max(1, 3.2 - this.look[1] * 5), m[2] + Math.sin(t) * back]; tilt = Math.atan2(m[1] - eye[1], back); }
      else { eye = car.at(car.eye); seat = car; }
    }
    const turn = Math.PI / 2 - yaw + this.look[0]; let aim: C3 = [eye[0] + Math.sin(turn) * Math.cos(tilt) * REACH, eye[1] + Math.sin(tilt) * REACH, eye[2] - Math.cos(turn) * Math.cos(tilt) * REACH], leans = 0;
    // from the seat the head goes with the cab: it looks and leans as the cab does
    if (seat) { const [X, Y, Z] = seat.eye, [h, v] = this.look; aim = seat.at([X + Math.cos(h) * Math.cos(v) * REACH, Y - Math.sin(h) * Math.cos(v) * REACH, Z + Math.sin(v) * REACH]); leans = leanOf(eye, aim, seat.at([X, Y, Z + 1])); }
    // the bar: the speed now; the speed it keeps by itself once no hand is on it; the road it will take, the metres in steps of 5; a message for 4 s
    const allows = Math.round((ahead?.allows ?? 0) * 3.6), keeps = set === undefined ? "–" : set === "road" ? this.blue.on ? "blue lights" : "road limit" : allows < set - .5 ? `${Math.round(set)}, here ${allows}` : `${Math.round(set)} km/h`;
    const next = ch ? `${near && !beat ? "\u2003" : ch.side > 0 ? "←" : "→"} ${ch.metres === undefined ? "ahead" : `${Math.max(5, Math.round(ch.metres / 5) * 5)} m`}` : "–";
    return { eye, aim, fov: settings.driveFov, roll: leans, note: this.failed || (this.t < this.noteUntil ? this.note : ""), says: { speed: `${Math.round(b.kmh)} km/h`, keeps, way: next, ...(load ? { load: `${load.tonnes.toFixed(1)} t` } : {}) } };
  }
  /** Where the vehicle's origin stands, on the national grid. */
  private stands(p: Pose, v: Vehicle) { return { x: p.east - Math.cos(p.yaw) * v.mid, y: p.north - Math.sin(p.yaw) * v.mid, z: p.low, yaw: p.yaw, pitch: -p.pitch, roll: p.roll }; }
  private tell(text: string) { this.note = text; this.noteUntil = this.t + 4; }
}
