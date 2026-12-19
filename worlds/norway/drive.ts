// Driving: the third way of getting about (./visit.ts), the visitor's own car, alone. The street engine (Leitbild's, copied into shared/street
// and never edited here) drives it through its public calls only: this page hands it the roads square by square, steps it ten times a second
// and draws the moment between the last two steps, at the height of the road the car is on (country.onRoad: a bridge's deck, a tunnel's
// floor). The keys, the words and the table are the engine's (hands.ts). A lone visitor's car is no shared scene, so it runs in the page;
// traffic and shared drives come from the server (coordinator, 18 December).
import { addRoads, CAR, Hands as Hand, network, street, type HandsOut, type Input, type Parcel, type Row, type Stepper, type Stretch } from "../../shared/street/src/index.ts";
import { ALONE, DRIVEN, ENDS_A, ENDS_B, SIDE, YIELD_A, YIELD_B } from "./facts.ts"; import type { Hands, Look, Spot, Way as Going } from "./visit.ts"; import type { Way } from "./ways.ts"; import { vehicle, type Vehicle } from "./vehicle.ts"; import type { World } from "./world.ts";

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
/** Where the visitor's car starts for a spot: on the nearest street of the squares at hand (any road but a service road: a car park, a
 *  driveway, a lane to a yard), so that a drive begins on a street; where they hold none, at the spot itself, as the engine finds the road
 *  nearest to it. */
export function startOf(parcels: readonly Parcel[], east: number, north: number): { east: number; north: number } {
  let best = { d: Infinity, east, north };
  for (const p of parcels) for (const r of p.roads) { if (r.kind === "service") continue; for (let k = 1; k < r.line.length; k++) { const [ax, ay] = r.line[k - 1]!, [bx, by] = r.line[k]!, dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) / (dx * dx + dy * dy || 1))), x = ax + dx * u, y = ay + dy * u, d = Math.hypot(x - east, y - north); if (d < best.d) best = { d, east: x, north: y }; } }
  return { east: best.east, north: best.north };
}
/** `ms`: its speed, m/s, under nought going back; `low`: the height of its origin (the rear axle's ground); `level`: on a bridge (1), in a tunnel (-1). */
type C3 = [number, number, number];
interface Pose { east: number; north: number; yaw: number; y: number; kmh: number; ms: number; pitch: number; low: number; level: number; lamps: number }
const turned = (a: number, b: number, f: number) => { let d = b - a; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return a + d * f; };

/** By car: the arrows tell it (faster, slower, the next road left or right), Space stops, T turns round; W A S D drive with one's own hands. */
export class Drive implements Going {
  readonly title = "Drive"; readonly help = "Up arrow: faster, down: slower; left or right: the next road on that side; Space stops, T turns round. W A S D: drive yourself. V: from the seat or from behind. Drag to look.";
  readonly road = true; at: Spot = { east: 0, north: 0, turn: 0 };
  /** Every square's roads, once each (a square that comes again is the same), in the order they first came: a drive begun again takes
   *  them all, then those still to come. */
  private readonly parcels = new Map<string, Parcel>(); private S?: Stepper; private hand = new Hand(CAR); private clock = 0; private was?: Pose; private now?: Pose;
  private said: Input[] = []; private levers: HandsOut["levers"]; private look: [number, number] = [0, -.06]; private note = ""; private noteUntil = 0; private t = 0; private failed = "";
  /** The vehicle drawn (./vehicle.ts), once the library has given it; which way along its road's line its nose points; where it was a step ago; the view from behind. */
  private car?: Vehicle; private coming?: Promise<Vehicle | undefined>; /** Whether a hand is on the levers (W A S D): an object from the hands sets it, null clears it. */ private hands = false; private dir = 1; private prev?: { road: string; along: number; east: number; north: number }; private behind = false; private vDown = false; private wheel = 0;
  /** Joined to a world as soon as it is made, before any square comes. */
  see(world: World) { this.coming = vehicle().then((v) => { if (v) { v.root.visible = false; world.scene.add(v.root); } return this.car = v; }); world.country.onSquare = (i, j, ways) => { const key = i + "/" + j; if (this.parcels.has(key)) return; const p = parcelOf(i, j, ways); this.parcels.set(key, p); if (this.S) try { this.S.fill(p); } catch (e) { this.failed = (e as Error).message; } }; }
  async begin(world: World, at: Spot) {
    const car = await this.coming; if (!car) throw new Error("The library offers no vehicle for the road.");
    const R = network(); for (const p of this.parcels.values()) addRoads(R, p); this.hand = new Hand(CAR); this.clock = 0; this.said = []; this.levers = undefined; this.look = [0, -.06]; this.failed = ""; this.dir = 1; this.prev = undefined; this.wheel = 0;
    const s = startOf([...this.parcels.values()], at.east, at.north);
    // what it plays, from its facts: its width keeps its body inside the road
    const me = { id: ME, at: { east: s.east, north: s.north, yaw: Math.PI / 2 - at.turn }, length: car.length, ...(car.width === undefined ? {} : { width: car.width }), ...(car.top === undefined ? {} : { top: car.top }) };
    try { this.S = street.begin({ roads: R, seed: "visit", cars: 0, things: [me] }); }
    catch { throw new Error("There is no road open to cars near this spot."); }
    this.now = this.was = this.pose(world, this.S.step([], []).rows); this.at = { east: this.now.east, north: this.now.north, turn: Math.PI / 2 - this.now.yaw }; car.root.visible = true;
  }
  /** Where the car is after a step, and the height of the road under it: from the road it is on, or, off the roads, the ground; under its two
   *  axles too, for how its nose lies, as far along the same road. */
  private pose(world: World, rows: Row[]): Pose {
    const r = rows.find((x) => x[0] === ME), c = world.country; if (!r) return this.now ?? { ...this.at, yaw: 0, y: 0, kmh: 0, ms: 0, pitch: 0, low: 0, level: 0, lamps: 0 };
    const { east, north, yaw } = r[1], w = this.S?.where(ME), [x, z] = c.into(east, north), was = this.prev, moved = was ? (east - was.east) * Math.cos(yaw) + (north - was.north) * Math.sin(yaw) : 0, v = this.car; let y: number | undefined, back: number | undefined, front: number | undefined;
    if (w) {
      const [id, from] = w.road.split(":").map(Number) as [number, number]; y = c.onRoad(id, from, w.along);
      // which way along its road's line the nose points: as `along` went while it moved
      if (was?.road === w.road && Math.abs(w.along - was.along) > .01 && Math.abs(moved) > .01) this.dir = Math.sign(w.along - was.along) * Math.sign(moved);
      if (v) { back = c.onRoad(id, from, w.along - this.dir * v.mid); front = c.onRoad(id, from, w.along + this.dir * (v.wheelbase - v.mid)); }
    }
    y ??= c.stand(x, z, (this.now?.y ?? c.height(x, z) ?? 0) + .5) ?? this.now?.y ?? 0; this.prev = w ? { road: w.road, along: w.along, east, north } : undefined;
    const kmh = (r[2][AT.speed!] ?? 0) * 3.6, pitch = v && back !== undefined && front !== undefined ? Math.atan2(front - back, v.wheelbase) : 0;
    return { east, north, yaw, y, kmh, ms: (moved < -.005 ? -1 : 1) * kmh / 3.6, pitch, low: back ?? y, level: r[2][AT.level!] ?? 0, lamps: LAMPS ? r[2][AT[LAMPS.id]!] ?? 0 : 0 };
  }
  step(world: World, dt: number, h: Hands): Look {
    const S = this.S!, ahead = S.ahead(ME), now = this.now!; this.t += dt; this.look = [this.look[0] + h.look[0], Math.max(-1.2, Math.min(.9, this.look[1] + h.look[1]))];
    // the keys every picture, so that no tap is lost; what they say goes to the engine at its next step
    const set = ahead?.set === undefined ? undefined : ahead.set === Infinity ? "road" as const : Math.round(ahead.set * 3.6 * 1000) / 1000, o = this.hand.step(dt, h.down, { allowsKmh: (ahead?.allows ?? 0) * 3.6, kmh: now.kmh, set, side: ahead?.choice?.side });
    for (const s of o.words) this.said.push({ thing: ME, word: s.word, ...(s.with ? { with: s.with } : {}) }); if (o.levers !== undefined) { this.levers = o.levers; this.hands = o.levers !== null; } if (o.hint) this.tell(o.hint.text);
    for (this.clock += dt; this.clock >= TICK; this.clock -= TICK) {
      const inputs = [...this.said, ...(this.levers !== undefined ? [{ thing: ME, levers: this.levers }] : [])]; this.said = []; this.levers = undefined;
      const out = S.step(inputs, []); for (const a of out.answers) if (a.refused) this.tell(a.refused); this.was = this.now; this.now = this.pose(world, out.rows);
    }
    const a = this.was ?? this.now!, b = this.now!, f = Math.min(1, this.clock / TICK), east = a.east + (b.east - a.east) * f, north = a.north + (b.north - a.north) * f, yaw = turned(a.yaw, b.yaw, f), y = a.y + (b.y - a.y) * f;
    this.at = { east, north, turn: Math.PI / 2 - yaw }; const [x, z] = world.country.into(east, north), car = this.car, pitch = a.pitch + (b.pitch - a.pitch) * f; let eye: C3 = [x, y, z], tilt = this.look[1];
    // the road chosen, found, and 150 m or less ahead: the indicator and the arrow on the bar blink together, 1.5 times a second
    const ch = ahead?.choice, near = ch?.metres !== undefined && ch.metres <= 150, beat = Math.floor(this.t * 3) % 2 === 0;
    if (h.down.has("KeyV") && !this.vDown) this.behind = !this.behind; this.vDown = h.down.has("KeyV");
    if (car) {
      // the vehicle where the engine has it: its origin half its length behind the engine's point, its nose as the road under its axles lies;
      // its steered wheels as its turning asks for (the bicycle's rule: wheelbase times the rate of turn over the speed); its lamps as the engine
      // says (every group whose bit is on), the indicators blinking with the arrow on the bar
      const ms = a.ms + (b.ms - a.ms) * f, [ox, oz] = world.country.into(east - Math.cos(yaw) * car.mid, north - Math.sin(yaw) * car.mid); car.put([ox, a.low + (b.low - a.low) * f, oz], yaw, pitch);
      if (Math.abs(b.ms) > .5) this.wheel = Math.atan(car.wheelbase * (turned(a.yaw, b.yaw, 1) - a.yaw) / TICK / b.ms);
      const lit = new Set(GROUPS.filter((g, k) => b.lamps & (1 << k) && (beat || (g !== "left" && g !== "right"))));
      car.move(dt, ms, this.wheel, lit);
      if (this.behind) { const t = yaw - this.look[0], m = car.at([car.mid, 0, 1.4]); eye = [m[0] - Math.cos(t) * 11, m[1] + Math.max(1, 3.2 - this.look[1] * 5), m[2] + Math.sin(t) * 11]; tilt = Math.atan2(m[1] - eye[1], 11); }
      else { eye = car.at(car.eye); tilt += pitch; }
    }
    const turn = Math.PI / 2 - yaw + this.look[0], aim: C3 = [eye[0] + Math.sin(turn) * Math.cos(tilt) * REACH, eye[1] + Math.sin(tilt) * REACH, eye[2] - Math.cos(turn) * Math.cos(tilt) * REACH];
    // the bar, in ride-along's words (driving-screen-words.md): the speed now; what it keeps ("let go:" before it while a hand is on); the road it will
    // take, the metres in steps of 5; a message for 4 s
    const told = this.t < this.noteUntil ? this.note : "", allows = Math.round((ahead?.allows ?? 0) * 3.6), keeps = set === undefined ? (this.hands ? "it stops" : "") : set === "road" ? "keeps what the road allows" : `keeps ${Math.round(set)} km/h${allows < set - .5 ? ` (${allows} here)` : ""}`;
    const way = ch ? `${near && !beat ? "\u2003" : ch.side > 0 ? "←" : "→"} ${ch.side > 0 ? "left" : "right"} ${ch.metres === undefined ? "at the next road that has one" : `in ${Math.max(5, Math.round(ch.metres / 5) * 5)} m`}` : "";
    return { eye, aim, fov: 60, note: this.failed || [`${Math.round(b.kmh)} km/h`, keeps && (this.hands ? "let go: " + keeps : keeps), way, told].filter(Boolean).join(" · ") };
  }
  private tell(text: string) { this.note = text; this.noteUntil = this.t + 4; }
}
