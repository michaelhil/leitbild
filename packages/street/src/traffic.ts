// How every vehicle drives: it keeps its distance (the vehicle ahead is anybody whose body lies on its way ahead), slows for bends, and
// enters a place where two ways meet only when that place is its own for as long as it needs it, and only if there is room beyond. Who
// goes first at each place is settled once (zones.ts); so that traffic never locks for good, a vehicle that stands short of places it
// holds gives them back, one that has waited long neither waits for a place held only by those queuing behind it nor for a longer
// waiter that cannot go itself, and whoever has the right of way still lets in somebody who has waited long. These rules are the live
// world page's (`giveway.ts`), kept as they are.
//
// Every road user follows the same rules; only the chooser of its way differs. A car of the background traffic wanders, choosing each
// way by a keyed chance. A unit follows a route to a place it was sent to, and stands there at the road's edge; with blue lights it
// goes first wherever it meets others, and whoever is ahead of it on its way makes way. Closing a road gives everybody who would drive
// into it a way round; opening it again gives every unit its quickest way again. A vehicle held by hand leaves the road and drives on
// levers until it is put back. Any place, any roads: nothing here knows a town. The same setup and the same commands at the same
// moments always give the same drive.
import { draw, pick, seedOf } from "./chance.ts";
import { turn, type XY } from "./geo.ts";
import { addLanes, inside, lanesIn, onPiece, type Lanes, type Piece } from "./lanes.ts";
import { addRoads, earlier, rankOf, type Edge, type Parcel, type Roads } from "./roads.ts";
import type { Net } from "./net.ts";
import { routerOf, TURN_TIME, type Router, type Spot } from "./routes.ts";
import { junctionsOf, ownWay, sideWay } from "./turns.ts";
import { addZones, zonesIn, type Zone, type Zones } from "./zones.ts";

export const TICK = 0.1;
/** Why a vehicle stands at the end of the roads known: the next road has a node that has not come. */
export const WAITING = "waiting for the road ahead";
/** m: half the length of a car of the background traffic. */
export const HALF = 2.25;
/** s: whoever has the right of way still lets in somebody who has stood this long at the line, except on a roundabout's ring with
 *  somebody within RING_BEHIND m behind it there: they would stand before the ways out, and then nobody can leave (Halden's small ring locked for good). */
const PATIENCE = 5, RING_BEHIND = 12;
/** radians: a curve that turns more than this leads back beside the way it came, as at the tip of a roundabout's island. */
const BACK = 2.6;
/** s: blue lights that have stood this long are an ordinary vehicle until they have driven BLUE_CALM m: nobody makes way for them or
 *  gives way to them as blue lights (whoever waits for blue lights that cannot come could otherwise hold what they need, and both wait for
 *  ever). */
const BLUE_STANDS = 5;
/** m: about five car lengths, so that the one they stood behind is clear of the stretch where they could not pass it (a guess, watched in
 *  the bar). Ended at the first move, the one that made way drove on, they followed a few centimetres, and it made way again. */
const BLUE_CALM = 30;
/** s: a vehicle standing this long short of places it holds gives them back. */
const GIVE_BACK = 5;
/** s: one that has waited this long stops waiting for places held only by its own queue, and for longer waiters that cannot go. */
const LOCKED = 8;
/** m: how far ahead a vehicle's way is always known. */
const AHEAD = 150;
/** m: a vehicle stops with its nose this far short of the places it waits for, and gives a place back once its tail is this far past. */
const SHORT = 1, PAST = 0.5;
/** m: no more than this is asked for at once. Real junctions make chains of up to 130 m; where the only way out of a few short roads is
 *  closed or has not come, the places follow one another without end. */
const CHAIN = 300;
/** No way that is known holds more pieces than this: real ones hold up to 42 (Halden, Oslo, Bergen), and pieces of no length would follow one another
 *  without end. A vehicle whose way is this full drives on to its end, and it grows again as the pieces behind it are forgotten. */
const PIECES = 400;
/** `wake`: the share of a ring's radius within which nobody comes in or goes (`Ring.sight`); a car is gone this many m outside every ring,
 *  or once it has stood this many s; so many come in a second at the most; a lane is weighed in stretches this long, m. */
const SIGHT = 0.6, LEAVES = 60, STOOD = 90, BIRTHS = 4, STRETCH = 40;
/** s: where somebody sees them, of the cars that have stood this long the one that has stood longest is taken away, one every LIFTS s: whatever
 *  locked, it comes free, and no whole queue is gone at once. Three times the longest stand of traffic that is not locked (61 s in 44 runs
 *  of half an hour or more in Halden, 49 s in 18 hours in Oslo and Trondheim). Never one that somebody goes along with (`Eye.rides`). */
const LOCKS = 180, LIFTS = 10;
/** m: the room a queue that stands needs for each vehicle in it, nose to nose. */
const ROOM = 6.5;
/** m: how far a vehicle standing at the road's edge or making way pulls over to the right, and how far one passing it pulls left. */
const ASIDE = 1.6, PASS = 1;
/** m/s: how fast a vehicle moves sideways; and, as it comes back from the road's edge into its lane, m sideways for each metre it drives at most. */
const SIDEWAYS = 1.2, PULLS_OUT = 0.3;
/** s: a vehicle that looks at nobody and would drive into the one before it within this finds it pulling over. */
const RUNS_UP = 4;
/** The lamps a vehicle lights, one bit each in this order (`Traffic.signals`): a page lights every lamp group whose bit is on, and blinks
 *  "left" and "right" (indicators, 1.5 times a second). */
export const SIGNALS = ["brake", "reverse", "left", "right", "blue", "head"] as const;
const BRAKE = 1, REVERSE = 2, LEFT = 4, RIGHT = 8, BLUE = 16, HEAD = 32;
/** m/s²: slowing more than this lights the brake lamps (less is rolling out, or the engine holding it back), for BRAKE_HOLD s at least:
 *  a driver's foot on the brake, not a lamp that flickers with every small change of speed. */
const BRAKES = 0.8, BRAKE_HOLD = 0.5;
/** rad: a way through a junction that turns more than this is a turn, and is indicated; less is straight on. */
const TURNS = 0.5;
/** A turn is indicated from INDICATE s before it at the speed the vehicle goes, but from INDICATE_M m at least, until it is made. */
const INDICATE = 4, INDICATE_M = 30;
/** Blue lights ahead within this many metres on its way: a vehicle makes way, on a road pulling over and stopping, in a junction driving
 *  on at MAKE_WAY m/s to clear it. */
const BLUE_REACH = 90, MAKE_WAY = 4;
/** m: how far from a lane somebody told of (`Body.road`) may be and is still on it; how far ahead its way is read. */
const LANE_REACH = 12, BODY_AHEAD = 90;
/** m before a junction where no unit stands (others could not pass it there). */
const MOUTH = 10;
/** m/s² on a dry road: braking that still lets a driver take another way at the next junction. */
const FIRM = 3;

/** How the roads are today. */
export type Conditions = "dry" | "wet" | "snow" | "ice";
export const GRIP: Record<Conditions, number> = { dry: 1, wet: 0.8, snow: 0.5, ice: 0.3 };

/** What the engine needs to know of a vehicle: facts of its component, never of code. */
export interface Vehicle { /** m */ len: number; /** m/s */ top?: number; /** m, when known */ width?: number }
export interface Part { z: Zone; k: 0 | 1; at: number; long: number }
export interface Chain { start: number; long: number; parts: Part[] }
/** A place it holds, to where (its tail past it), and where the places it was given together with it begin. */
interface Held { p: Part; end: number; start: number }
export interface Car {
  n: number;
  /** Given for a unit, made for a car of the background traffic. */ id: string; unit: boolean;
  /** Half its length, m, and its top speed, m/s. */ half: number; top: number;
  /** m, when known: its sides keep inside the road (`roomOf`). */ width?: number | undefined;
  /** How its driver drives: the share of the speed a careful driver takes, and the time kept to the vehicle before, s; the cars of `perKm` differ a little, all others are alike. */ pace: number; lag: number;
  /** The pieces of its way from the one it is on, and where each begins in its own metres. */ path: number[]; off: number[];
  /** Metres driven, and speed, m/s. */ s: number; v: number;
  /** s: how much longer its brake lamps stay lit (BRAKE_HOLD). */ braking: number;
  /** The meeting places on its way not yet asked for, in order. */ entries: Part[]; zi: number;
  /** The next places it must ask for before it may pass `base`. */ next: Chain | undefined; base: number;
  held: Held[]; wait: number; still: number; stuck: boolean;
  /** m: blue lights that stood BLUE_STANDS are an ordinary vehicle until they have driven this much further. */ calm: number;
  x: number; y: number; h: number; gap: number; lv: number; ld: Car | undefined;
  /** Everybody it found on its way this step, and whether only by where their bodies are (not on its own pieces). */ seen: { b: Car; gap: number; lv: number; side: boolean }[];
  /** How many ways it has chosen: the key of its next choice. */ chose: number;
  /** Where the places it was last given begin: its wait ends when it drives in there, not when it is given them. */ enter: number | undefined;
  /** A unit's: the pieces of its route still to come after its path, the place it is to end at, and where on its way it stands (its own
   *  metres; Infinity: it drives on); and the place it was sent to, as asked, until it arrives there (the spot is found again each time it routes). */
  route: number[]; goal: Spot | undefined; stop: number; aim: XY | Spot | undefined;
  /** Sent where the roads known do not reach yet: the place, the way it was given, and the point it drives to meanwhile. */ beyond?: { to: XY; way: readonly XY[] | undefined; at: XY } | undefined;
  /** Told to stand at a place on the road until told to go on. */ hold: { piece: number; m: number } | undefined;
  blue: boolean; arrived: number | undefined; /** Where it arrived it had been sent: there it parks by itself. Else it is a stand the engine gave it. */ came: boolean;
  /** Why it cannot go on, while it cannot: whoever holds it reads this. */ blocked: string | undefined; retry: number;
  /** Sideways from its lane, m, right positive: wanted, and as it is; and whether it makes way for blue lights. */ side: number; lat: number; making: boolean;
  /** Seconds left of a turn round on the spot; it stands while it turns. */ turning: number;
  /** Held by hand: off the road, driven by levers (each -1 to 1); `stops`: told to stop there, until a lever or a speed moves it again. */ free: { v: number; steer: number; stops?: boolean } | undefined; levers: { steer: number; go: number };
  /** A person drives it (nobody sent it, and it was started by a set speed above nought): it chooses its own ways and drives while it
   *  has a set speed; it never stands aside by itself. */ driven: boolean;
  /** The speed it was told to keep, m/s (Infinity: as the road allows); none: a vehicle a person drives without a goal stands. */ set: number | undefined;
  /** m/s²: what its engine can make of its weight and the slope just now, under nought where it slows down whatever is asked; none: as any vehicle. */ pull: number | undefined;
  /** The side chosen for the next road on that side (1 left, -1 right); once found, where that junction begins and where the road out
   *  begins (its own metres). */ choice: { side: 1 | -1; at?: number | undefined; out?: number | undefined } | undefined;
  /** Told to turn round: it stops, waits for room and turns. */ round: boolean;
  /** The level it was on when it was taken off the road by hand. */ level: number;
}
/** A ring round what is watched, scene metres; within `sight` m of its middle (left out: SIGHT of the radius) nobody sees a car come or go. */
export interface Ring { x: number; y: number; r: number; sight?: number }
/** Somebody is looking there: within `r` m nobody comes or goes, whatever the rings say. `rides`: the car they go along with, which is never taken for standing. */
export interface Eye { x: number; y: number; r: number; rides?: string }
export interface Stats { zones: number; gave: number; longestWait: number; hard: number; touches: number; km: number }
/** What happened to a unit, for whoever holds it and for the record. */
export interface Fact { t: number; car: string; what: "route" | "arrived" | "blocked" | "turned"; because?: string; metres?: number; seconds?: number }

export interface TrafficSetup {
  roads: Roads;
  /** Any text; the same seed gives the same traffic. */ seed: string;
  /** How many cars of the background traffic. */ cars: number;
  /** With `wake`: cars a km of lane on the smallest road at 30 km/h; more on a bigger one, fewer on a faster one (`busy`). */ perKm?: number;
  /** With `wake`: never more cars of the background traffic than this. */ most?: number;
  conditions?: Conditions;
  /** How a drive on the same roads stood (`kept`): it goes on from there, to the last digit; `cars` is then not read. */ kept?: string;
  /** Lanes, meeting places and router made before of these same roads and conditions (`netOf`), for many drives at once: none of them writes to
   *  it. Such a drive takes no more roads (`fill`). Left out: it makes its own. */ net?: Net;
  /** The net given is this drive's alone: `fill` grows it. No other drive may have been given it, and none may be afterwards:
   *  it ends with its drive, and a drive begun again from `kept` needs a new one. */ own?: true;
}
export interface Ahead { points: XY[]; allows: number; set: number | undefined; choice: { side: 1 | -1; metres: number | undefined } | undefined }
/** Something else on the road, as last heard: the traffic keeps clear of it as of any vehicle in its way. Half its length, m. */
export interface Body { x: number; y: number; h: number; half: number; v: number; /** m; left out: as wide as a car. Somebody walking takes less of the road. */ width?: number;
  /** It drives by the rules of the road on another map's word for where the road is: it is taken onto the nearest lane going its way (LANE_REACH), so
   *  that nobody meets it in the middle of the road, and stands at the road's edge while it stands. `blue`: with blue lights, and others make way;
   *  `way`: the points it comes to next, from which its way through the next junctions is read (left out: straight on). */
  road?: { blue?: boolean; way?: readonly XY[] };
  /** Somebody on foot: on the road; beside it, whom nobody on a lane minds; or where one on the road walks next. A car held by hand goes where no
   *  lane is, so it stops before everybody on foot, wherever they are. */
  foot?: "road" | "beside" | "next" }
export interface Traffic {
  roads: Roads; lanes: Lanes; zones: Zones; router: Router; cars: Car[]; stats: Stats; facts: Fact[];
  /** Seconds since the start. */ readonly t: number;
  /** The lamps a vehicle lights now: a bit for each of SIGNALS. */ signals(c: Car): number;
  /** The roads closed (`Edge.piece`, both ways). */ readonly closed: ReadonlySet<number>;
  step(): void;
  car(id: string): Car | undefined;
  /** Everything else that moves among the traffic, as last heard; until it is told again. */ others(bodies: readonly Body[]): void;
  /** A unit on the nearest road to a point (a main road within 60 m if there is one; with a heading, a lane going that way), standing
   *  until sent. One that is there already is taken from where it was. */
  unit(id: string, at: XY, vehicle?: Vehicle, h?: number): Car | string;
  /** A unit taken away. */ remove(id: string): string | undefined;
  /** Sent to a point (reached at the nearest open road), from where it is, the way it faces; a standing unit may turn round first. Where
   *  the roads known do not reach the point yet (an end of them still to come is nearer to it than any known road), it drives along `way`
   *  (the line a router of the whole map gives) to its last point the roads known reach, waits there for the road ahead, and goes on as
   *  the roads come; without a way it is refused. */
  send(id: string, to: XY, how?: { blue?: boolean; way?: readonly XY[] }): string | undefined;
  /** Stand at a place on its way (metres ahead, never short of its braking distance), or go on. */
  hold(id: string, ahead?: number): string | undefined;
  go(id: string): string | undefined;
  /** A three-point turn on a two-way road: it stops first (never in a junction), waits until nobody is within 15 m, and turns. */ turnRound(id: string): string | undefined;
  /** Blue lights on or off, while it drives on as it was told. */ blue(id: string, on: boolean): string | undefined;
  /** The speed to keep, km/h, or "road": as the road allows; left out: none. A person's vehicle without a goal drives while it has one
   *  and stands when it is taken away. */ speed(id: string, kmh?: number | "road"): string | undefined;
  /** How hard it can pull just now, m/s² (`Car.pull`): for a heavy vehicle, told again as its load, its speed and the slope change; left out: as any. */ pull(id: string, most?: number): string | undefined;
  /** The next road on that side, at the first junction it can still brake for that has one; left out: taken back. */ turn(id: string, side?: "left" | "right"): string | undefined;
  /** For whoever draws it: the next `metres` of its way as points every 2 m, what the road allows here (m/s), the speed it was told, and
   *  the side chosen with how far to that junction (undefined until it is found). */ ahead(id: string, metres?: number): Ahead | undefined;
  close(road: number, why?: string): void;
  open(road: number): void;
  /** The road (`Edge.piece`) at a point, the nearest within 15 m. */ roadAt(p: XY): number | undefined;
  /** A parcel of a map (`Parcel`): its roads join the network, with lanes and curves where both their nodes are complete. A vehicle waiting
   *  for the road ahead goes on; one whose way holds a piece with a new meeting place takes those it can no longer stop for (nobody can be
   *  on their other side yet) and reads the rest of its way again. */ fill(parcel: Parcel): void;
  /** Background traffic is kept within these rings alone, from the next whole second on: told again whenever they move; `eyes`: where somebody looks on besides. */ wake(rings: readonly Ring[], eyes?: readonly Eye[]): void;
  /** How many cars were taken away because they had stood too long out of sight (STOOD): often means that something keeps them standing. */ readonly cleared: number;
  /** How many were taken away where somebody may have seen it (LOCKS): each one ended or eased a lock. */ readonly lifted: number;
  /** The road a vehicle is on, as the map names it (`Stretch.id` joined by ":"), and how far along that road's line, m; off the road, undefined. */
  where(id: string): { road: string; along: number } | undefined;
  /** Levers (each -1 to 1), from whoever holds it. On its lane, going on and braking are a wished speed on its own way, with all its rules
   *  (a unit not sent somewhere goes by its own ways while go is held, and is given back when the levers are let go);
   *  steering, or backing up from standing, takes it off the road. Without levers nobody holds it: off the road it steers itself back onto
   *  the nearest lane going its way within 8 m and drives on (to where it was sent, by its own ways, or it stands); far from any, or
   *  standing, it stays where it is. */
  levers(id: string, to?: { steer: number; go: number }): string | undefined;
  /** What is left of a unit's way: metres, and its driving time. */
  left(id: string): { metres: number; seconds: number } | undefined;
  /** How the drive stands, as text: begun from it on the same roads (`TrafficSetup.kept`) it goes on as if it had never stopped, once
   *  it is told again what else is on the road (`others`). */
  kept(): string;
}
/** What every step works out again before anybody reads it: not kept. Every other field of a vehicle is. */
const PASSING = { gap: 1e9, lv: 0, ld: undefined, seen: [], side: 0, making: false };

/** The nets that were given to a drive, by their lanes: to one as its own, which it may grow, or to any that only read it. */
const GIVEN = new WeakMap<Lanes, "own" | "many">();
/** The net, if it is whole, of these roads and this grip, and nobody else's own. It only checks: the net is given when the drive is there. */
const fits = (net: Net, R: Roads, grip: number, own: boolean): Net => {
  const { lanes: L, zones: Z } = net, given = GIVEN.get(L);
  if (net.roads !== R) throw new Error("the net is of other roads than the drive");
  if (L.fills !== R.fills.length || Z.met !== L.pieces.length) throw new Error("the net is not whole: not all of its roads have their lanes and meeting places");
  if (L.grip !== grip) throw new Error("the net is of another grip than the drive's conditions");
  if (given === "own") throw new Error("the net is another drive's own");
  if (own && given) throw new Error("the net carries a drive already, and cannot be this one's own");
  return net;
};

export function traffic(setup: TrafficSetup): Traffic {
  const R = setup.roads, grip = GRIP[setup.conditions ?? "dry"], net = setup.net && fits(setup.net, R, grip, setup.own === true), L = net?.lanes ?? lanesIn(grip), Z = net?.zones ?? zonesIn(), P = L.pieces, seed = seedOf(setup.seed), W = net?.router ?? routerOf(R, L);
  const cars: Car[] = [], byId = new Map<string, Car>(), facts: Fact[] = [], closed = new Set<number>(); let J = junctionsOf(R, L);
  const stats: Stats = { zones: 0, gave: 0, longestWait: 0, hard: 0, touches: 0, km: 0 };
  const holders: [Car[], Car[]][] = [];
  /** The network's next parcel in: its lanes and curves, its meeting places; the pieces whose places grew. */
  const take = () => { addLanes(R, L); const grew = addZones(R, L, Z); W.grow(); while (holders.length < Z.zones.length) holders.push([[], []]); stats.zones = Z.zones.length; J = junctionsOf(R, L); return grew; };
  const was = setup.kept === undefined ? undefined : JSON.parse(setup.kept, (_, v) => v === "Infinity" ? Infinity : v) as { roads: string; fills: number; steps: number; births: number; closed: number[]; cars: KeptCar[]; wake?: { rings: Ring[]; eyes: Eye[]; perM: number; most: number; cleared: number; lifted: number } };
  if (net) {
    if (was && was.fills !== L.fills) throw new Error("this drive was kept with other parcels than the net has");
    while (holders.length < Z.zones.length) holders.push([[], []]); stats.zones = Z.zones.length;
  }
  while (L.fills < (was ? was.fills : R.fills.length)) take();
  let steps = 0, births = 0, bodies: Car[] = [], onFoot: readonly Body[] = [];
  /** The vehicles, and everything else on the road. */
  const everybody = () => bodies.length ? [...cars, ...bodies] : cars;
  const now = () => steps * TICK;
  /** Which way a vehicle indicates (1 left, -1 right, 0 neither): turning round (to the left), the next turn at a junction on its way
   *  from INDICATE s or INDICATE_M m before it until it is made, else pulling out to pass (left) or over to the road's edge or back (right). By hand,
   *  off its lane, neither. */
  const indicates = (c: Car): 1 | -1 | 0 => {
    if (c.free) return 0; if (c.turning > 0 || c.round) return 1;
    const reach = Math.max(INDICATE_M, INDICATE * c.v);
    for (let i = 0; i < c.path.length; i++) {
      const p = P[c.path[i]!]!; if (c.off[i]! - c.s - c.half > reach) break;
      if (p.kind !== "turn" || Math.abs(p.bend) < TURNS) continue;
      // at a junction (three roads or more meet), not where one road bends at a node
      const n = R.nodes[p.node]!, roads = new Set([...n.in, ...n.out].map((e) => R.edges[e]!.piece)); if (roads.size < 3) continue;
      return p.bend > 0 ? 1 : -1;
    }
    // a move it decided that it is making (not one its width alone makes on a narrow road)
    const to = Math.min(c.side, roomOf(c)); return c.side < c.lat - 0.3 && to < c.lat - 0.3 ? 1 : c.side > c.lat + 0.3 && to > c.lat + 0.3 ? -1 : 0;
  };
  /** The brake lamps after a step in which the size of its speed changed by `acc`, m/s². */
  const brakes = (c: Car, acc: number) => { c.braking = acc < -BRAKES ? BRAKE_HOLD : Math.max(0, c.braking - TICK); };
  /** How far right of its lane a vehicle may be where it is, so that its sides keep inside the road; no limit while its width is not
   *  known. On a curve, between what the road it comes from allows at its end and what the road it goes to allows at its start. */
  const roomOf = (c: Car) => {
    if (c.width === undefined) return Infinity; const p = P[c.path[0]!]!, m = c.s - c.off[0]!, half = c.width / 2;
    if (p.kind === "lane") return inside(R.edges[p.edge]!, p.s0 + m * (p.s1 - p.s0) / Math.max(p.len, 1e-9), half);
    const f = Math.max(0, Math.min(1, m / Math.max(p.len, 1e-9))), a = R.edges[p.edge]!, b = R.edges[p.to]!; return (1 - f) * inside(a, a.len, half) + f * inside(b, 0, half);
  };
  const say = (c: Car, what: Fact["what"], because?: string, left?: { metres: number; seconds: number }) => {
    if (c.unit) facts.push({ t: +now().toFixed(1), car: c.id, what, ...(because ? { because } : {}), ...(left ? { metres: Math.round(left.metres), seconds: Math.round(left.seconds) } : {}) });
  };

  /** Sent somewhere and not arrived yet: then the place it is to end at is where it goes, and nothing else is. Any other place to stand
   *  the engine gave it (where it was put, where it stands with nowhere to go, where it arrived) holds it only until somebody drives it. */
  const sent = (c: Car) => c.aim !== undefined;
  /** A person drives it: started by a set speed above nought (`driven`), or, nobody having sent it, while a hand holds its go lever on
   *  its lane. Nothing else starts a unit nobody sent or moves it from where it stands (Space, a side, turning round do not). */
  const driven = (c: Car) => c.driven || !sent(c) && !c.free && c.levers.go !== 0;
  /** A person's: a unit that nobody sent, driven or standing, and not one standing where it was sent. Nothing moves it sideways on the spot. */
  const own = (c: Car) => c.unit && !sent(c) && !(c.arrived !== undefined && c.came);
  /** A person's vehicle that stands and is told nothing: it wants no meeting place, and keeps none it has not driven into (standing at its line it would keep
   *  everybody else out for as long as it stands). */
  const idle = (c: Car) => driven(c) && !c.goal && c.set === undefined && c.levers.go <= 0 && c.v < 0.05;
  // ---- a vehicle's way: pieces added as it goes, from its route, or chosen by chance (more likely onto bigger roads, a service road
  // only when there is nothing else, sharply back only where nothing else leads on, onto a quiet road not even then, never onto a closed road)
  const choose = (c: Car, from: Piece): number | undefined => {
    if (c.route.length) { const nx = c.route[0]!; if (!from.next.includes(nx)) { c.route = []; return undefined; } c.route.shift(); return nx; }
    if (c.unit && !driven(c)) return undefined;
    if (from.kind === "turn") return from.next[0]!;
    if (driven(c)) { const x = ownWay(exitsOpen(c, from.id), rankOf(R.edges[from.edge]!)); if (!x) return undefined; c.route = x.pieces.slice(1); return x.pieces[0]!; }
    const ways = closed.size ? from.next.filter((t) => !W.shut(t, closed, W.road(c.path[0]!))) : from.next; if (!ways.length) return undefined;
    const w = ways.map((t) => { const into = R.edges[P[t]!.to]!; return into.quiet ? 1e-9 : Math.abs(P[t]!.bend) > BACK ? 1e-6 : into.minor ? 0.02 : (1 + rankOf(into)) ** 2; });
    return ways[pick(w, draw(seed, 1, c.n, c.chose++))]!;
  };
  /** A lane whose end has a road on that has no lane yet: one of its nodes has not come. */
  const coming = (p: Piece) => p.kind === "lane" && R.nodes[R.edges[p.edge]!.to]!.out.some((o) => L.laneOf[o]! < 0);
  /** Known at least `to` metres ahead, or to its goal; false where it cannot go on (then it stands short of the end and says why). */
  const extend = (c: Car, to: number): boolean => {
    for (;;) {
      const last = P[c.path.at(-1)!]!, end = c.off.at(-1)! + last.len; if (end - c.s >= to) return true; if (c.path.length >= PIECES) return false;
      if (!c.route.length && (c.goal ? last.id === c.goal.piece : c.unit && !driven(c))) return true;
      const nx = choose(c, last);
      if (nx === undefined) {
        if (!c.blocked) { c.blocked = coming(last) ? WAITING : c.unit ? "no way on" : "the roads on are closed"; say(c, "blocked", c.blocked); }
        return false;
      }
      c.path.push(nx); c.off.push(end);
      for (const e of Z.onPiece[nx]!) c.entries.push({ z: Z.zones[e.zone]!, k: e.k, at: end + e.a, long: e.long });
      if (c.goal && !c.route.length && nx === c.goal.piece) c.stop = end + c.goal.m;
    }
  };
  /** The next places to ask for: the first one not yet asked for, with every other that begins within `link` of the last one's end
   *  (derived so that a vehicle standing at the line of the next places has always given back the last ones). */
  const nextChain = (c: Car): Chain | undefined => {
    if (c.zi >= c.entries.length) { extend(c, AHEAD); if (c.zi >= c.entries.length) return undefined; }
    const link = 2 * c.half + SHORT + PAST + 0.5, e0 = c.entries[c.zi]!, ch: Chain = { start: e0.at, long: e0.long, parts: [e0] }; let j = c.zi + 1;
    while (ch.long < CHAIN) {
      if (j >= c.entries.length) { const before = c.entries.length; extend(c, ch.start + ch.long + link - c.s + 1); if (c.entries.length === before) break; continue; }
      const e = c.entries[j]!; if (e.at >= ch.start + ch.long + link) break;
      ch.long = Math.max(ch.long, e.at + e.long - ch.start); ch.parts.push(e); j++;
    }
    c.zi = j; return ch;
  };
  const setNext = (c: Car) => { c.next = nextChain(c); c.base = c.next ? c.next.start : Infinity; };
  const spot = (c: Car) => {
    const q = onPiece(P[c.path[0]!]!, c.s - c.off[0]!); c.x = q.x + Math.sin(q.h) * c.lat; c.y = q.y - Math.cos(q.h) * c.lat;
    c.h = c.turning > 0 ? q.h + Math.PI * c.turning / TURN_TIME : q.h;
  };
  /** How far right of the lane going its way a vehicle off the rails is, m: at the road's edge it is driven past as any other there. */
  const right = (c: { x: number; y: number; h: number }) => {
    const s = W.near([c.x, c.y], 4, c.h)[0]; if (!s) return 0;
    const q = onPiece(P[s.piece]!, s.m); return (c.x - q.x) * Math.sin(q.h) - (c.y - q.y) * Math.cos(q.h);
  };
  /** Somebody else on the road, as a vehicle others see: held by nobody here, off the rails, or on the lane it drives (`Body.road`). */
  const told = (o: Body): Car => {
    const { road, foot: _, ...at } = o, c: Car = { ...newCar(-1, "", true, o.half, 0, 0, 0), ...at, lat: right(o), free: { v: o.v, steer: 0 } };
    const s = road && W.near([o.x, o.y], LANE_REACH, o.h)[0]; if (!road || !s) return c;
    c.path = [s.piece]; c.s = s.m; c.free = undefined; c.blue = !!road.blue; c.lat = o.v < 0.5 ? ASIDE : 0;
    const way = road.way, off = (t: number) => { const next = P[P[t]!.next[0] ?? t]!; if (!way?.length) return Math.abs(P[t]!.bend); const q = onPiece(next, Math.min(15, next.len)); return fromLine(q.x, q.y, way); };
    for (let end = P[s.piece]!.len; end - c.s < BODY_AHEAD && c.path.length < PIECES;) {
      const last = P[c.path.at(-1)!]!; if (!last.next.length) break;
      const nx = last.kind === "turn" ? last.next[0]! : last.next.reduce((x, y) => off(y) < off(x) ? y : x); c.path.push(nx); c.off.push(end); end += P[nx]!.len;
    }
    spot(c); return c;
  };
  /** How fast a car held by hand may go and still stop short of whoever is on foot on the arc it steers, m/s. Bridges have nobody on foot. */
  const spares = (c: Car, v: number, steer: number) => {
    let most = Infinity; if (c.level !== 0) return most; const bend = Math.tan(steer) / (1.2 * c.half), r = Math.abs(bend) < 1e-4 ? 0 : 1 / Math.abs(bend), cos = Math.cos(c.h), sin = Math.sin(c.h);
    for (const b of onFoot) {
      const dx = b.x - c.x, dy = b.y - c.y; if (Math.abs(dx) > 200 || Math.abs(dy) > 200) continue;
      // along: metres it drives until it is level with them; off: how far beside its middle they then are
      const u = (dx * cos + dy * sin) * Math.sign(v), left = (dy * cos - dx * sin) * (bend < 0 ? -1 : 1), along = r ? r * Math.atan2(u, r - left) : u, off = r ? Math.abs(Math.hypot(u, r - left) - r) : Math.abs(left);
      const gap = along - c.half - 0.35; if (gap < -0.6 || off > (c.width ?? 1.9) / 2 + 0.35) continue; most = Math.min(most, Math.sqrt(2 * 5 * Math.max(0, gap - 0.3)));
    }
    return most;
  };
  /** Where its way is at s (its own metres). */
  const pointAt = (c: Car, s: number) => { let i = 0; while (i < c.path.length - 1 && c.off[i + 1]! <= s) i++; return onPiece(P[c.path[i]!]!, s - c.off[i]!); };
  /** The speed a careful driver wants at s: the piece's own, and slow enough for every piece ahead within braking distance; and no more
   *  than it was told (`told` false: as the road allows). */
  const want = (c: Car, s: number, told = true) => {
    let i = 0; while (i < c.path.length - 1 && c.off[i + 1]! <= s) i++;
    const p = P[c.path[i]!]!, at = (q: Piece, k: number) => (c.blue ? q.vb : q.v)[k]!; let v = at(p, Math.max(0, Math.min(p.v.length - 1, Math.round((s - c.off[i]!) / p.step))));
    const far = Math.max(80, c.v * c.v / (2 * L.ease) + 30);
    for (let j = i + 1; j < c.path.length; j++) { const d = c.off[j]! - s; if (d > far) break; v = Math.min(v, Math.sqrt(at(P[c.path[j]!]!, 0) ** 2 + 2 * L.ease * d)); }
    return Math.min(v * c.pace, c.top, told ? c.set ?? Infinity : Infinity);
  };
  /** The ways out of the junction a lane leads into that are not closed. */
  const exitsOpen = (c: Car, lane: number) => { const x = J.exits(lane); if (!closed.size) return x; const here = W.road(c.path[0]!); return x.filter((e) => !e.pieces.some((p) => W.shut(p, closed, here))); };
  const holdAt = (c: Car) => { if (!c.hold) return Infinity; const i = c.path.indexOf(c.hold.piece); return i >= 0 ? c.off[i]! + c.hold.m : Infinity; };
  const dropAll = (c: Car) => { for (const h of c.held) drop(holders[h.p.z.id]![h.p.k], c); c.held = []; };
  const entriesFrom = (c: Car, piece: number, m: number) => { c.entries = []; c.zi = 0; for (const e of Z.onPiece[piece]!) if (e.a + e.long > m - c.half) c.entries.push({ z: Z.zones[e.zone]!, k: e.k, at: e.a, long: e.long }); };

  const newCar = (n: number, id: string, unit: boolean, half: number, top: number, piece: number, m: number): Car => {
    const q = onPiece(P[piece]!, m);
    // no two drivers of the background traffic are alike; a unit's drives as the roads allow
    const same = unit || setup.perKm === undefined, pace = same ? 1 : 0.92 + 0.16 * draw(seed, 3, n, 0), lag = same ? 1.1 : 0.9 + 0.7 * draw(seed, 3, n, 1);
    return { n, id, unit, half, top, pace, lag, path: [piece], off: [0], s: m, v: 0, braking: 0, entries: [], zi: 0, next: undefined, base: Infinity, held: [], wait: 0, still: 0, stuck: false, calm: 0,
      x: q.x, y: q.y, h: q.h, chose: 0, enter: undefined, route: [], goal: undefined, stop: Infinity, aim: undefined, hold: undefined,
      blue: false, arrived: undefined, came: false, blocked: undefined, retry: 0, lat: 0, turning: 0, free: undefined, levers: { steer: 0, go: 0 },
      driven: false, set: undefined, pull: undefined, choice: undefined, round: false, level: P[piece]!.level, ...PASSING, seen: [] };
  };

  /** These roads, so that a drive kept on others is refused. */
  const mark = () => [P.length, Z.zones.length, P.reduce((l, p) => l + p.len, 0), L.grip].join(" ");
  // ---- a drive that goes on from how it stood: every field as it was, the places by their numbers
  if (was) {
    const k = was;
    if (k.roads !== mark()) throw new Error("this drive was kept on other roads");
    const part = ([zone, side, at]: readonly number[]): Part => { const z = Z.zones[zone!]!, o = side as 0 | 1; return { z, k: o, at: at!, long: z.side[o].long }; };
    for (const q of k.cars) {
      const c: Car = { ...newCar(q.n, q.id, q.unit, q.half, q.top, q.path[0]!, 0), ...q, entries: q.entries.map(part), next: undefined, held: [] };
      if (q.next) c.next = chainOf(c.entries.slice(c.zi - q.next, c.zi));
      for (const h of q.held) { const p = part(h); c.held.push(given(c, p, h[3]!)); holders[p.z.id]![p.k].push(c); }
      cars.push(c); byId.set(c.id, c);
    }
    for (const r of k.closed) closed.add(r); steps = k.steps; births = k.births;
  }

  // ---- the cars at the start: spread over the lanes by length, more on bigger roads, never inside a meeting place or within 11 m of another
  /** A car of the background traffic at m on lane p, with its way on, if nobody is within `room` m. */
  const place = (p: Piece, m: number, id: string, room = 11): Car | undefined => {
    const q = onPiece(p, m);
    if (everybody().some((b) => Math.hypot(b.x - q.x, b.y - q.y) < room)) return undefined;
    if (Z.onPiece[p.id]!.some((e) => m + HALF + 1 > e.a && m - HALF - 1 < e.a + e.long)) return undefined;
    const c = newCar(births++, id, false, HALF, Infinity, p.id, m);
    for (const e of Z.onPiece[p.id]!) if (e.a > m) c.entries.push({ z: Z.zones[e.zone]!, k: e.k, at: e.a, long: e.long });
    extend(c, AHEAD); setNext(c);
    c.v = Math.min(want(c, m), Math.sqrt(2 * L.ease * Math.max(0, c.base - SHORT - HALF - m)));
    cars.push(c); byId.set(c.id, c); return c;
  };
  /** A lane a car of the background traffic may be born on: not a service road, room for one. */
  const bornOn = (p: Piece) => p.kind === "lane" && p.len > 12 && !R.edges[p.edge]!.minor;
  const lanes = P.filter((p) => bornOn(p) && !R.edges[p.edge]!.quiet), weights = lanes.map((p) => p.len * (1 + rankOf(R.edges[p.edge]!)));
  for (let n = 0; n < setup.cars && setup.kept === undefined && lanes.length; n++)
    for (let tryN = 0; tryN < 60; tryN++) {
      const p = lanes[pick(weights, draw(seed, 0, n, tryN, 0))]!, m = HALF + 1 + draw(seed, 0, n, tryN, 1) * (p.len - 2 * HALF - 2);
      if (place(p, m, `car${births}`)) break;
    }

  // ---- background traffic round what is watched (`wake`); without it the cars of the start are all there are. Once a second: as many cars as
  // the lanes within the rings call for, `most` at the most. The first are spread over all of them; from then on one comes in only out of
  // sight (`Ring.sight`), with nobody within 60 m, the most a car coming needs to stop. One is gone that drove out (LEAVES), and out of
  // sight one that waits at the end of the roads known or has stood for STOOD s, whatever it stands for; in sight only one by one after LOCKS s: no jam lasts.
  let rings: readonly Ring[] | undefined, eyes: readonly Eye[] = [], cleared = 0, lifted = 0, perM = (setup.perKm ?? 0) / 1000, most = setup.most ?? Infinity, weighed = 0;
  if (was?.wake) ({ rings, eyes, perM, most, cleared, lifted } = was.wake);
  const stretches: { p: Piece; from: number; len: number; x: number; y: number; w: number }[] = [];
  /** How many cars a road carries beside the smallest at 30 km/h: a bigger one more, and where they drive faster they are further apart. */
  const busy = (e: Edge) => (1 + rankOf(e)) * (30 / 3.6) / e.limit;
  const tend = () => {
    const had = stretches.length;
    for (; weighed < P.length; weighed++) {
      const p = P[weighed]!; if (!bornOn(p)) continue; const n = Math.max(1, Math.round(p.len / STRETCH)), len = p.len / n, w = len * busy(R.edges[p.edge]!);
      for (let i = 0; i < n; i++) { const q = onPiece(p, (i + 0.5) * len); stretches.push({ p, from: i * len, len, x: q.x, y: q.y, w }); }
    }
    // in the map's order, so that the same roads give the same traffic in whatever parts they came
    if (stretches.length > had) stretches.sort((a, b) => { const p = R.edges[a.p.edge]!, q = R.edges[b.p.edge]!; return earlier(p.order, q.order) || a.from - b.from; });
    /** m outside the nearest ring (under nought: inside); and whether it lies away from the middle of all of them. */
    const out = (q: { x: number; y: number }) => { let d = Infinity; for (const g of rings!) d = Math.min(d, Math.hypot(q.x - g.x, q.y - g.y) - g.r); return d; };
    const aside = (q: { x: number; y: number }) => rings!.every((g) => Math.hypot(q.x - g.x, q.y - g.y) >= (g.sight ?? SIGHT * g.r)) && eyes.every((g) => Math.hypot(q.x - g.x, q.y - g.y) >= g.r);
    const ridden = new Set(eyes.map((g) => g.rides));
    let have = 0; for (const c of [...cars]) { if (c.unit) continue; if (out(c) > LEAVES || c.blocked === WAITING && aside(c)) remove(c); else if (c.still > STOOD && aside(c) && !ridden.has(c.id)) { cleared++; remove(c); } else have++; }
    if (steps % Math.round(LIFTS / TICK) === 0) { let long: Car | undefined; for (const c of cars) if (!c.unit && c.still > LOCKS && !ridden.has(c.id) && (!long || c.still > long.still)) long = c; if (long) { lifted++; have--; remove(long); } }
    const within = stretches.filter((s) => out(s) <= 0 && !closed.has(R.edges[s.p.edge]!.piece) && !R.edges[s.p.edge]!.quiet), due = Math.min(most, perM * within.reduce((l, s) => l + s.w, 0)), first = have === 0;
    const open = first ? within : within.filter(aside), ws = open.map((s) => s.w); if (!open.length) return;
    for (let k = 0; have + 0.5 < due && k < (first ? 4 * due : BIRTHS); k++) {
      const s = open[pick(ws, draw(seed, 2, steps, k, 0))]!, m = s.from + draw(seed, 2, steps, k, 1) * s.len;
      if (place(s.p, Math.max(HALF + 1, Math.min(s.p.len - HALF - 1, m)), `car${births}`, first ? 11 : 60)) have++;
    }
  };

  // ---- commands: a unit's way, closures, hands
  /** A place to stand on a lane: never inside a meeting place, within MOUTH m of the junction ahead, or where another unit stands or is
   *  to stand (moved back before them, or on past them where there is no room before). */
  const settle = (piece: number, m: number, half: number, me?: Car): Spot => {
    const p = P[piece]!, taken: [number, number][] = Z.onPiece[piece]!.map((e) => [e.a, e.a + e.long]); taken.push([p.len - MOUTH, Infinity]);
    for (const o of cars) {
      if (o === me || !o.unit || o.free) continue;
      if (o.goal) { if (o.goal.piece === piece) taken.push([o.goal.m - o.half, o.goal.m + o.half]); }
      else if (o.path[0] === piece) taken.push([o.s - o.off[0]! - o.half, o.s - o.off[0]! + o.half]);
    }
    taken.sort((a, b) => b[0] - a[0]); let x = m;
    for (const [a, b] of taken) if (x + half + 1 > a && x - half - 1 < b) x = a - half - 1.5;
    if (x < half) { x = m; for (const [a, b] of [...taken].reverse()) if (x + half + 1 > a && x - half - 1 < b) x = b + half + 1.5; }
    return { piece, m: Math.max(0, Math.min(p.len, x)), d: 0 };
  };
  const firm = (c: Car) => c.v < 1 ? 0 : c.v * c.v / (2 * FIRM * L.grip) + 2 * c.half;
  /** The index of the first lane on its way that it can still leave by another way (it ends beyond its firm braking distance). */
  const keep = (c: Car) => { const b = firm(c); for (let j = 0; j < c.path.length; j++) { const p = P[c.path[j]!]!; if (p.kind === "lane" && c.off[j]! + p.len - c.s > b) return j; } return c.path.length - 1; };
  /** Its way ends with the piece at index j: what lay beyond is given back and forgotten. */
  const cut = (c: Car, j: number) => {
    const end = c.off[j]! + P[c.path[j]!]!.len; c.path.length = j + 1; c.off.length = j + 1; c.route = [];
    for (let i = c.held.length - 1; i >= 0; i--) if (c.held[i]!.p.at >= end) { const p = c.held[i]!.p; drop(holders[p.z.id]![p.k], c); c.held.splice(i, 1); }
    const first = c.next ? c.entries.indexOf(c.next.parts[0]!) : -1; let k = c.entries.findIndex((e) => e.at >= end); if (k < 0) k = c.entries.length;
    c.entries.length = k; c.zi = first >= 0 && first < k ? first : Math.min(c.zi, k);
    if (c.enter !== undefined && c.enter >= end) c.enter = undefined;
    c.next = undefined; c.base = Infinity; c.stop = Infinity; c.blocked = undefined;
    if (c.choice) { c.choice.at = undefined; c.choice.out = undefined; }
  };
  /** On the other lane of its road, turning round where it stands. */
  const turnOn = (c: Car, piece: number, m: number) => {
    const was: XY = [c.x, c.y]; dropAll(c);
    c.path = [piece]; c.off = [0]; c.s = m; c.v = 0; entriesFrom(c, piece, m); c.next = undefined; c.base = Infinity; c.stop = Infinity; c.enter = undefined; c.route = []; c.blocked = undefined;
    if (c.hold) c.hold = { piece, m };
    c.choice = undefined;
    const q = onPiece(P[piece]!, m); c.turning = TURN_TIME; c.lat = -Math.hypot(q.x - was[0], q.y - was[1]); c.side = 0; say(c, "turned");
  };
  const left = (c: Car) => {
    if (!c.goal || c.arrived !== undefined) return undefined; let metres = 0, seconds = c.turning;
    for (let i = 0; i < c.path.length; i++) { const p = P[c.path[i]!]!, a = Math.max(c.s, c.off[i]!), b = Math.min(c.off[i]! + p.len, c.stop); if (b > a) { metres += b - a; seconds += W.seconds(p.id, a - c.off[i]!, b - c.off[i]!, c.blue); } }
    c.route.forEach((id, k) => { const b = k === c.route.length - 1 ? c.goal!.m : P[id]!.len; metres += b; seconds += W.seconds(id, 0, b, c.blue); });
    return { metres, seconds };
  };
  /** Room to turn round on the spot: nobody within 15 m. */
  const room = (c: Car) => everybody().every((o) => o === c || Math.hypot(o.x - c.x, o.y - c.y) >= 15);
  /** A new way to `to` from the first place it can still leave its way (standing on a lane: from where it stands, turning round first
   *  if that is quicker by two minutes); undefined if there is one, else why not. */
  const reroute = (c: Car, to: XY | Spot, because: string, j = keep(c), turn = c.v < 1 && j === 0 && !c.turning && room(c)): string | undefined => {
    const lane = P[c.path[j]!]!, from = { piece: lane.id, m: Math.max(0, Math.min(lane.len, c.s + firm(c) - c.off[j]!)) };
    // a place on a road now closed is reached at the nearest open road
    const there = "piece" in to ? (W.shut(to.piece, closed) ? ((q) => [q.x, q.y] as XY)(onPiece(P[to.piece]!, to.m)) : { piece: to.piece, m: to.m }) : to;
    const r = W.route({ from, to: there, closed, blue: c.blue, turn: turn && lane.kind === "lane" });
    if (!r) return R.complete.size < R.nodes.length ? "no way there on the roads known so far" : "no way there";
    if (r.turn) turnOn(c, r.pieces[0]!, r.m0); else cut(c, j);
    c.route = r.pieces.slice(1); c.goal = settle(r.pieces.at(-1)!, r.m1, c.half, c); c.arrived = undefined; c.blocked = undefined;
    if (!c.route.length) c.stop = c.off.at(-1)! + c.goal.m;
    extend(c, AHEAD); setNext(c); say(c, "route", because, left(c)); return undefined;
  };
  /** Nowhere to go: it stands at the first place it can brake for, straight on (onto a closed road only where there is no other; at the
   *  end of the roads known, at that end). */
  const standAhead = (c: Car) => {
    const off = (x: number) => Math.abs(P[x]!.bend) + (W.shut(x, closed) ? 10 : 0), way = [c.path[0]!]; let m = c.s - c.off[0]! + firm(c), p = P[way[0]!]!;
    while ((p.kind === "turn" || m > p.len) && p.next.length && way.length < PIECES) { m = Math.max(0, m - p.len); p = P[p.next.reduce((x, y) => off(y) < off(x) ? y : x)]!; way.push(p.id); }
    c.route = way.slice(1); c.goal = settle(p.id, m, c.half, c); c.stop = way.length > 1 ? Infinity : c.off[0]! + c.goal.m; extend(c, AHEAD); setNext(c);
  };
  /** A place to stand that the engine gave it (not one it was sent to): it never holds back whoever drives it. */
  const stands = (c: Car) => !sent(c) && !c.free && (c.goal !== undefined || c.stop < Infinity);
  const unstand = (c: Car) => {
    if (c.goal) { c.goal = undefined; c.route = []; c.arrived = undefined; }
    c.stop = Infinity; c.blocked = undefined; c.retry = 0; extend(c, AHEAD); if (!c.next) setNext(c);
  };
  const get = (id: string) => byId.get(id);
  const remove = (c: Car) => { dropAll(c); cars.splice(cars.indexOf(c), 1); byId.delete(c.id); };
  /** Commands are for units only (the background traffic drives itself). */
  const need = (id: string): Car | string => { const c = byId.get(id); return !c ? `there is no vehicle ${id}` : c.unit ? c : `${id} is not a unit`; };
  /** Said to who asks something of a vehicle that is steered by hand and only the road can give. */ const OFF = "It has to be back in its lane first";
  const turnRound = (c: Car): string | undefined => {
    if (c.free) return OFF; if (c.turning) return "turning already"; if (c.v > 1) return "still moving";
    const p = P[c.path[0]!]!; if (p.kind !== "lane") return "in a junction";
    const rev = R.edges[p.edge]!.rev; if (rev === undefined) return "a one-way road";
    const other = L.laneOf[rev]!;
    const s = W.near([c.x, c.y], 15).find((x) => x.piece === other); if (!s) return "no lane the other way";
    turnOn(c, other, s.m);
    if (sent(c)) { if (reroute(c, c.aim!, "turned round", 0, false)) { c.blocked = "no way there"; say(c, "blocked", c.blocked); } }
    else if (c.unit && !driven(c)) standAhead(c); else { extend(c, AHEAD); setNext(c); }
    return undefined;
  };
  /** A side chosen: of the junctions it can still brake for, the first with a road on that side gets its way laid through it, and that
   *  place is kept. With a goal, it finds its way on from the road it turns into. */
  const choiceFound = (c: Car) => {
    // one that nobody drives and nobody sent only remembers the side, until it drives
    const ch = c.choice; if (!ch || ch.at !== undefined || c.free || c.turning || !driven(c) && !sent(c)) return;
    for (let i = keep(c); i < c.path.length; i++) {
      const p = P[c.path[i]!]!; if (p.kind !== "lane") continue;
      const ex = exitsOpen(c, p.id); if (!ex.length) continue;
      const laid = ex.find((x) => x.pieces.every((q, k) => c.path[i + 1 + k] === q)), ring = R.edges[p.edge]!.round;
      // in the ring of a roundabout: right is the next way out, left the one after the way it takes now
      const ok = ex.filter((x) => !x.minor && !x.back), x = ring ? (ch.side < 0 ? ok[0] : ok[(laid ? ok.indexOf(laid) : -1) + 1]) : sideWay(ex, ch.side, laid ?? ownWay(ex, rankOf(R.edges[p.edge]!)));
      if (!x) continue;
      if (x !== laid) { cut(c, i); c.route = [...x.pieces]; extend(c, AHEAD); }
      const k = c.path.indexOf(x.lane, i + 1), at = c.off[i]! + p.len, out = k >= 0 ? c.off[k]! : at;
      if (x !== laid && sent(c) && k >= 0) reroute(c, c.aim!, "a side chosen", k, false);
      if (!c.next) setNext(c);
      ch.at = at; ch.out = out; return;
    }
  };
  /** Its way through the junctions ahead as it would take it by itself again: what a choice laid is given back. */
  const unchoose = (c: Car) => {
    if (c.choice?.at === undefined) return; const j = keep(c); cut(c, j);
    if (sent(c)) reroute(c, c.aim!, "taken back", j); else { extend(c, AHEAD); setNext(c); }
  };
  /** Back on a lane after being held by hand, on its way again. */
  const putBack = (c: Car, s: Spot) => {
    const q = onPiece(P[s.piece]!, s.m); c.lat = (c.x - q.x) * Math.sin(q.h) - (c.y - q.y) * Math.cos(q.h);
    c.path = [s.piece]; c.off = [0]; c.s = s.m; c.v = Math.max(0, c.free!.v); c.free = undefined; c.levers = { steer: 0, go: 0 }; entriesFrom(c, s.piece, s.m);
    if (sent(c)) { if (reroute(c, c.aim!, "put back on the road", 0, false)) { c.blocked = "no way there from here"; c.retry = 0; say(c, "blocked", c.blocked); } }
    else if (driven(c)) { extend(c, AHEAD); setNext(c); } else standAhead(c);
    spot(c);
  };

  // a place held only by those queuing behind this one: they cannot leave it before this one goes
  /** `b` waits in the queue behind `a` (a is its vehicle before, or the one before that, ...). */
  /** It gives back the places it holds and has not entered yet, and asks for them again in its turn. */
  const giveBack = (a: Car) => {
    const ahead = a.held.filter((q) => a.s + a.half + SHORT < q.start + 0.3); if (!ahead.length) return;
    const first = Math.min(...ahead.map((q) => q.start));
    for (const q of ahead) { drop(holders[q.p.z.id]![q.p.k], a); a.held.splice(a.held.indexOf(q), 1); }
    a.zi = a.entries.findIndex((e) => e.at >= first); a.enter = undefined; setNext(a);
  };
  const queues = (b: Car, a: Car) => { for (let c = b.ld, i = 0; c && i < 12; c = c.ld, i++) if (c === a) return true; return false; };
  const behind = (a: Car, z: Zone, o: 0 | 1) => holders[z.id]![o].every((b) => b === a || queues(b, a));
  /** On a roundabout's ring, or on the curve into it or out of it. */
  const ringed = (c: Car) => { const p = P[c.path[0]!]!; return !!R.edges[p.edge]!.round || !!R.edges[p.to]!.round; };
  const touching = new Map<number, [Car, Car]>();
  /** Of two waiters, who goes first: whoever has waited longer, on equal waits the lower number. */
  const before = (b: Car, a: Car) => b.wait > a.wait || (b.wait === a.wait && b.n < a.n);
  /** `a` drives past `b`, which stands at the road's edge (only blue lights past one that stands there for them), pulling left as it passes. */
  /** Blue lights that others make way and give way for: on, not standing longer than BLUE_STANDS, and not within BLUE_CALM of where they stood. */
  const calling = (c: Car) => c.blue && c.still <= BLUE_STANDS && c.calm <= 0 || heedless(c);
  /** One another map moves (`Body.road`): it looks at nobody, so everybody lets it go first while it drives. */
  const heedless = (c: Car) => c.n < 0 && !c.free && c.v > 1;
  const passes = (a: Car, b: Car) => b.lat > 1.2 && a.lat < 0.6 && !a.making && b.v < 0.5 && (a.blue || !b.making);
  /** Nobody comes the other way (on its left, not pulled over) before `a` is past `b`, `ahead` m ahead, and there is room for it beyond `b`
   *  (nobody slow on its way within its length and 4 m); once it has pulled out it goes on. */
  const clear = (a: Car, b: Car, ahead: number) => {
    if (a.lat < -0.5) return true;
    const L = ahead + b.half + a.half + 3, T = L / Math.max(a.v, 4), dx = Math.cos(a.h), dy = Math.sin(a.h);
    for (const c of everybody()) {
      if (c === a || c === b || c.lat > 1.2) continue;
      const u = c.x - a.x, v = c.y - a.y, along = u * dx + v * dy, left = v * dx - u * dy;
      const dot = dx * Math.cos(c.h) + dy * Math.sin(c.h);
      if (left > 0.5 && left < 4.5 && along > -5 && along < L + c.v * T + 10 && dot < -0.5) return false;
      if (Math.abs(left) < 2 && dot > 0.5 && c.v < 3 && along > ahead + b.half && along < ahead + b.half + 2 * a.half + 4 + c.half) return false;
    }
    return true;
  };

  const step = () => {
    if (rings && steps % 10 === 0) tend();
    const t = now();
    for (const c of cars) if (c.choice && c.choice.at === undefined) choiceFound(c);
    // where everybody's way runs over the next 80 m: who comes to which piece, and how far from its start; who is on which piece now
    const coming = new Map<number, { c: Car; off: number }[]>(), onIt = new Map<number, Car[]>(), all = everybody();
    for (const c of all) {
      if (c.free) continue; if (c.n >= 0) { const l0 = onIt.get(c.path[0]!); if (l0) l0.push(c); else onIt.set(c.path[0]!, [c]); }
      for (let i = 0; i < c.path.length; i++) { const d = c.off[i]! - c.s; if (d > 80) break; const l = coming.get(c.path[i]!); if (l) l.push({ c, off: d }); else coming.set(c.path[i]!, [{ c, off: d }]); }
    }
    const toward = (z: Zone, o: 0 | 1) => { const e = z.side[o], out: { b: Car; d: number }[] = []; for (const q of coming.get(e.piece) ?? []) out.push({ b: q.c, d: q.off + e.a - q.c.half }); return out; };

    // who makes way: whoever is ahead of blue lights on their way; a unit standing with nowhere to go (arrived, never sent, or with no
    // way on) stands at the road's edge
    // one that nobody sent wants the edge whenever nobody drives it, and comes there as it rolls to its stand (below)
    for (const c of cars) { c.making = false; c.side = c.unit && !c.free && !driven(c) && (own(c) || c.v < 0.5 && (c.arrived !== undefined || !c.goal || !!c.blocked)) ? ASIDE : 0; }
    for (const b of all) {
      if (!calling(b) || b.free || b.turning) continue;
      // one without blue lights only finds those gone from its way that it would soon drive into
      if (!b.blue) { for (let i = 0; i < b.path.length; i++) { const d0 = b.off[i]! - b.s; if (d0 > 60) break; for (const o of onIt.get(b.path[i]!) ?? []) { const d = d0 + o.s - o.off[0]!, gap = d - b.half - o.half; if (o !== b && !o.blue && d > 0 && o.v < b.v && gap < 4 + (b.v - o.v) * RUNS_UP) { o.making = true; o.side = ASIDE; } } } continue; }
      for (let i = 0; i < b.path.length; i++) { const d0 = b.off[i]! - b.s; if (d0 > BLUE_REACH) break; for (const o of onIt.get(b.path[i]!) ?? []) { if (o === b || o.blue) continue; const d = d0 + o.s - o.off[0]!; if (d > 0 && d < BLUE_REACH) { o.making = true; o.side = ASIDE; } }
        // and whoever comes the other way on the same road
        const p = P[b.path[i]!]!, rev = p.kind === "lane" ? R.edges[p.edge]!.rev : undefined; if (rev === undefined) continue;
        const q = P[L.laneOf[rev]!]!; for (const o of onIt.get(q.id) ?? []) { if (o.blue) continue; const d = d0 + q.len - (o.s - o.off[0]!); if (d > 0 && d < BLUE_REACH) { o.making = true; o.side = ASIDE; } } }
    }

    // the vehicle before: anybody whose body lies on the way ahead, except one it drives past at the road's edge
    for (const a of cars) {
      a.seen.length = 0; if (a.free || a.turning) continue;
      const far = 8 + a.v * 4, dx = Math.cos(a.h), dy = Math.sin(a.h); let near: Car[] | undefined;
      for (const b of all) {
        if (b === a || b.free && b.n >= 0 && b.level !== P[a.path[0]!]!.level) continue; const u = b.x - a.x, v = b.y - a.y; if (Math.abs(u) > far + 5 || Math.abs(v) > far + 5) continue;
        const i = b.free ? -1 : a.path.indexOf(b.path[0]!);
        if (i >= 0) {
          const d = a.off[i]! + (b.s - b.off[0]!) - a.s;
          if (d > 0 && d < far + 5) { if (passes(a, b) && clear(a, b, d)) { if (d < 25) a.side = -PASS; continue; } a.seen.push({ b, gap: d - a.half - b.half, lv: b.v, side: false }); continue; }
        }
        const dot = dx * Math.cos(b.h) + dy * Math.sin(b.h); if ((dot < -0.5 && b.lat > -0.5 && !b.free) || u * dx + v * dy < 0.5) continue;
        if (passes(a, b) && clear(a, b, u * dx + v * dy)) { if (u * dx + v * dy < 25) a.side = -PASS; continue; }
        (near ??= []).push(b);
      }
      if (near) {
      const k1 = Math.max(1, Math.floor(far)), ahead = new Float64Array(k1 * 2);
      for (let k = 1; k < k1; k++) { const q = pointAt(a, a.s + k); ahead[k * 2] = q.x; ahead[k * 2 + 1] = q.y; }
      for (const b of near) {
        const bx = Math.cos(b.h), by = Math.sin(b.h), dot = dx * bx + dy * by, side = b.n < 0 && b.width !== undefined ? (1.2 + b.width / 2) ** 2 : 4;
        for (const o of [-b.half, 0, b.half]) {
          const px = b.x + bx * o, py = b.y + by * o; let best = side, arc = 0;
          for (let k = 1; k < k1; k++) { const q = (ahead[k * 2]! - px) ** 2 + (ahead[k * 2 + 1]! - py) ** 2; if (q < best) { best = q; arc = k; } }
          if (!arc) continue;
          const j = Math.min(k1 - 1, arc + 1), ux = ahead[j * 2]! - ahead[arc * 2]!, uy = ahead[j * 2 + 1]! - ahead[arc * 2 + 1]!, l = Math.hypot(ux, uy) || 1;
          const at = arc + Math.max(-1, Math.min(1, ((px - ahead[arc * 2]!) * ux + (py - ahead[arc * 2 + 1]!) * uy) / l));
          const gap = at - (dot > 0.3 ? o + b.half : 1) - a.half; if (dot <= 0.3 && gap > a.v * a.v / 6 + 4) continue;
          a.seen.push({ b, gap, lv: Math.max(0, b.v * dot), side: true });
        }
      }
      }
    }
    // one that has pulled out to pass and one at the road's edge keep apart while alongside each other (also where their ways part): the one
    // out stays out, the one at the edge stays there, until they are clear of each other; so does one at the edge beside one that looks at nobody
    for (const a of all) {
      if (a.free || a.lat > -0.3 && !heedless(a)) continue; const dx = Math.cos(a.h), dy = Math.sin(a.h);
      for (const b of all) {
        if (b === a || b.lat < 0.5) continue; const u = b.x - a.x, v = b.y - a.y; if (Math.abs(u) > 15 || Math.abs(v) > 15) continue;
        const along = u * dx + v * dy, right = u * dy - v * dx; if (dx * Math.cos(b.h) + dy * Math.sin(b.h) < 0.5 || right < 0 || right > 5) continue;
        if (Math.abs(along) < a.half + b.half + 1) { a.side = Math.min(a.side, -PASS); b.side = Math.max(b.side, ASIDE); }
      }
    }
    // the nearest is the vehicle before; but two that each find the other only by where their bodies are cannot both wait: the one in
    // the places it holds goes (if both or neither are, the lower number), and waits only for whoever else is on its way
    const nearest = (a: Car, not?: Car) => { let best: Car["seen"][number] | undefined; for (const q of a.seen) if (q.b !== not && (!best || q.gap < best.gap)) best = q; return best; };
    const mine = (c: Car) => c.held.some((h) => c.s + c.half + SHORT >= h.start);
    const side = new Map<Car, boolean>(); /** m each drove on its lane in this step. */ const drove = new Map<Car, number>();
    for (const a of cars) { const q = nearest(a); a.gap = q ? q.gap : 1e9; a.lv = q ? q.lv : 0; a.ld = q?.b; side.set(a, !!q?.side); }
    for (const a of cars) {
      const b = a.ld; if (!b || b.ld !== a || !side.get(a) || !side.get(b) || b.n < a.n) continue;
      const go = mine(a) !== mine(b) ? (mine(a) ? a : b) : a, stay = go === a ? b : a, q = nearest(go, stay);
      go.gap = q ? q.gap : 1e9; go.lv = q ? q.lv : 0; go.ld = q?.b;
    }

    // who asks for the next meeting places: the ones with the right of way (or blue lights) first, then whoever has waited longest
    const ask = cars.filter((a) => a.next && !idle(a) && !a.free && !a.turning && a.base < Math.min(a.stop, holdAt(a))).map((a) => { const h = a.next!, d = a.base - SHORT - a.half - a.s, low = !calling(a) && h.parts.some((p) => p.z.first === 1 - p.k); return { a, h, d, low }; })
      .filter((q) => q.d < (q.low ? Math.min(13, q.a.v * q.a.v / (2 * L.ease) + q.a.v + 4) : q.a.v * q.a.v / (2 * L.ease) + q.a.v * 1.2 + 5))
      .sort((p, q) => Number(p.low) - Number(q.low) || q.a.wait - p.a.wait || p.a.n - q.a.n);
    for (const { a, h } of ask) {
      let free = true, held = false;
      // room beyond: never into a place the queue ahead will not leave room past, wherever each in it may still have to stand (where it
      // stands now, or at the line of the places it has not been given yet); but where the queue ahead leads round to itself, as on a full
      // ring, room comes only if it moves: then, having waited long, it closes up
      if (a.ld && !(a.wait > LOCKED && queues(a, a))) {
        const rear = a.s + a.half + a.gap; if (rear < a.base - SHORT && !a.ld.held.length) free = false;
        let b: Car | undefined = a.ld, at = rear, between = 0;
        for (let i = 0; b && i < 8; i++) { const stands = b.v < 1 ? at : at + Math.max(0, b.base - SHORT - b.half - b.s); if (stands - between * ROOM < a.base + h.long + 2 * a.half + 1) { free = false; break; } if (b.v < 1 || at > a.base + h.long + 40) break; at += 2 * b.half + b.gap; between++; b = b.ld; }
      }
      const queued = !free;
      for (const p of h.parts) {
        if (!free) break; const z = p.z, o = (1 - p.k) as 0 | 1;
        if (holders[z.id]![o].some((b) => b !== a) && !(a.wait > LOCKED && behind(a, z, o))) { free = false; held = true; break; }
        const rivals = toward(z, o), blues = rivals.filter((r) => calling(r.b) && r.b !== a);
        const D = p.at + p.long + a.half - a.s, top = 7, up = Math.max(0, top - a.v) / L.ease, run = a.v * up + L.ease / 2 * up * up;
        const out = D < run ? (-a.v + Math.sqrt(a.v * a.v + 2 * L.ease * D)) / L.ease : up + (D - run) / Math.max(top, a.v);
        // blue lights go first wherever they meet others (unless they wait in the queue behind: then they come only once it moves on; and
        // not once they have stood BLUE_STANDS, until they have driven BLUE_CALM);
        // between two with blue lights the ordinary rules decide
        if (!calling(a) && blues.some(({ b, d }) => d >= -1 && d < 75 && d / Math.max(b.v, 4) < out + 2 && !queues(b, a))) { free = false; break; }
        const others = calling(a) ? blues : rivals;
        if (calling(a) && !blues.length) continue;
        if (z.first === p.k) {
          // whoever has the right of way still lets somebody in who has stood there for long, unless that would hold up a ring
          if (!calling(a) && !(ringed(a) && cars.some((c) => c.ld === a && c.gap < RING_BEHIND && ringed(c))) && others.some(({ b, d }) => b !== a && b.wait >= PATIENCE && before(b, a) && !(a.wait > LOCKED && b.stuck) && d < 8 && d >= -1)) { free = false; break; }
          continue;
        }
        for (const { b, d } of others) {
          if (b === a || d < -1 || d > 75) continue;
          if (z.first === -1) { if (b.wait > a.wait + 0.5 && d < 8 && !(a.wait > LOCKED && b.stuck)) { free = false; break; } continue; }
          // one that stands counts only at its line, and only if it has stood there longer: it may be waiting for somebody else
          if (b.v < 0.5 || (a.wait > PATIENCE && b.v < 5)) { if (d > 4 || !before(b, a) || (a.wait > LOCKED && b.stuck)) continue; free = false; break; }
          if (d / Math.max(b.v, 4) < out + 1.2) { free = false; break; }
        }
      }
      a.stuck = queued || held;
      if (free) {
        // one that goes before those queuing behind it (it has waited long) takes the place from them: they ask again in their turn (not
        // from one it queues behind itself: a ring of queues would take it round and round)
        for (const p of h.parts) for (const b of [...holders[p.z.id]![(1 - p.k) as 0 | 1]]) if (b !== a && !queues(a, b)) giveBack(b);
        for (const p of h.parts) { holders[p.z.id]![p.k].push(a); a.held.push(given(a, p, h.start)); }
        if (a.wait > 0.5) { stats.gave++; stats.longestWait = Math.max(stats.longestWait, a.wait); }
        a.enter = h.start; setNext(a);
      } else if (a.v < 0.6) a.wait += TICK;
    }

    // everybody moves: keeping its distance, slowing for bends, stopping at the line of places not yet its own and where it is to stand
    for (const a of cars) {
      if (a.free) {
        // less lock the faster it goes (no more than 4 m/s² sideways)
        const f = a.free, l = a.levers, wb = 1.2 * a.half, most = Math.min(0.55, Math.atan(4 * wb / Math.max(1, f.v * f.v))); let aim = l.steer * most, acc: number;
        if (f.stops) acc = -Math.sign(f.v) * Math.min(6 * L.grip, Math.abs(f.v) / TICK);
        else if (l.steer !== 0 || l.go !== 0) acc = l.go > 0 ? Math.min(l.go * 1.5 * L.ease, a.pull ?? Infinity) : l.go < 0 ? (f.v > 0.2 ? l.go * 6 * L.grip : l.go) : -0.3 * Math.sign(f.v);
        else {
          // nobody holds it: one that was sent, or told a speed, steers itself back onto the nearest lane going its way within 8 m, at the
          // speed it has (told a speed, at least at walking pace); far from one, or rolling back, it comes to a stand where it is. So does
          // one that only a person drives, as it does on its lane, its wheels straight: it goes nowhere they did not steer it
          const s = f.v > -0.1 ? W.near([a.x, a.y], 8, a.h, closed)[0] : undefined, vt = Math.max(Math.abs(f.v), driven(a) && a.set !== undefined ? 3 : 0);
          const p = s && P[s.piece]!; if (s && p && vt >= 0.5 && s.d < 0.4 && Math.abs(turn(a.h, onPiece(p, s.m).h)) < 0.06) { putBack(a, s); continue; }
          if (s && p && vt >= 0.5 && (sent(a) || a.set !== undefined)) {
            const look = Math.max(6, 1.5 * vt), q = onPiece(p, Math.min(p.len, s.m + look));
            aim = Math.max(-most, Math.min(most, Math.atan(2 * wb * Math.sin(turn(a.h, Math.atan2(q.y - a.y, q.x - a.x))) / look)));
            acc = Math.max(-2, Math.min(1, (vt - f.v) / TICK));
          } else acc = -Math.sign(f.v) * Math.min(3 * L.grip, Math.abs(f.v) / TICK);
        }
        f.steer += Math.sign(aim - f.steer) * Math.min(Math.abs(aim - f.steer), 0.8 * TICK);
        const was = f.v; f.v = Math.max(-4, Math.min(Math.min(a.top, 40), f.v + acc * TICK)); if (acc <= 0 && Math.abs(f.v) < 0.1 || l.go > 0 && was >= 0 && f.v < 0) f.v = 0;
        const may = f.v ? spares(a, f.v, f.steer) : Infinity, spared = Math.abs(f.v) > may; if (spared) f.v = Math.sign(f.v) * may;
        brakes(a, l.go > 0 && !spared ? 0 : (Math.abs(f.v) - Math.abs(was)) / TICK);
        a.h += f.v * Math.tan(f.steer) / (1.2 * a.half) * TICK; a.x += Math.cos(a.h) * f.v * TICK; a.y += Math.sin(a.h) * f.v * TICK;
        a.v = Math.abs(f.v); a.lat = right(a); a.still = a.v < 0.05 ? a.still + TICK : 0; stats.km += a.v * TICK / 1000; continue;
      }
      if (a.turning > 0) { a.turning = Math.max(0, a.turning - TICK); a.v = 0; brakes(a, 0); a.still += TICK; continue; }
      const to = (gap: number, v: number) => { const s = 1.8 + Math.max(0, a.v * a.lag + a.v * (a.v - v) / (2 * Math.sqrt(1.5 * 2))); return -1.5 * (s / Math.max(0.3, gap)) ** 2; };
      // a hand on it on its lane: going on wants what the road allows, braking brakes; a person's vehicle with no goal and no set speed stands
      const go = a.levers.go; let w = Math.max(0.5, want(a, a.s + a.v * 0.4, go <= 0)); if (a.making) w = Math.min(w, P[a.path[0]!]!.kind === "lane" ? 0 : MAKE_WAY);
      if (driven(a) && !a.goal && a.set === undefined && go <= 0) w = 0;
      const cruise = a.v < w ? L.ease * (go > 0 ? go : 1) * (1 - (a.v / w) ** 4) : -Math.min(2.6 * L.grip, (a.v - w) * 2);
      let acc = go < 0 ? Math.min(cruise, go * 6 * L.grip) : cruise; if (a.gap < 1e8) acc = Math.min(acc, a.v < w ? cruise + to(a.gap, a.lv) : Math.min(cruise, to(a.gap, a.lv)));
      const heavy = a.pull !== undefined && a.pull < acc; if (heavy) acc = a.pull!;
      // never past the end of the way it knows
      const line = Math.min(a.base - SHORT - a.half, a.stop, holdAt(a), a.off.at(-1)! + P[a.path.at(-1)!]!.len - a.half - 0.5) - a.s, need = a.v * a.v / (2 * Math.max(0.05, line));
      if (need > 1.1 * L.grip) acc = Math.min(acc, -need * 1.08); if (line < 0.25) acc = Math.min(acc, -a.v / TICK); const slows = heavy && acc === a.pull;
      acc = Math.max(-7 * L.grip, acc); if (acc < -4 && a.v > 1) stats.hard++;
      const v = Math.max(0, a.v + acc * TICK), ds = (a.v + v) / 2 * TICK; a.s += ds; brakes(a, slows ? 0 : (v - a.v) / TICK); a.v = v; stats.km += ds / 1000; drove.set(a, ds);
      a.still = v < 0.05 ? a.still + TICK : 0;
      a.calm = a.blue && a.still > BLUE_STANDS ? BLUE_CALM : Math.max(0, a.calm - v * TICK);
    }
    // places left behind are given back; one that has stood long short of places it holds gives them back and asks again
    for (const a of cars) {
      if (a.free) continue;
      if (a.round && a.v < 0.3 && !a.turning && P[a.path[0]!]!.kind === "lane" && room(a)) { a.round = false; a.hold = undefined; const no = turnRound(a); if (no) { a.blocked = no; say(a, "blocked", no); } }
      // sideways only as it drives, never on the spot: anybody from the road's edge back into its lane (it pulls out), and one that nobody
      // sent every way, but while it turns round
      const to = Math.min(a.side, roomOf(a)), rolls = to < a.lat && a.lat > 0 || own(a) && a.turning === 0; a.lat += Math.sign(to - a.lat) * Math.min(Math.abs(to - a.lat), rolls ? Math.min(SIDEWAYS * TICK, PULLS_OUT * (drove.get(a) ?? 0)) : SIDEWAYS * TICK);
      if (a.turning > 0) { spot(a); continue; }
      if (a.enter !== undefined && a.s + a.half >= a.enter) { a.wait = 0; a.enter = undefined; }
      for (let i = a.held.length - 1; i >= 0; i--) if (a.s > a.held[i]!.end) { const p = a.held[i]!.p; drop(holders[p.z.id]![p.k], a); a.held.splice(i, 1); }
      if (a.still > GIVE_BACK || idle(a)) giveBack(a);
      // forget what is behind
      while (a.path.length > 1 && a.off[1]! <= a.s) { a.path.shift(); a.off.shift(); }
      let gone = 0; while (gone < a.zi && a.entries[gone]!.at + a.entries[gone]!.long + a.half < a.s) gone++;
      if (gone > 32) { a.entries.splice(0, gone); a.zi -= gone; }
      extend(a, Math.max(AHEAD, a.v * a.v / (2 * L.ease) + 30)); if (!a.next) setNext(a); spot(a);
      const tp = P[a.path[0]!]!; if (a.choice && (a.choice.out !== undefined && a.s >= a.choice.out || tp.kind === "turn" && tp.bend === Math.PI)) a.choice = undefined;
      // arrived; and one that cannot go on tries again: a unit for a way round (turning round if need be), a background car turns round
      if (a.goal && !a.route.length && !a.blocked && a.path.at(-1) === a.goal.piece && a.arrived === undefined && a.v < 0.3 && a.stop - a.s < 3) { if (a.beyond) { a.blocked = WAITING; say(a, "blocked", WAITING); } else { a.arrived = t; a.came = a.aim !== undefined; a.blue = false; if (a.aim) say(a, "arrived"); a.aim = undefined; } }
      if (a.blocked && a.still > GIVE_BACK && a.retry <= t) {
        a.retry = t + 10;
        if (a.blocked === WAITING) { /* it waits for the road ahead to come */ } else if (sent(a)) again(a, "a way round"); else if (driven(a)) { a.blocked = undefined; a.stop = Infinity; extend(a, AHEAD); if (!a.next) setNext(a); } else if (!a.unit) turnRound(a);
      }
    }
    // two vehicles closer than 2 m on the same level touch (counted once until they part)
    for (const [k, [a, b]] of touching) if (Math.hypot(a.x - b.x, a.y - b.y) > 3) touching.delete(k);
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i]!, b = cars[j]!, dx = a.x - b.x, dy = a.y - b.y; if (dx > 2 || dx < -2 || dy > 2 || dy < -2 || Math.hypot(dx, dy) >= 2) continue;
      const k = Math.min(a.n, b.n) * 65536 + Math.max(a.n, b.n), la = a.free ? a.level : P[a.path[0]!]!.level, lb = b.free ? b.level : P[b.path[0]!]!.level;
      if (la === lb && !touching.has(k)) { touching.set(k, [a, b]); stats.touches++; }
    }
    steps++;
  };

  /** Its places beyond the piece at index j read again from its way, which stays as it is; what it held beyond is given back. */
  const relist = (c: Car, j: number) => {
    const end = c.off[j]! + P[c.path[j]!]!.len;
    for (let i = c.held.length - 1; i >= 0; i--) if (c.held[i]!.p.at >= end) { const p = c.held[i]!.p; drop(holders[p.z.id]![p.k], c); c.held.splice(i, 1); }
    const first = c.next ? c.entries.indexOf(c.next.parts[0]!) : -1; let k = c.entries.findIndex((e) => e.at >= end); if (k < 0) k = c.entries.length;
    c.entries.length = k; c.zi = first >= 0 && first < k ? first : Math.min(c.zi, k);
    if (c.enter !== undefined && c.enter >= end) c.enter = undefined;
    for (let i = j + 1; i < c.path.length; i++) for (const e of Z.onPiece[c.path[i]!]!) c.entries.push({ z: Z.zones[e.zone]!, k: e.k, at: c.off[i]! + e.a, long: e.long });
    c.next = undefined; c.base = Infinity; setNext(c);
  };
  /** After a parcel came (its meeting places from `z0` on, on the pieces `grew`). A new place on a piece it can no longer stop before is
   *  held at once, as it may: its other side is a new piece, where nobody is yet; held from where it is, it is never given back before it
   *  is passed. The rest of its way reads its places again; and whoever waits for the road ahead goes on. */
  const came = (z0: number, grew: Set<number>) => {
    for (const c of cars) {
      if (c.free) continue;
      const i0 = c.path.findIndex((p) => grew.has(p));
      if (i0 >= 0) {
        const j = keep(c);
        for (let i = i0; i <= j && i < c.path.length; i++) for (const e of Z.onPiece[c.path[i]!]!) {
          const at = c.off[i]! + e.a; if (e.zone < z0 || at + e.long <= c.s - c.half) continue;
          const p: Part = { z: Z.zones[e.zone]!, k: e.k, at, long: e.long }; c.held.push(given(c, p, c.s)); holders[e.zone]![e.k].push(c);
        }
        if (j < c.path.length - 1) relist(c, j);
      }
      if (c.blocked === WAITING) { c.blocked = undefined; c.stop = Infinity; extend(c, AHEAD); if (!c.next) setNext(c); }
    }
  };
  const fillAll = () => {
    if (L.fills === R.fills.length) return;
    while (L.fills < R.fills.length) { const z0 = Z.zones.length, grew = take(); came(z0, grew); }
    // units sent beyond the roads known drive on as far as they now reach; those that found no way try again at once
    for (const c of cars) {
      if (c.beyond) { const b = c.beyond, there = reachOf(b.to, b.way); if (there && there !== b.at) sendTo(c, b.to, b.way, "the road ahead came"); }
      else if (c.unit && sent(c) && c.blocked && c.blocked !== WAITING) c.retry = 0;
    }
  };
  /** A unit on its way, again from the piece at index j: to where it was sent, or as far as the roads known reach towards it. */
  const again = (c: Car, because: string, j = keep(c)) => c.beyond ? sendTo(c, c.beyond.to, c.beyond.way, because, j) : reroute(c, c.aim!, because, j);
  /** How far the nearest end of the roads known is (a node not every road of which has come yet). */
  const openEnd = (p: XY) => { let d = Infinity; for (const n of R.nodes) if (!R.complete.has(n.key)) d = Math.min(d, Math.hypot(n.at[0] - p[0], n.at[1] - p[1])); return d; };
  /** The roads known do not reach a point yet: an end of them still to come is nearer to it than any known road. */
  const unknown = (p: XY) => { const d = openEnd(p); return d < Infinity && !W.near(p, Math.min(2000, d))[0]; };
  /** Where a unit sent to `to` drives on the roads known: the place, or else the last point of its way they reach. */
  const reachOf = (to: XY, way: readonly XY[] | undefined): XY | undefined => {
    if (R.complete.size === R.nodes.length || !unknown(to)) return to;
    for (let i = (way?.length ?? 0) - 1; i >= 0; i--) if (!unknown(way![i]!)) return way![i]!;
    return undefined;
  };
  const sendTo = (c: Car, to: XY, way: readonly XY[] | undefined, because: string, j = keep(c)): string | undefined => {
    const there = reachOf(to, way); if (!there) return "the roads there have not come yet";
    const why = reroute(c, there, because, j); if (why) return why;
    c.aim = to; c.beyond = there === to ? undefined : { to, way, at: there }; return undefined;
  };
  fillAll(); // parcels that came after the drive was kept, in as they came then

  // last of all: a drive that could not begin leaves the net as free as it was
  if (net) GIVEN.set(L, setup.own ? "own" : "many");
  return {
    roads: R, lanes: L, zones: Z, router: W, cars, stats, facts, get t() { return now(); }, closed, step, car: get,
    others(list) { bodies = P.length ? list.filter((b) => b.foot !== "beside").map(told) : []; onFoot = list.filter((b) => b.foot === "road" || b.foot === "beside"); },
    roadAt(p) { const s = W.near(p, 15)[0]; return s && W.road(s.piece); },
    unit(id, at, vehicle, h) {
      const was = byId.get(id); if (was && !was.unit) return `${id} is not a unit`;
      const half = (vehicle?.len ?? 2 * HALF) / 2, s = W.near(at, 60, h, closed).find((x) => !R.edges[P[x.piece]!.edge]!.minor) ?? W.near(at, 500, h, closed)[0];
      if (!s) return "no open road within 500 m"; if (was) remove(was);
      const g = settle(s.piece, s.m, half), c = newCar(births++, id, true, half, vehicle?.top ?? Infinity, g.piece, g.m); entriesFrom(c, g.piece, g.m); c.stop = g.m;
      // set down where one that stands with nowhere to go stands, at the road's edge: nobody touching it, it stays there
      if (vehicle?.width !== undefined) c.width = vehicle.width; c.lat = Math.min(ASIDE, roomOf(c)); spot(c);
      cars.push(c); byId.set(id, c); return c;
    },
    send(id, to, how) {
      const c = need(id); if (typeof c === "string") return c; if (c.free) return "held by hand: no way until it is back on a road";
      const blue = c.blue; c.blue = !!how?.blue; const why = sendTo(c, to, how?.way, "sent"); if (why) c.blue = blue; return why;
    },
    hold(id, ahead = 0) {
      const c = need(id); if (typeof c === "string") return c; if (c.free) { c.free.stops = true; return undefined; }
      const s = c.s + Math.max(ahead, c.v * c.v / (2 * FIRM * L.grip)); extend(c, s - c.s + 1);
      let i = 0; while (i < c.path.length - 1 && c.off[i + 1]! <= s) i++; c.hold = { piece: c.path[i]!, m: s - c.off[i]! }; return undefined;
    },
    go(id) { const c = need(id); if (typeof c === "string") return c; c.hold = undefined; if (c.free) c.free.stops = false; return undefined; },
    turnRound(id) {
      const c = need(id); if (typeof c === "string") return c; if (c.free) return OFF; if (c.turning || c.round) return "turning already";
      const p = P[c.path[0]!]!; if (p.kind === "lane" && R.edges[p.edge]!.rev === undefined) return "a one-way road";
      // where it stands: its braking distance on, never in a junction
      let s = c.s + c.v * c.v / (2 * FIRM * L.grip); extend(c, s - c.s + 30); let i = 0; while (i < c.path.length - 1 && c.off[i + 1]! <= s) i++;
      while (P[c.path[i]!]!.kind === "turn" && i < c.path.length - 1) { i++; s = c.off[i]! + c.half + 1; }
      c.hold = { piece: c.path[i]!, m: s - c.off[i]! }; c.round = true; return undefined;
    },
    blue(id, on) { const c = need(id); if (typeof c === "string") return c; c.blue = on; return undefined; },
    pull(id, most) { const c = need(id); if (typeof c === "string") return c; if (most !== undefined && !Number.isFinite(most)) return "how hard? `most` is m/s²"; c.pull = most; return undefined; },
    speed(id, kmh) {
      const c = need(id); if (typeof c === "string") return c; if (kmh !== undefined && kmh !== "road" && !(kmh >= 0)) return "how fast? km/h, or road";
      c.set = kmh === undefined ? undefined : kmh === "road" ? Infinity : kmh / 3.6; if (c.set && !sent(c)) c.driven = true;
      if (c.set !== undefined) { c.hold = undefined; if (c.free) c.free.stops = false; if (c.driven && !sent(c) && !c.free) unstand(c); }
      return undefined;
    },
    turn(id, side) {
      const c = need(id); if (typeof c === "string") return c; if (side !== undefined && side !== "left" && side !== "right") return "left or right";
      unchoose(c); c.choice = side ? { side: side === "left" ? 1 : -1 } : undefined;
      if (c.choice && !c.free) choiceFound(c);
      return undefined;
    },
    signals(c) {
      // parked: a unit the scene put somewhere and has not sent, or one that has arrived, that nobody drives and that is not turning round;
      // it lights its blue lights if it has them on, and nothing else
      if (c.unit && !driven(c) && !c.free && !c.round && c.turning === 0 && (c.arrived !== undefined || !c.goal)) return c.blue ? BLUE : 0;
      const f = c.free, side = indicates(c);
      return (c.braking > 1e-6 || c.v < 0.05 ? BRAKE : 0) | (f && (f.v < -0.01 || (c.levers.go < 0 && f.v <= 0.2)) ? REVERSE : 0)
        | (side > 0 ? LEFT : side < 0 ? RIGHT : 0) | (c.blue ? BLUE : 0) | HEAD;
    },
    ahead(id, metres = 150) {
      const c = get(id); if (!c) return undefined; const points: XY[] = [], ch = c.choice;
      if (!c.free) { extend(c, metres); const end = Math.min(c.s + metres, c.off.at(-1)! + P[c.path.at(-1)!]!.len); for (let s = c.s; s <= end; s += 2) { const q = pointAt(c, s); points.push([q.x, q.y]); } }
      return { points, allows: c.free ? 0 : want(c, c.s, false), set: c.set, choice: ch && { side: ch.side, metres: ch.at === undefined ? undefined : ch.at - c.s } };
    },
    close(road, why = "road closed") {
      if (closed.has(road)) return; closed.add(road);
      for (const c of cars) {
        if (c.free) continue;
        // the first closed piece on its way that it can still keep out of (beyond the next piece, after a lane)
        const here = W.road(c.path[0]!); let k = -1; for (let i = 1; i < c.path.length; i++) if (W.shut(c.path[i]!, closed, here)) { k = i; break; }
        if (k >= 1 && P[c.path[k - 1]!]!.kind !== "lane") k = -1;
        if (k < 0 && !c.route.some((x) => W.shut(x, closed, here))) continue;
        const j = Math.min(keep(c), k >= 1 ? k - 1 : Infinity);
        if (sent(c)) {
          if (again(c, why, j)) { cut(c, j); c.blocked = `${why} ahead, and no way round${R.complete.size < R.nodes.length ? " on the roads known so far" : ""}`; c.retry = 0; say(c, "blocked", c.blocked); }
        } else if (!c.unit || driven(c)) { cut(c, j); extend(c, AHEAD); setNext(c); }
      }
    },
    open(road) {
      if (!closed.delete(road)) return;
      for (const c of cars) {
        if (c.free) continue;
        if (sent(c)) reroute(c, c.aim!, "a road opened");
        else if (c.blocked && (!c.unit || driven(c))) { c.blocked = undefined; c.stop = Infinity; extend(c, AHEAD); if (!c.next) setNext(c); }
      }
    },
    levers(id, to) {
      const c = need(id); if (typeof c === "string") return c;
      // let go of a unit that only a hand drove: it is given back, and stands at the first place it can brake for
      if (!to) { const hand = driven(c) && !c.driven; c.levers = { steer: 0, go: 0 }; if (hand) { cut(c, 0); standAhead(c); } return undefined; }
      const steer = Math.max(-1, Math.min(1, to.steer)), go = Math.max(-1, Math.min(1, to.go));
      if (!c.free && steer === 0 && !(go < 0 && c.v < 0.3)) { c.levers = { steer: 0, go }; if (go > 0) { c.hold = undefined; if (stands(c)) unstand(c); } return undefined; }
      if (!c.free) {
        c.level = P[c.path[0]!]!.level; dropAll(c); c.free = { v: c.v, steer: 0 }; c.entries = []; c.zi = 0; c.next = undefined; c.base = Infinity; c.route = []; c.hold = undefined;
        c.turning = 0; c.round = false; c.blocked = undefined; c.stop = Infinity; c.enter = undefined; c.lat = 0; c.arrived = undefined; if (c.choice) c.choice = { side: c.choice.side };
      }
      c.levers = { steer, go }; if (go !== 0) c.free.stops = false; return undefined;
    },
    remove(id) { const c = need(id); if (typeof c === "string") return c; remove(c); return undefined; },
    fill(parcel) { if (net && !setup.own) throw new Error("this drive is on a net that was given: it takes no more roads"); addRoads(R, parcel); fillAll(); },
    wake(list, looks = []) { rings = list.map((g) => ({ ...g })); eyes = looks.map((g) => ({ ...g })); },
    get cleared() { return cleared; }, get lifted() { return lifted; },
    where(id) {
      const c = get(id); if (!c || c.free) return undefined;
      const p = P[c.path[0]!]!, f = Math.max(0, Math.min(1, (c.s - c.off[0]!) / Math.max(1e-6, p.len))); let e: Edge, s: number;
      if (p.kind === "lane") { e = R.edges[p.edge]!; s = p.s0 + f * (p.s1 - p.s0); }
      else if (f < 0.5) { e = R.edges[p.edge]!; const a = P[L.laneOf[p.edge]!]!; s = a.s1 + (e.len - a.s1) * 2 * f; } // the first half of a curve on the road it leaves, the second on the one it takes
      else { e = R.edges[p.to]!; s = P[L.laneOf[p.to]!]!.s0 * (2 * f - 1); }
      return { road: e.road, along: e.back ? e.len - s : s };
    },
    kept() {
      return JSON.stringify({ roads: mark(), fills: L.fills, steps, births, closed: [...closed], ...(rings ? { wake: { rings, eyes, perM, most, cleared, lifted } } : {}), cars: cars.map((c) => Object.fromEntries(Object.entries({ ...c, entries: c.entries.map((e) => [e.z.id, e.k, e.at]), next: c.next?.parts.length, held: c.held.map((h) => [h.p.z.id, h.p.k, h.p.at, h.start]) }).filter(([k]) => !(k in PASSING)))) },
        (_, v) => v === Infinity ? "Infinity" : v);
    },
    left(id) { const c = get(id); return c ? left(c) : undefined; },
  };
}
/** A vehicle as it is kept: meeting places as their number, side and metres (a place held: and where its chain begins), the next chain as how many. */
type KeptCar = Omit<Car, keyof typeof PASSING | "entries" | "next" | "held"> & { entries: number[][]; next?: number; held: number[][] };
const given = (c: Car, p: Part, start: number): Held => ({ p, end: p.at + p.long + c.half + PAST, start });
/** m from a point to the nearest of a line. */
const fromLine = (x: number, y: number, line: readonly XY[]) => {
  let best = Math.hypot(line[0]![0] - x, line[0]![1] - y);
  for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1]!, ux = line[i]![0] - ax, uy = line[i]![1] - ay, f = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1))); best = Math.min(best, Math.hypot(ax + f * ux - x, ay + f * uy - y)); }
  return best;
};
const chainOf = (parts: Part[]): Chain => { const start = parts[0]!.at; return { start, long: parts.slice(1).reduce((l, e) => Math.max(l, e.at + e.long - start), parts[0]!.long), parts }; };
const drop = (l: Car[], c: Car) => { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); };
