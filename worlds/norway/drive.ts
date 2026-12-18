// Driving: the third way of getting about (./visit.ts), the visitor's own car, alone. The street engine (Leitbild's, copied into shared/street
// and never edited here) drives it through its public calls only: this page hands it the roads square by square, steps it ten times a second
// and draws the moment between the last two steps, at the height of the road the car is on (country.onRoad: a bridge's deck, a tunnel's
// floor). The keys, the words and the table are the engine's (hands.ts). A lone visitor's car is no shared scene, so it runs in the page;
// traffic and shared drives come from the server (coordinator, 18 December).
import { addRoads, CAR, Hands as Hand, network, street, type HandsOut, type Input, type Parcel, type Row, type Stepper, type Stretch } from "../../shared/street/src/index.ts";
import { ALONE, DRIVEN, ENDS_A, ENDS_B, SIDE, YIELD_A, YIELD_B } from "./facts.ts"; import type { Hands, Look, Spot, Way as Going } from "./visit.ts"; import type { Way } from "./ways.ts"; import type { World } from "./world.ts";

const ME = "me", TICK = street.step, CM = SIDE * 100, /** m above the road */ EYE = 1.2, REACH = 30;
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
interface Pose { east: number; north: number; yaw: number; y: number; kmh: number }
const turned = (a: number, b: number, f: number) => { let d = b - a; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return a + d * f; };

/** By car: the arrows tell it (faster, slower, the next road left or right), Space stops, T turns round; W A S D drive with one's own hands. */
export class Drive implements Going {
  readonly title = "Drive"; readonly help = "Up arrow: faster, down: slower; left or right: the next road on that side; Space stops, T turns round. W A S D: drive yourself. Drag to look.";
  readonly road = true; at: Spot = { east: 0, north: 0, turn: 0 };
  /** Every square's roads, once each (a square that comes again is the same), in the order they first came: a drive begun again takes
   *  them all, then those still to come. */
  private readonly parcels = new Map<string, Parcel>(); private S?: Stepper; private hand = new Hand(CAR); private clock = 0; private was?: Pose; private now?: Pose;
  private said: Input[] = []; private levers: HandsOut["levers"]; private look: [number, number] = [0, -.06]; private note = ""; private noteUntil = 0; private t = 0; private failed = "";
  /** Joined to a world as soon as it is made, before any square comes. */
  see(world: World) { world.country.onSquare = (i, j, ways) => { const key = i + "/" + j; if (this.parcels.has(key)) return; const p = parcelOf(i, j, ways); this.parcels.set(key, p); if (this.S) try { this.S.fill(p); } catch (e) { this.failed = (e as Error).message; } }; }
  begin(world: World, at: Spot) {
    const R = network(); for (const p of this.parcels.values()) addRoads(R, p); this.hand = new Hand(CAR); this.clock = 0; this.said = []; this.levers = undefined; this.look = [0, -.06]; this.failed = "";
    const s = startOf([...this.parcels.values()], at.east, at.north);
    try { this.S = street.begin({ roads: R, seed: "visit", cars: 0, things: [{ id: ME, at: { east: s.east, north: s.north, yaw: Math.PI / 2 - at.turn }, length: 4.5, top: 50 }] }); }
    catch { throw new Error("There is no road open to cars near this spot."); }
    this.now = this.was = this.pose(world, this.S.step([], []).rows); this.at = { east: this.now.east, north: this.now.north, turn: Math.PI / 2 - this.now.yaw };
  }
  /** Where the car is after a step, and the height of the road under it: from the road it is on, or, off the roads, the ground. */
  private pose(world: World, rows: Row[]): Pose {
    const r = rows.find((x) => x[0] === ME), c = world.country; if (!r) return this.now ?? { ...this.at, yaw: 0, y: 0, kmh: 0 };
    const { east, north, yaw } = r[1], w = this.S?.where(ME), [x, z] = c.into(east, north); let y: number | undefined;
    if (w) { const [id, from] = w.road.split(":").map(Number) as [number, number]; y = c.onRoad(id, from, w.along); }
    y ??= c.stand(x, z, (this.now?.y ?? c.height(x, z) ?? 0) + .5) ?? this.now?.y ?? 0; return { east, north, yaw, y, kmh: r[2][0]! * 3.6 };
  }
  step(world: World, dt: number, h: Hands): Look {
    const S = this.S!, ahead = S.ahead(ME), now = this.now!; this.t += dt; this.look = [this.look[0] + h.look[0], Math.max(-1.2, Math.min(.9, this.look[1] + h.look[1]))];
    // the keys every picture, so that no tap is lost; what they say goes to the engine at its next step
    const set = ahead?.set === undefined ? undefined : ahead.set === Infinity ? "road" as const : Math.round(ahead.set * 3.6 * 1000) / 1000, o = this.hand.step(dt, h.down, { allowsKmh: (ahead?.allows ?? 0) * 3.6, kmh: now.kmh, set, side: ahead?.choice?.side });
    for (const s of o.words) this.said.push({ thing: ME, word: s.word, ...(s.with ? { with: s.with } : {}) }); if (o.levers !== undefined) this.levers = o.levers; if (o.hint) this.tell(o.hint.text);
    for (this.clock += dt; this.clock >= TICK; this.clock -= TICK) {
      const inputs = [...this.said, ...(this.levers !== undefined ? [{ thing: ME, levers: this.levers }] : [])]; this.said = []; this.levers = undefined;
      const out = S.step(inputs, []); for (const a of out.answers) if (a.refused) this.tell(a.refused); this.was = this.now; this.now = this.pose(world, out.rows);
    }
    const a = this.was ?? this.now!, b = this.now!, f = Math.min(1, this.clock / TICK), east = a.east + (b.east - a.east) * f, north = a.north + (b.north - a.north) * f, yaw = turned(a.yaw, b.yaw, f), y = a.y + (b.y - a.y) * f;
    this.at = { east, north, turn: Math.PI / 2 - yaw }; const [x, z] = world.country.into(east, north), turn = Math.PI / 2 - yaw + this.look[0], tilt = this.look[1], eye: [number, number, number] = [x, y + EYE, z];
    const aim: [number, number, number] = [x + Math.sin(turn) * Math.cos(tilt) * REACH, eye[1] + Math.sin(tilt) * REACH, z - Math.cos(turn) * Math.cos(tilt) * REACH];
    const ch = ahead?.choice, told = this.t < this.noteUntil ? this.note : "", speed = `${Math.round(b.kmh)} km/h${set === undefined ? "" : set === "road" ? " · keeps what the road allows" : ` · keeps ${Math.round(set)} km/h`}`;
    return { eye, aim, fov: 60, note: this.failed || [speed, ch ? `next road ${ch.side > 0 ? "left" : "right"}${ch.metres === undefined ? "" : ` in ${Math.round(ch.metres)} m`}` : "", told].filter(Boolean).join(" · ") };
  }
  private tell(text: string) { this.note = text; this.noteUntil = this.t + 4; }
}
