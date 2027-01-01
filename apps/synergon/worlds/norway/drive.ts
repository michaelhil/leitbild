// Driving: the third way of getting about (./visit.ts), the visitor's own car, alone. The street engine (Leitbild's package, packages/street
// in the house) drives it through its public calls only: this page hands it the roads square by square, steps it ten times a second
// and draws the moment between the last two steps, at the height of the road the car is on (country.onRoad: a bridge's deck, a tunnel's
// floor). The keys, the words and the table are the engine's (hands.ts). A lone visitor's car is no shared scene, so it runs in the page;
// so does the traffic about it (./traffic.ts), which the same engine moves. Shared drives come from the server.
import { addRoads, CAR, Hands as Hand, network, street, type Box, type HandsOut, type Input, type Parcel, type Row, type Stepper, type Stretch } from "@leitbild/street"; import { onKeyboard } from "../../packages/bar/input.ts"; import { keyedLevers } from "../../packages/bar/levers.ts"; import { LOOKS } from "./ride.ts"; import type { Control, Reading } from "../../shared/simulation.ts";
import { now, span } from "./trace.ts"; import type { Hands, Look, Spot, Way as Going } from "./visit.ts"; import { BEGIN, FILL_MS, SEEN_MS, nearFirst, partsOf, sideOf, Streets } from "./streets.ts"; import { Chase } from "./chase.ts"; import type { Folk } from "./folk.ts"; import { choices, vehicle, type Vehicle } from "./vehicle.ts"; import { ABOUT, Cars, MOST, PER_KM, under } from "./traffic.ts"; import type { World } from "./world.ts"; import { settings } from "./settings.ts";

const ME = "me", TICK = street.step; /** s: a vehicle that is left has this long to come to a stand; m: so far from the middle of a road, and of a one-way road, it then stands, half on the pavement where that is what it takes for others to pass. */ const PARKS = 25, ASIDE = 3, ASIDE_ONE = 1.9;
/** Where each of a played vehicle's readings stands in its row, by the reading's id, and the lamp groups of the one that lights lamps: a bit each. */
const READS = street.plays["road-vehicle"].readings, AT = Object.fromEntries(READS.map((r, k) => [r.id, k])) as Record<string, number>, LAMPS = READS.find((r) => Array.isArray(r.lamps)), GROUPS = (LAMPS?.lamps ?? []) as readonly string[];
/** Where the visitor's car starts for a spot: on the nearest street of these squares whose two ends are `known` (any road but a service road:
 *  a car park, a driveway, a lane to a yard), so that a drive begins on a street; where they hold none, on the nearest service road. */
export function startOf(parcels: readonly Parcel[], east: number, north: number, known?: ReadonlySet<string>): { east: number; north: number; /** The road it is on. */ on: Stretch } | undefined {
  let best: { d: number; east: number; north: number; on?: Stretch } = { d: Infinity, east, north };
  for (const minor of [false, true]) if (best.d === Infinity) for (const p of parcels) for (const r of p.roads) { if ((r.kind === "service") !== minor || known && !(known.has(r.a) && known.has(r.b))) continue; for (let k = 1; k < r.line.length; k++) { const [ax, ay] = r.line[k - 1]!, [bx, by] = r.line[k]!, dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) / (dx * dx + dy * dy || 1))), x = ax + dx * u, y = ay + dy * u, d = Math.hypot(x - east, y - north); if (d < best.d) best = { d, east: x, north: y, on: r }; } }
  return best.on && { east: best.east, north: best.north, on: best.on };
}
/** Which way a car begins: as it was asked to, but on a road for both ways that ends less than TIGHT m ahead, with nothing going on from there, it looks the other way. */
const TIGHT = 20;
export function facing(parcels: readonly Parcel[], s: { east: number; north: number; on: Stretch }, yaw: number): number {
  const { line, a, b, oneway } = s.on; if (oneway) return yaw; let best = Infinity, before = 0, all = 0, way = 0;
  for (let k = 1; k < line.length; k++) { const [ax, ay] = line[k - 1]!, [bx, by] = line[k]!, l = Math.hypot(bx - ax, by - ay) || 1, u = Math.max(0, Math.min(l, ((s.east - ax) * (bx - ax) + (s.north - ay) * (by - ay)) / l)), d = Math.hypot(ax + (bx - ax) * u / l - s.east, ay + (by - ay) * u / l - s.north); if (d < best) { best = d; before = all + u; way = Math.atan2(by - ay, bx - ax); } all += l; }
  const on = Math.cos(yaw - way) >= 0, end = on ? b : a, ends = parcels.reduce((n, p) => n + p.roads.reduce((m, r) => m + Number(r.a === end) + Number(r.b === end), 0), 0); return (on ? all - before : before) < TIGHT && ends < 2 ? yaw + Math.PI : yaw;
}
/** `ms`: its speed, m/s, under nought going back; `low`: the height of its origin (the rear axle's ground); `level`: on a bridge (1), in a tunnel (-1). */
type C3 = [number, number, number];
interface Pose { east: number; north: number; yaw: number; y: number; kmh: number; ms: number; pitch: number; /** Leaning to the right, rad. */ roll: number; low: number; level: number; lamps: number }
/** How a vehicle stands on four wheels, `base` m from axle to axle and `half` m from its middle to each wheel: the height of its rear axle's middle, its
 *  nose up and its lean to the right, rad. Where the four do not lie in one plane, each is missed by the same quarter of what they are out. */
export const seated = (w: { rl: number; rr: number; fl: number; fr: number }, base: number, half: number) => { const back = (w.rl + w.rr) / 2, front = (w.fl + w.fr) / 2; return { low: back, pitch: Math.atan2(front - back, base), roll: Math.atan2((w.rl + w.fl - w.rr - w.fr) / 2, 2 * half) }; };
const turned = (a: number, b: number, f: number) => { let d = b - a; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return a + d * f; };

/** By car: W A S D drive, Space stops, T turns round, the arrows look; F lets it drive by itself, and while it does Q and E take the next road left or right. A controller has
 *  the same: its left stick and right trigger drive, its left trigger stops, its right stick looks, its shoulders take the next road. What a street's car has alone has its key here. */
const TABLE: readonly Control[] = [{ signal: "go", label: "Drive", ends: ["Brake, then back", "Go"], from: -1, lever: "go", by: [[], []], simple: true, stick: "Drive yourself", glyphs: ["drive-back", "drive-ahead"] }, { signal: "steer", label: "Steer", ends: ["Left", "Right"], from: -1, lever: "-turn", by: [[], []], simple: true, stick: "Drive yourself", glyphs: ["steer-left", "steer-right"] },
  { signal: "gas", label: "Go", ends: ["Up", "Down"], from: 0, by: [[], ["button7"]] },
  { signal: "stop", label: "Stop", ends: ["Off", "On"], from: 0, lever: "brake", by: [[], []], simple: true }, { signal: "round", label: "Turn round", ends: ["Off", "On"], from: 0, by: [[], ["KeyT", "button3"]], simple: true },
  { signal: "drives", label: "Drives itself", ends: ["Off", "On"], from: 0, by: [[], ["KeyF", "button1"]], simple: true }, { signal: "left", label: "Next left", ends: ["Off", "On"], from: 0, by: [[], ["KeyQ", "button4"]], simple: true }, { signal: "right", label: "Next right", ends: ["Off", "On"], from: 0, by: [[], ["KeyE", "button5"]], simple: true }];
const CONTROLS = keyedLevers(TABLE);
/** Not there while a person drives. */ const BY_ITSELF: ReadonlySet<string> = new Set(["left", "right", "way"]);
/** s it may stand where no road is before it says so. */ const NO_ROAD = 1.5;
/** For a vehicle that has them; the engine drives faster with them. */
const BLUE: Control = { signal: "blue", label: "Blue lights", ends: ["Off", "On"], from: 0, by: [[], ["KeyB", "button12"]], simple: true };
/** For one whose body tips; the keys of its own page. */
const TIPS: readonly Control[] = [{ signal: "tip", label: "Tip", ends: ["Off", "On"], from: 0, lever: "own 1", by: [[], []], simple: true }, { signal: "lower", label: "Lower", ends: ["Off", "On"], from: 0, lever: "own 2", by: [[], []], simple: true }];
const CARRIES: Reading = { id: "load", label: "Load", unit: "t", from: 0, to: 25, digits: 1, simple: true };
const READINGS: readonly Reading[] = [{ id: "speed", label: "Speed", unit: "km/h", from: 0, to: 200, digits: 0, simple: true }, { id: "way", label: "Next road", unit: "m", from: 0, to: 1000, digits: 0, simple: true }];
export class Drive implements Going {
  readonly title = "Drive"; get controls() { return keyedLevers([...TABLE, ...(this.car?.blue ? [BLUE] : []), ...(this.car?.load ? TIPS : []), ...LOOKS]); } get readings() { return this.car?.load ? [...READINGS, CARRIES] : READINGS; } readonly widest = { way: ["← 995 m"] };
  readonly road = true; at: Spot = { east: 0, north: 0, turn: 0 };
  private begun = 0; /** Roads on their way into the engine. */ private parts: Parcel[] = [];
  private S?: Stepper; private hand = new Hand(CAR); private clock = 0; private was?: Pose; private now?: Pose;
  private said: Input[] = []; private levers: HandsOut["levers"]; private note = ""; private noteUntil = 0; /** It is brought to a stand, whatever the hands do: they are taken off it (./framed.ts). */ brakes = false; private t = 0; /** s it has stood without a road, told to drive by itself. */ private lost = 0; private failed = "";
  /** The vehicle drawn (./vehicle.ts), once the library has given it; where it was a step ago; the view from behind. */
  private car?: Vehicle; private coming?: Promise<Vehicle | undefined>; /** The asset it is, by its name; left out: the usual one. */ private asset?: string; private asks?: string; private blue = { on: false, held: false }; private pressed = 0; /** Whether a hand is on the levers (W A S D): an object from the hands sets it, null clears it. */ private hands = false; /** The engine's rows, while no ground is known under the car they place. */ private unlaid?: Row[]; private prev?: { east: number; north: number }; private wheel = 0;
  /** The other cars about it. */ readonly cars = new Cars();
  /** `taken`: the vehicle that somebody hands over where it stands, instead of a new one; a street has to be this near, m, or nobody drives. `waits`: nothing moves for now. */
  constructor(private readonly chase = new Chase(false), private readonly taken?: { car(): Promise<Vehicle | undefined>; near: number }, /** A drive begun again takes all the roads that are here, then those still to come. */ private readonly streets = new Streets(), private readonly folk?: Folk) { streets.hear((p) => { if (this.S) this.parts.push(...partsOf(p)); }); }
  waits = false; /** m/s */ get ms() { return this.waits ? 0 : this.now?.ms ?? 0; }
  eye() { return this.chase.eye(); }
  view() { this.chase.view(); }
  zoom(to?: number) { return this.car && this.chase.zoom(this.car, to); }
  /** Told that a go by car begins, before the world is made where there is none yet: the vehicle is asked for at the pick, once, and comes while
   *  the world is made. Nobody who walks or flies asks for it. */
  going() { if (this.taken) { this.coming = this.taken.car(); return; } if (this.coming && this.asks === this.asset) return; this.asks = this.asset; this.coming = vehicle(this.asset); }
  /** What can be driven, and the choice of it for the next go. */
  readonly models = { all: choices, take: (asset: string) => { this.asset = asset; } };
  see(world: World) { this.streets.see(world); }
  /** Of squares with a road, the nearest first: the first with one the engine drives (a forest track is none). */
  async first(squares: readonly [number, number][]) { for (let k = 0; k < squares.length; k += 8) { const some = squares.slice(k, k + 8); await Promise.all(some.map(([i, j]) => this.streets.roads(i, j))); const q = some.find(([i, j]) => this.streets.parcels.get(i + "/" + j)!.roads.length); if (q) return q; } return undefined; }
  async begin(world: World, at: Spot) {
    const B0 = now(), mine = ++this.begun, before = this.streets.before(world); this.parked = undefined;
    const car = await this.coming, none = "There is no road open to cars near this spot."; if (!car) { this.coming = undefined; throw new Error("The library offers no vehicle for the road."); } if (!this.taken && this.car !== car) { this.car?.gone(); world.compile(car.root); } this.car = car;   // one that was handed over is somebody else's: only one of its own is taken away; its programs made beside the page before it is first drawn
    await before; await this.streets.come(); if (mine !== this.begun) return;   // meanwhile somebody went elsewhere
    span("drive.wait", B0); const B1 = now(), R = network(), parcels = [...this.streets.parcels.values()]; this.hand = new Hand(CAR); this.clock = 0; this.said = []; this.levers = undefined; this.lost = 0; this.chase.ahead(); this.failed = ""; this.blue = { on: false, held: false }; this.now = undefined; this.prev = undefined; this.wheel = 0; this.cars.clear();
    const s = startOf(world.country.state.squares.flatMap((k) => this.streets.parcels.get(k) ?? []), at.east, at.north, new Set(parcels.flatMap((p) => p.nodes))); if (!s || this.taken && Math.hypot(s.east - at.east, s.north - at.north) > this.taken.near) throw new Error(this.taken ? "There is no street here to drive on." : none);
    car.load?.begin();
    this.parts = []; for (const { off, part } of nearFirst(parcels, s)) if (off <= BEGIN) addRoads(R, part); else this.parts.push(part);
    // what it plays, from its facts: its width keeps its body inside the road
    const yaw = Math.PI / 2 - at.turn, me = { id: ME, at: { east: s.east, north: s.north, yaw: this.taken ? yaw : facing(parcels, s, yaw) }, length: car.length, ...(car.width === undefined ? {} : { width: car.width }), ...(car.top === undefined ? {} : { top: car.top }) };
    try { this.S = street.begin({ roads: R, seed: "visit", cars: 0, things: [me], ...(this.taken ? {} : { perKm: PER_KM, most: MOST }) }); }
    catch (e) { console.warn(e); throw new Error(none); }
    span("drive.street", B1);
    this.now = this.was = this.pose(world, this.S.step([], []).rows); this.at = { east: this.now.east, north: this.now.north, turn: Math.PI / 2 - this.now.yaw }; if (!this.taken) world.scene.add(car.root);
  }
  /** Somebody walks or flies on: the car comes to the side of the road and stays there, its lamps off; one that was handed over is moved by whoever it belongs to. */
  leave() { if (!this.taken && this.car && this.world && this.now) { this.park(this.world); this.put(this.car, this.world, this.now); this.car.move(0, 0, 0, new Set()); this.parked = { at: { east: this.now.east, north: this.now.north, yaw: this.now.yaw }, long: this.car.length, speed: 0, ...(this.car.width === undefined ? {} : { width: this.car.width }), ...(this.aside ? { road: {} } : {}) }; } this.cars.clear(); this.folk?.clear(); }
  /** Where the visitor's car was left, for those who drive past it. */ parked?: Box; private aside = false; private world?: World;
  /** Its driver takes it to the side of the road a little further on, before anybody looks again; one in the middle of a field, or that cannot get there, stays where it is. */
  private park(world: World) {
    const S = this.S!, way = S.ahead(ME)?.points ?? [], to = way[Math.min(way.length - 1, Math.round((12 + this.now!.ms ** 2 / 4) / 2))]; this.aside = false; if (!to) return;
    let rows: Row[] = [], said: Input[] = [{ thing: ME, levers: null }, { thing: ME, word: "blue", with: { on: false } }, { thing: ME, word: "send", with: { to } }];
    for (let t = 0; t < PARKS && !this.aside; t += TICK) { const out = S.step(said, []); said = []; this.now = this.pose(world, out.rows); rows = out.rows; this.aside = out.facts.some((f) => f.car === ME && f.what === "arrived"); if (out.answers.some((a) => a.word === "send" && a.refused)) return; }
    const r = rows.find((x) => x[0] === ME), s = r && sideOf(this.streets.parcels.values(), r[1]); if (!this.aside || !r || !s) return;
    const over = Math.max(0, (s.oneway ? ASIDE_ONE : ASIDE) - s.right), at = { ...r[1], east: r[1].east + Math.sin(s.yaw) * over, north: r[1].north - Math.cos(s.yaw) * over }; this.now = this.pose(world, [[ME, at, r[2]]]);
  }
  /** Where the car is after a step, and how it stands there: each wheel on the road it is on, at its axle's metres along it and its own side of the
   *  middle, or, off the roads, on the ground. */
  private pose(world: World, rows: Row[]): Pose {
    const r = rows.find((x) => x[0] === ME), c = world.country; if (!r) return this.now ?? { ...this.at, yaw: 0, y: 0, kmh: 0, ms: 0, pitch: 0, roll: 0, low: 0, level: 0, lamps: 0 };
    const { east, north, yaw } = r[1], [x, z] = c.into(east, north), was = this.prev, moved = was ? (east - was.east) * Math.cos(yaw) + (north - was.north) * Math.sin(yaw) : 0, v = this.car!, wheel = under(world, this.S, ME, r[1], (this.now?.y ?? c.height(x, z) ?? 0) + .5);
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
    const S = this.S!, ahead = S.ahead(ME), now = this.now!, real = dt; this.t += dt; this.world = world; if (this.waits) { dt = 0; this.tell("The scene is paused"); }
    // the roads that came: for a moment of each picture, longer while nobody looks yet, so that the page goes on asking for scenery
    if (this.parts.length && (dt || world.pieces.unseen)) this.fill(S, world.pieces.unseen ? FILL_MS : SEEN_MS);
    // where the land a second ahead has not come yet, the drive stands still until it has: nobody drives out over nothing
    if (dt) { const on = now.ms + Math.sign(now.ms) * 5; if (world.country.height(...world.country.into(now.east + Math.cos(now.yaw) * on, now.north + Math.sin(now.yaw) * on)) === undefined) { dt = 0; this.tell("the land ahead has not come yet"); } }
    // the levers every picture, so that no tap is lost, each named as the key that moves it so; what they say goes to the engine at its next step
    const { steer = 0, gas = 0 } = h.at, go = Math.min(1, (h.at.go ?? 0) + gas), down = this.brakes ? new Set(["Space"]) : new Set(CONTROLS.flatMap(({ signal, by }) => { const v = signal === "go" ? go : h.at[signal] ?? 0, k = v && by[v > 0 ? 1 : 0].find(onKeyboard); return k ? [k] : []; }));
    const drives = ahead?.set !== undefined, o = this.hand.step(down, { drives, side: ahead?.choice?.side });
    // told to drive by itself where there is no road to go back to: it stands, and says why
    this.lost = drives && !ahead!.points.length && now.kmh < 1 ? this.lost + dt : 0; if (this.lost > NO_ROAD) { this.lost = 0; this.said.push({ thing: ME, word: "speed", with: {} }); this.tell("No road here: drive back by hand"); }
    const presses = (h.at.blue ?? 0) > .5; if (presses && !this.blue.held) { this.blue.on = !this.blue.on; this.said.push({ thing: ME, word: "blue", with: { on: this.blue.on } }); this.tell(this.blue.on ? "Blue lights on" : "Blue lights off"); } this.blue.held = presses;
    const load = this.car?.load, body = (h.at.tip ?? 0) > .5 ? 1 : (h.at.lower ?? 0) > .5 ? -1 : 0; if (load && body && body !== this.pressed) { const v = this.car!, p = this.stands(now, v); this.tell(load.press(body, now.ms, p, world.scene, (e, n) => world.country.stand(...world.country.into(e, n), now.y + .5))); } this.pressed = body;
    for (const s of o.words) this.said.push({ thing: ME, word: s.word, ...(s.with ? { with: s.with } : {}) }); if (o.levers !== undefined) { this.levers = o.levers && { steer: -steer, go }; this.hands = o.levers !== null; }
    for (this.clock += dt; this.clock >= TICK; this.clock -= TICK) {
      if (load) this.said.push({ thing: ME, word: "pull", with: { most: load.pull(this.now!.ms, this.now!.pitch) } });
      const inputs = [...this.said, ...(this.levers !== undefined ? [{ thing: ME, levers: this.levers }] : [])]; this.said = []; this.levers = undefined;
      if (!this.taken) S.wake([{ east: this.now!.east, north: this.now!.north, radius: ABOUT }]); const n = this.now!, own = this.car!, onFoot = this.folk?.step(world, { east: n.east, north: n.north, turn: 0 }, [{ at: { east: n.east, north: n.north, yaw: n.yaw }, long: own.length, width: own.width ?? 1.9, speed: Math.abs(n.ms) }]) ?? [], stands = (world.solid?.(n.east, n.north) ?? []).map(([east, north]): Box => ({ at: { east, north, yaw: 0 }, long: .7, width: .7, speed: 0, foot: "road" })), out = S.step(inputs, stands.length ? [...onFoot, ...stands] : onFoot); this.cars.hear(world, S, out.rows, ME); this.folk?.told(out.rows, { id: ME, half: own.length / 2 }); for (const a of out.answers) if (a.refused) this.tell(a.refused); this.was = this.now; this.now = this.pose(world, out.rows);
    }
    const a = this.was ?? this.now!, b = this.now!, f = Math.min(1, this.clock / TICK), east = a.east + (b.east - a.east) * f, north = a.north + (b.north - a.north) * f, yaw = turned(a.yaw, b.yaw, f), y = a.y + (b.y - a.y) * f;
    this.at = { east, north, turn: Math.PI / 2 - yaw }; const [x, z] = world.country.into(east, north), car = this.car, pitch = a.pitch + (b.pitch - a.pitch) * f, roll = a.roll + (b.roll - a.roll) * f;
    this.cars.show(world, f, dt); this.folk?.show(world, f);
    // the road chosen, found, and 150 m or less ahead: the indicator and the arrow on the bar blink together, 1.5 times a second
    const ch = ahead?.choice, near = ch?.metres !== undefined && ch.metres <= 150, beat = Math.floor(this.t * 3) % 2 === 0;
    if (car) {
      // the vehicle where the engine has it: its origin half its length behind the engine's point, its nose as the road under its axles lies;
      // its steered wheels as its turning asks for (the bicycle's rule: wheelbase times the rate of turn over the speed); its lamps as the engine
      // says (every group whose bit is on), the indicators blinking with the arrow on the bar
      const ms = a.ms + (b.ms - a.ms) * f; this.put(car, world, { east, north, yaw, low: a.low + (b.low - a.low) * f, pitch, roll });
      if (Math.abs(b.ms) > .5) this.wheel = Math.atan(car.wheelbase * (turned(a.yaw, b.yaw, 1) - a.yaw) / TICK / b.ms);
      const lit = new Set(GROUPS.filter((g, k) => b.lamps & (1 << k) && (beat || (g !== "left" && g !== "right"))));
      load?.step(dt, { ...this.stands(b, car), pitch: -pitch, roll }, (e, n) => world.country.into(e, n)); car.move(dt, ms, this.wheel, lit);
    }
    const picture = car ? this.chase.step(world, real, car, yaw, { ...h, at: {} }, Math.abs(this.ms)) : { eye: [x, y, z] as C3, aim: [x + Math.cos(yaw), y, z - Math.sin(yaw)] as C3, fov: settings.driveFov };
    // the bar: the speed now; the road it will take, the metres in steps of 5; a message for 4 s
    const next = ch ? `${near && !beat ? "\u2003" : ch.side > 0 ? "←" : "→"} ${ch.metres === undefined ? "ahead" : `${Math.max(5, Math.round(ch.metres / 5) * 5)} m`}` : "–";
    return { ...picture, note: this.failed || (this.t < this.noteUntil ? this.note : ""), stands: { drives: drives ? 1 : 0, blue: this.blue.on ? 1 : 0, left: drives && ch?.side === 1 ? 1 : 0, right: drives && ch?.side === -1 ? 1 : 0 }, ...(drives ? {} : { without: BY_ITSELF }), says: { speed: `${Math.round(b.kmh)} km/h`, way: next, ...(load ? { load: `${load.tonnes.toFixed(1)} t` } : {}) } };
  }
  /** Where the vehicle's origin stands, on the national grid. */
  private stands(p: Pose, v: Vehicle) { return { x: p.east - Math.cos(p.yaw) * v.mid, y: p.north - Math.sin(p.yaw) * v.mid, z: p.low, yaw: p.yaw, pitch: -p.pitch, roll: p.roll }; }
  private put(car: Vehicle, world: World, p: Pick<Pose, "east" | "north" | "yaw" | "low" | "pitch" | "roll">) { const [x, z] = world.country.into(p.east - Math.cos(p.yaw) * car.mid, p.north - Math.sin(p.yaw) * car.mid); car.put([x, p.low, z], p.yaw, p.pitch, p.roll); }
  private tell(text: string) { this.note = text; this.noteUntil = this.t + 4; }
}
