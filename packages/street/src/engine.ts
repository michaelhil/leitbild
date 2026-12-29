// The street as one engine of a playing scene: the scene begins it, steps it ten times a second, gives it what people, agents and
// scripts say, and gets back where everything is, what was born and ended, what happened, and an answer to every word. It moves the
// things of one role, vehicles on roads, and its own background cars; what else moves in the scene it is told as boxes. It knows no
// scene, no page and no vehicle by name, and takes nothing from them: the contract's types are written out here.
import type { XY } from "./geo.ts";
import type { Net } from "./net.ts";
import type { Parcel, Roads } from "./roads.ts";
import { SIGNALS, TICK, traffic, type Ahead, type Body, type Conditions, type Fact, type Traffic } from "./traffic.ts";

/** Metres east and north of the scene's anchor; heading in radians, 0 east, to the left. */
export interface At { east: number; north: number; yaw: number }
/** A number of a thing's state, as a page shows it. `lamps`: the lamp group it lights while it is not nought; a list: the number is a word
 *  whose bit k (1, 2, 4, ...) lights the k-th group. */
export interface Reading { id: string; label: string; unit: string; from: number; to: number; lamps?: string | readonly string[] }
/** A thing the scene gives it to play, with the facts of its component it needs. */
export interface Played { id: string; at: At; /** m */ length: number; /** m/s */ top?: number; /** m, the body's without mirrors (they pass above a kerb): its sides keep inside the road */ width?: number }
/** Anything else in the scene, as last written. */
export interface Box { at: At; /** m */ long: number; /** m/s */ speed: number; /** m; left out: a car's */ width?: number; /** It drives on the roads (`Body.road`): with blue lights; the points it comes to next, east and north. */ road?: { blue?: boolean; way?: readonly XY[] }; /** Somebody on foot (`Body.foot`). */ foot?: Body["foot"] }
/** What is said at a step: a word with its values, or levers (`null`: nobody holds them any more). `key` comes back with the answer. */
export interface Input { thing?: string; word?: string; with?: Readonly<Record<string, unknown>>; levers?: { steer: number; go: number } | null; key?: string }
/** Taken, or refused and why. */
export interface Answer { key?: string; thing?: string; word?: string; refused?: string }
/** One thing's row: its id, where it is, and its readings in the order they are declared. */
export type Row = [id: string, at: At, readings: number[]];
export interface Out { rows: Row[]; born: string[]; ended: string[]; facts: Fact[]; answers: Answer[] }
export interface Word { label: string; /** Its values and what they are. */ with: Readonly<Record<string, string>> }
export interface Begin { roads: Roads; seed: string; cars: number; /** With `wake`: cars a km of lane on the smallest road, and never more than so many (`TrafficSetup`). */ perKm?: number; most?: number; conditions?: Conditions; /** Made before, for many drives (`TrafficSetup.net`), or for this one alone. */ net?: Net; own?: true; things: readonly Played[]; /** How it stood (`Stepper.kept`): it goes on from there. */ kept?: Uint8Array }
export interface Stepper {
  step(inputs: readonly Input[], others: readonly Box[]): Out;
  /** A thing it plays was put somewhere (there it stands until it is told to go), or taken away; why it cannot be, if so. */ edited(thing: Played | { id: string; removed: true }): string | undefined;
  kept(): Uint8Array;
  /** What a vehicle's driver sees ahead: its way, what the road allows, its set speed, the side chosen. */ ahead(id: string): Ahead | undefined;
  /** A parcel of a map: more roads (`Traffic.fill`). */ fill(parcel: Parcel): void;
  /** Background traffic is kept within these rings alone (`Traffic.wake`); within `sight` m of the middle of one, and in a circle of `eyes`, nobody sees a car come or go; `rides`: the car somebody goes along with, which is never taken for standing. */
  wake(rings: readonly { east: number; north: number; radius: number; sight?: number }[], eyes?: readonly { east: number; north: number; radius: number; rides?: string }[]): void;
  /** How many background cars were taken away because they stood too long out of sight (`Traffic.cleared`). */ cleared(): number;
  /** How many where somebody may have seen it (`Traffic.lifted`). */ lifted(): number;
  /** The road a vehicle is on, as the map names it, and how far along its line, m: what the scene reads the height of the road from. */
  where(id: string): { road: string; along: number } | undefined;
}

const point = (v: unknown): XY | undefined => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n)) ? [v[0] as number, v[1] as number] : undefined;
const atRoad = (T: Traffic, v: unknown, then: (road: number) => void) => { const p = point(v), road = p && T.roadAt(p); if (road === undefined) return p ? "no road within 15 m" : "which road? `at` is a point on it"; then(road); return undefined; };
type Said = Readonly<Record<string, unknown>>;
/** Every word, what it needs, and what it does: undefined, or why not. */
const WORDS: Record<string, Word & { does(T: Traffic, thing: string, say: Said): string | undefined }> = {
  send: { label: "Drive to a place", with: { to: "east and north, m", blue: "with blue lights, true or false", way: "where the roads have not all come yet: the way there, points of east and north, m" }, does: (T, id, w) => {
    const to = point(w.to), way = Array.isArray(w.way) ? w.way.map(point) : undefined; if (!to) return "where to? `to` is a point"; if (way?.some((p) => !p)) return "`way` is a list of points";
    return T.send(id, to, { blue: w.blue === true, ...(way ? { way: way as XY[] } : {}) }); } },
  stop: { label: "Stop and stand", with: { ahead: "so many metres on; left out: as soon as it can" }, does: (T, id, w) => T.hold(id, Number.isFinite(w.ahead) ? w.ahead as number : 0) },
  go: { label: "Go on", with: {}, does: (T, id) => T.go(id) },
  "turn-round": { label: "Turn round on the spot", with: {}, does: (T, id) => T.turnRound(id) },
  blue: { label: "Blue lights", with: { on: "true or false" }, does: (T, id, w) => typeof w.on === "boolean" ? T.blue(id, w.on) : "on or off? `on` is true or false" },
  speed: { label: "Keep a speed", with: { kmh: "km/h, or road: as the road allows; left out: none (a vehicle a person drives without a goal then stands)" }, does: (T, id, w) => T.speed(id, w.kmh === undefined ? undefined : w.kmh as number | "road") },
  pull: { label: "How hard it can pull just now", with: { most: "m/s², its engine against its weight and the slope; left out: as any vehicle" }, does: (T, id, w) => T.pull(id, w.most as number | undefined) },
  turn: { label: "Take the next road on a side", with: { side: "left or right; left out: taken back" }, does: (T, id, w) => T.turn(id, w.side as "left" | "right" | undefined) },
  close: { label: "Close a road", with: { at: "a point on it, east and north, m", why: "said to whoever must go round" }, does: (T, _, w) => atRoad(T, w.at, (r) => T.close(r, typeof w.why === "string" ? w.why : undefined)) },
  open: { label: "Open a road again", with: { at: "a point on it, east and north, m" }, does: (T, _, w) => atRoad(T, w.at, (r) => T.open(r)) },
};

export const street = {
  id: "street", version: "1", step: TICK,
  /** m: how far from an eye its things are drawn. */ reach: 300,
  plays: { "road-vehicle": { as: "vehicle", readings: [
    { id: "speed", label: "Speed", unit: "m/s", from: 0, to: 60 },
    { id: "blue", label: "Blue lights", unit: "", from: 0, to: 1 },
    { id: "level", label: "On a bridge (1) or in a tunnel (-1)", unit: "", from: -1, to: 1 },
    { id: "signals", label: "Lamps lit: brake, reverse, left, right, blue, head (a bit each; left and right blink)", unit: "", from: 0, to: 2 ** SIGNALS.length - 1, lamps: SIGNALS },
  ] satisfies Reading[] } },
  words: WORDS as Readonly<Record<string, Word>>,
  begin({ kept, things, ...setup }: Begin): Stepper {
    const T = traffic({ ...setup, ...(kept ? { kept: new TextDecoder().decode(kept) } : {}) });
    let born = kept ? [] : T.cars.map((c) => c.id), ended: string[] = [];
    const put = (p: Played) => { const c = T.unit(p.id, [p.at.east, p.at.north], { len: p.length, ...(p.top === undefined ? {} : { top: p.top }), ...(p.width === undefined ? {} : { width: p.width }) }, p.at.yaw); return typeof c === "string" ? c : undefined; };
    if (!kept) for (const p of things) { const no = put(p); if (no) throw new Error(`${p.id}: ${no}`); }
    const answer = ({ thing, word, levers, key, ...i }: Input): Answer => {
      const w = word !== undefined && Object.hasOwn(WORDS, word) ? WORDS[word] : undefined;
      const no = word === undefined ? (thing === undefined || levers === undefined ? "nothing was said" : T.levers(thing, levers ?? undefined)) : w ? w.does(T, thing ?? "", i.with ?? {}) : `there is no word "${word}"`;
      return { ...(key === undefined ? {} : { key }), ...(thing === undefined ? {} : { thing }), ...(word === undefined ? {} : { word }), ...(no ? { refused: no } : {}) };
    };
    return {
      step(inputs, others) {
        T.others(others.map((o) => ({ x: o.at.east, y: o.at.north, h: o.at.yaw, half: o.long / 2, v: o.speed, ...(o.width === undefined ? {} : { width: o.width }), ...(o.road ? { road: o.road } : {}), ...(o.foot ? { foot: o.foot } : {}) })));
        const answers = inputs.map(answer), had = new Set(T.cars.flatMap((c) => c.unit ? [] : [c.id])); T.step();
        // the background traffic that came and went
        const has = new Set<string>(); for (const c of T.cars) if (!c.unit) { has.add(c.id); if (!had.has(c.id)) born.push(c.id); }
        for (const id of had) if (!has.has(id)) ended.push(id);
        const rows = T.cars.map((c): Row => [c.id, { east: c.x, north: c.y, yaw: c.h }, [c.v, c.blue ? 1 : 0, c.free ? 0 : T.lanes.pieces[c.path[0]!]!.level, T.signals(c)]]);
        const out: Out = { rows, born, ended, facts: T.facts.splice(0), answers }; born = []; ended = []; return out;
      },
      edited: (p) => "removed" in p ? T.remove(p.id) : put(p),
      kept: () => new TextEncoder().encode(T.kept()),
      ahead: (id) => T.ahead(id),
      fill: (parcel) => T.fill(parcel),
      wake: (rings, eyes = []) => T.wake(rings.map((g) => ({ x: g.east, y: g.north, r: g.radius, ...(g.sight === undefined ? {} : { sight: g.sight }) })), eyes.map((g) => ({ x: g.east, y: g.north, r: g.radius, ...(g.rides === undefined ? {} : { rides: g.rides }) }))),
      cleared: () => T.cleared,
      lifted: () => T.lifted,
      where: (id) => T.where(id),
    };
  },
};
