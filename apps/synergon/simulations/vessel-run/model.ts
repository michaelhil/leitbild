// One vessel on the practice water: sailed by its two handles, or by orders of course and speed that a steersman carries out. How it moves is the law of the
// house's sea package, from the vessel's own facts; this run only gives the law its handles, and tells what happens on the water. It reads no clock, no file and
// no default, and knows no vessel: a row (simulations/index.ts) says which of the open facts a vessel states, and the law's rule for each of the others is told
// in the run's first notes. One that carries boxes has a load that can be changed while it lies still: it floats, leans, rolls and gathers way as that load makes it. Inside: SI units, metres east and north, headings in degrees true, as the law has them.
import { ballast, compass, FACTS, figures, floats, gap, holds, KNOT, laden, leans, lift, MISSES, OPEN, order, outline, placed, range, bearing, rolled, sails, SAILS, spots, steersman, STEP, step, stopping, stow, turnTo, under, underSail, weighed, yawOf, type Bays, type Figures, type Float, type Motion, type Stated, type Stowed, type Table, type Weight } from "@leitbild/sea";
import { refused, type Aboard, type Control, type Need, type Note, type Place, type Run, type Setting, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { WATER, water } from "../practice-water.ts";

/** What a row says of a vessel beside its facts. */
export interface Vessel {
  /** The open facts this vessel states (the law's `OPEN`). The others are filled by the law's rules, and the run says so. */ states: readonly (keyof typeof OPEN)[];
  /** It sails: it states the five facts of sailing, its speed table. */ sails?: true;
  /** The parts that turn with its screw; it then states `propeller-speed`, the screw's revolutions at full thrust. */ screws?: readonly string[];
  /** It carries boxes: it states its bays, its tanks, its empty weight and the table of its hull (LOAD), and its asset names the box it `carries`. */ carries?: true;
}

/** What a vessel that carries boxes states of itself: numbers, and lists with an entry for each bay, tank or draught; and what its box states. */
const LOAD = {
  one: { "length-between-perpendiculars": "m", draught: "m", mass: "kg", "empty-ship-ahead": "m", "empty-ship-up": "m", stores: "kg", "stores-ahead": "m", "stores-up": "m", "stack-limit": "kg", "row-gap": "m", "stiffness-least": "m", "draught-ballast": "m", "carries/length": "m", "carries/width": "m", "carries/height": "m", "carries/tare-mass": "kg", "carries/load-limit": "kg" },
  lists: { "deck-bays-ahead": "m", "deck-bays-up": "m", "deck-bays-rows": "count", "deck-bays-tiers": "count", "deck-bays-half": "count", "deck-bays-fewer": "count", "hold-bays-ahead": "m", "hold-bays-up": "m", "hold-bays-rows": "count", "hold-bays-tiers": "count", "ballast-tanks": "kg", "ballast-tanks-ahead": "m", "ballast-tanks-up": "m",
    "table-draught": "m", "table-displacement": "kg", "table-metacentre": "m", "table-metacentre-along": "m", "table-buoyancy": "m", "table-flotation": "m", "speeds-ballast": "m/s" },
} as const;
/** What can be on board. `aside`: how far to port the planner lets the middle of the boxes' weight lie, m. The boxes of a full deck are the same however they are stowed. */
export const LOADS = { full: { label: "Full deck", short: "Full", aside: 0 }, half: { label: "Half a deck", short: "Half", aside: 0 }, aside: { label: "Full, heavy to port", short: "To port", aside: .3 }, empty: { label: "No boxes, in ballast", short: "Ballast", aside: 0 } } as const;
export type LoadName = keyof typeof LOADS;
/** Which boxes come: the same every time. How much deeper the officers want the stern than the bow, m, and how far off that is well. How far forward the planner tries to bring the boxes' weight, m ahead of amidships: the empty ship is heavy aft. */
const SEED = 7, STERN = { stern: .6, within: .5 }, FORWARD = 8;

const BOUNDS: Record<string, readonly [number, number]> = { m: [.3, 1e5], kg: [50, 1e9], "m/s": [.2, 45], W: [500, 3e8], s: [.1, 900], deg: [10, 89] };
const need = (fact: string, unit: string, own?: true, bounds = BOUNDS[unit]!): Need => ({ fact, unit, least: bounds[0], most: bounds[1], ...(own ? { own } : {}) });
const needs = (r: Vessel): Record<string, Need> => ({
  ...Object.fromEntries([...Object.entries(FACTS), ...r.states.map((fact) => [fact, OPEN[fact]] as const)].map(([fact, unit]) => [fact, need(fact, unit)])),
  ...(r.sails ? Object.fromEntries(Object.entries(SAILS).map(([fact, unit]) => [fact, { ...need(fact, unit), as: "list" as const }])) : {}),
  ...(r.screws ? { "propeller-speed": need("propeller-speed", "rpm", undefined, [1, 2e4]) } : {}),
  ...(r.carries ? { ...Object.fromEntries(Object.entries(LOAD.one).map(([fact, unit]) => [fact, need(fact, unit, undefined, [unit === "m" ? -1e3 : 0, 1e9])])), ...Object.fromEntries(Object.entries(LOAD.lists).map(([fact, unit]) => [fact, { ...need(fact, unit, undefined, [unit === "m" ? -1e3 : 0, 1e9]), as: "list" as const }])) } : {}),
  delay: need("order-delay", "s", true, [0, 30]), course: need("course-step", "deg", true, [1, 45]), knot: need("speed-step", "1", true, [.1, 10]), pace: need("order-pace", "s", true), handle: need("handle-time", "s", true),
});

/** The levers, in the order in which the record keeps them: the two handles, and the two that give orders. The house counts a wheel to the left as up; the law counts
 *  helm to starboard. */
export const controls: readonly Control[] = [
  { signal: "steer", label: "Helm", ends: ["Right", "Left"], from: -1, by: [["KeyD", "axis0"], ["KeyA", "-axis0"]] },
  { signal: "ahead", label: "Thrust handle (it stays)", ends: ["Astern", "Ahead"], from: -1, by: [["KeyS", "button6"], ["KeyW", "button7"]] },
  // the simple way: orders; a steersman moves helm and handle
  { signal: "go", label: "Ordered speed", ends: ["Slower", "Faster"], from: -1, by: [["ArrowDown"], ["ArrowUp"]], stick: "Orders", glyphs: ["sail-back", "sail-ahead"] },
  { signal: "turn", label: "Ordered course", ends: ["Right", "Left"], from: -1, by: [["ArrowRight"], ["ArrowLeft"]], stick: "Orders", glyphs: ["steer-right", "steer-left"] },
];
/** A lever is touched when it is this far from its rest, and held at its end from here on. A key takes a third of a second to bring a
 *  lever to its end (HAND): so a tap on an arrow is one step of an order, and only an arrow that is held walks on. */
const LEVER = { touched: .1, held: .95 } as const;
type Levers = { steer: number; ahead: number; go: number; turn: number };
const held = (a: readonly number[]): Levers => ({ steer: a[0]!, ahead: a[1]!, go: a[2]!, turn: a[3]! });

export const STARTS: Readonly<Record<string, { label: string; text: string }>> = {
  open: { label: "Open water", text: "Round the four marks, each to starboard, then lie alongside the quay: stopped, along it, no more than its own width off." },
  quay: { label: "Off the quay", text: "The quay is ahead to port. Lie alongside it: stopped, along it, no more than its own width off." },
};
/** All that decides how it goes on. `was`: the motion one step ago, for a picture between two steps. `heads`: its heading counted on past north, degrees, one step ago and
 *  now: the picture turns on without a leap. `handle`: where the thrust handle stands. `aim`: the latest orders
 *  given, in effect or not. `walk`: seconds since an order lever, held, last went on a step. */
export interface State {
  m: Motion; was: Motion; heads: [number, number]; due: number; set: Settings; levers: number[]; handle: number; aim: { course?: number; speed?: number }; walk: { go?: number; turn?: number };
  notes: Note[]; told: Record<string, number>; next: number; touches: number; touching: boolean;
  /** How far over it lies, rad, and how fast that changes, one step ago and now: of one that carries a load. */ over?: [readonly [number, number], readonly [number, number]];
}
const clamp = (x: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x)), knots = (v: number) => (v / KNOT).toFixed(1), three = (h: number) => String(Math.round(compass(h)) % 360).padStart(3, "0");

/** How long a leg of the practice water is for a vessel: the largest of so many of its lengths, so many times the room its steersman takes to bring it round at
 *  its service speed, and so many times the distance in which it stops from that speed. */
export const LEG = { lengths: 10, rounds: 4, stops: 1.5 } as const;
/** The room the steersman takes to bring it round, m: how far it has gone aside when it heads a quarter turn off, ordered about at this speed. */
const rounds = (f: Figures, speed: number) => { let m = order(under(f, { east: 0, north: 0 }, 0, speed), { course: 179, speed }, 0); while (m.heading < 90 && m.t < 3600) m = step(f, m, steersman(f, m)); return m.east; };

/** A load as the ship has it: the boxes, how the ship floats with them, and the law's figures for that weight. */
export interface Laden { readonly boxes: readonly Stowed[]; readonly float: Float; readonly f: Figures; readonly cargo: number; readonly water: number; readonly aboard: Aboard }
/** Works out each load once, when it is first asked for. */
function loads(v: Record<string, number | readonly number[]>, f: Figures, stated: number): (name: LoadName) => Laden {
  const n = (k: keyof typeof LOAD.one) => v[k] as number, l = (k: keyof typeof LOAD.lists) => v[k] as readonly number[], hull = { between: n("length-between-perpendiculars"), width: f.width };
  const table: Table = { draught: l("table-draught"), displacement: l("table-displacement"), metacentre: l("table-metacentre"), "metacentre-along": l("table-metacentre-along"), buoyancy: l("table-buoyancy"), flotation: l("table-flotation") };
  const size = { length: n("carries/length"), width: n("carries/width"), height: n("carries/height"), gap: n("row-gap") }, bays = (tiers: readonly number[]): Bays => ({ ahead: l("deck-bays-ahead"), up: l("deck-bays-up"), rows: l("deck-bays-rows"), tiers, fewer: l("deck-bays-fewer") });
  const holds = spots({ ahead: l("hold-bays-ahead"), up: l("hold-bays-up"), rows: l("hold-bays-rows"), tiers: l("hold-bays-tiers") }, size, false), tanks: Weight[] = l("ballast-tanks").map((mass, i) => ({ mass, ahead: l("ballast-tanks-ahead")[i]!, port: 0, up: l("ballast-tanks-up")[i]! }));
  const own: Weight[] = [{ mass: n("mass"), ahead: n("empty-ship-ahead"), port: 0, up: n("empty-ship-up") }, { mass: n("stores"), ahead: n("stores-ahead"), port: 0, up: n("stores-up") }], light = l("speeds-ballast").at(-1)!, had = new Map<LoadName, Laden>();
  const make = (name: LoadName): Laden => {
    const places = name === "empty" ? [] : [...holds, ...spots(bays(l(name === "half" ? "deck-bays-half" : "deck-bays-tiers")), size, true)], boxes = stow(places, weighed(places.length, SEED, { tare: n("carries/tare-mass"), limit: n("carries/load-limit") }), n("stack-limit"), { ahead: FORWARD, port: LOADS[name].aside });
    const weights = [...own, ...boxes.map((b) => ({ mass: b.tare + b.cargo, ahead: b.ahead, port: b.port, up: b.up + size.height / 2 }))], water = ballast(table, hull, weights, tanks, { draught: n("draught-ballast"), stiff: n("stiffness-least"), ...STERN, most: stated }), float = floats(table, hull, [...weights, ...water]);
    // the pilot's card gives two top speeds, one at the design draught and one in ballast; between them it goes by the draught
    const k = clamp((n("draught") - float.draught) / (n("draught") - n("draught-ballast")), 0, 1);
    return { boxes, float, f: laden(f, { displacement: stated, draught: n("draught") }, float, f.top + (light - f.top) * k), cargo: boxes.reduce((a, b) => a + b.tare + b.cargo, 0), water: water.reduce((a, w) => a + w.mass, 0), aboard: boxes.filter((b) => b.deck).map((b) => ({ at: [b.ahead, b.port, b.up - n("draught")], bay: b.bay, row: b.row, tier: b.tier, colour: b.colour })) };
  };
  return (name) => { let x = had.get(name); if (!x) had.set(name, x = make(name)); return x; };
}

/** A vessel's values as the law and the run want them, or the reasons why it cannot sail. */
export function given(r: Vessel, values: Values) {
  const wrong = refused(needs(r), values); if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  const v = { ...values, knot: (values.knot as number) * KNOT } as unknown as Stated & Record<"delay" | "course" | "knot" | "pace" | "handle", number> & { "propeller-speed"?: number; draught?: number }, f = figures(v), rig = r.sails ? sails(v as never) : undefined;
  const service = v["service-speed"] ?? f.top, round = rounds(f, service), leg = Math.max(LEG.lengths * f.length, LEG.rounds * round, LEG.stops * stopping(f, service).reach);
  return { v, f, rig, service, round, leg, sea: water(leg, f.length), shape: outline(f.length, f.width), astern: f.top * Math.sqrt(f.loses / f.gains), ...(r.carries ? { load: loads(values as never, f, v.displacement) } : {}) };
}
const tonnes = (kg: number) => Math.round(kg / 1000).toLocaleString("en-GB"), side = (rad: number) => Math.abs(rad) < .001 ? "upright" : `${Math.abs(rad * 180 / Math.PI).toFixed(1)}° over to ${rad < 0 ? "port" : "starboard"}`;
/** What is on board, and how it floats with that, as a sentence for whoever sails it. */
const stowed = ({ boxes, cargo, water, float: s }: Laden) => `${boxes.length ? `${boxes.length} boxes, ${tonnes(cargo)} t, the lightest ${(Math.min(...boxes.map((b) => b.tare + b.cargo)) / 1000).toFixed(1)} and the heaviest ${(Math.max(...boxes.map((b) => b.tare + b.cargo)) / 1000).toFixed(1)} t; ${boxes.filter((b) => !b.deck).length} of them in the holds, where they are not seen` : "No boxes"}; ${tonnes(water)} t of ballast. The ship weighs ${tonnes(s.displacement)} t, lies ${s.fore.toFixed(1)} m deep at the bow and ${s.aft.toFixed(1)} m at the stern, ${side(s.heel)}, and rolls over and back in ${Math.round(s.roll)} s.`;
export type Given = ReturnType<typeof given>;

export const first = (g: Given, start: string): State => {
  if (!STARTS[start]) throw new Error(`The vessel run has no start "${start}"`); const s = start as "open" | "quay", from = g.sea.begin[s], m = under(g.f, from, from.heads);
  return { m, was: m, heads: [from.heads, from.heads], due: 0, set: { steers: "hand", ...(g.rig ? { sails: "down" } : {}), ...(g.load ? { load: "full" } : {}) }, levers: controls.map(() => 0), handle: 0, aim: {}, walk: {}, notes: [...g.f.assumed.map((text) => ({ t: 0, over: 0, text })), ...(g.load ? [{ t: 0, over: 0, text: stowed(g.load("full")) }] : []), { t: 0, over: 0, text: STARTS[s]!.text }], told: {}, next: s === "open" ? 0 : g.sea.marks.length, touches: 0, touching: false, ...(g.load ? { over: [[g.load("full").float.heel, 0], [g.load("full").float.heel, 0]] } : {}) };
};

export function machine(g: Given, s: State): Run {
  const { v, rig, sea, shape } = g, aboard = () => g.load?.(s.set.load as LoadName); let on_ = aboard(), f = on_?.f ?? g.f; const wind = WATER.wind, now = () => Math.round(s.m.t * 100) / 100, quay = sea.quay;
  const happened = (text: string, grave?: 1 | 2) => { s.notes.push({ t: now(), text, ...(grave ? { grave } : {}), over: now() }); };
  /** Said of something that lasts: told when it comes, over when it is gone. */
  const tell = (id: string, so: boolean, text: () => string, grave?: 1 | 2) => { const q = s.notes[s.told[id] ?? -1]; if (!so) { if (q && q.over === undefined) q.over = now(); } else if (!q || q.over !== undefined) { s.told[id] = s.notes.length; s.notes.push({ t: now(), text: text(), ...(grave ? { grave } : {}) }); } };
  /** What the sails pull now, as the thrust that would hold the speed they give; the rest of the thrust is the engine's. */
  const pull = () => rig && s.set.sails === "set" ? holds(f, underSail(rig, wind, s.m.heading)) : 0, engine = () => clamp(s.m.thrust - pull());
  /** One step on: the picture turns with it. */
  const moved = (next: Motion) => { if (on_ && s.over) s.over = [s.over[1], rolled(s.over[1], on_.float.heel + leans(on_.float, next.speed, next.turn), on_.float.roll, STEP)]; s.heads = [s.heads[1], s.heads[1] + turnTo(s.m.heading, next.heading)]; s.was = s.m; s.m = next; };
  const steers = (to: string) => { if (s.set.steers !== to) s.set = { ...s.set, steers: to }; }, ordered = () => s.aim.course !== undefined || s.aim.speed !== undefined;
  /** An order: the steersman has that handle from when it takes effect. */
  const give = (what: { course?: number; speed?: number }) => { Object.assign(s.aim, what); s.m = order(s.m, what, v.delay); };
  /** A hand on a handle takes it from the steersman. */
  const take = (what: "course" | "speed") => { if (s.aim[what] === undefined) return; delete s.aim[what]; s.m = lift(s.m, what); steers(ordered() ? "orders" : "hand"); };
  /** Where an order of that kind stands when none was given: what the vessel does now, in whole steps. */
  const round = { speed: () => Math.round(s.m.speed / v.knot) * v.knot, course: () => Math.round(s.m.heading / v.course) * v.course };
  const most = () => Math.floor(f.top / v.knot + 1e-9) * v.knot, least = () => -Math.floor(f.top * Math.sqrt(f.loses / f.gains) / v.knot + 1e-9) * v.knot;
  /** One step of an order lever: a knot more or less, a step of course to port or starboard. */
  const on = (lever: "go" | "turn", way: number) => { if (lever === "go") give({ speed: clamp((s.aim.speed ?? round.speed()) + way * v.knot, least(), most()) }); else give({ course: compass((s.aim.course ?? round.course()) - way * v.course) }); steers("orders"); };

  function tick() {
    const h = held(s.levers); if (Math.abs(h.steer) > LEVER.touched) take("course"); if (Math.abs(h.ahead) > LEVER.touched) take("speed");
    // an order lever gives one step when it leaves its rest, and step after step while it is held at its end
    for (const lever of ["go", "turn"] as const) { const x = h[lever], t = s.walk[lever]; if (Math.abs(x) <= LEVER.touched) delete s.walk[lever]; else if (t === undefined || t + STEP >= v.pace - 1e-9 && Math.abs(x) >= LEVER.held) { s.walk[lever] = 0; on(lever, Math.sign(x)); } else s.walk[lever] = Math.min(t + STEP, v.pace); }
    if (s.aim.speed === undefined) s.handle = clamp(s.handle + h.ahead * STEP / v.handle);
    const hands = steersman(f, s.m, { thrust: s.handle, helm: -h.steer }); if (s.m.ordered.speed !== undefined) s.handle = hands.thrust;      // the handle stands where the steersman has it
    const next = step(f, s.m, { thrust: clamp(hands.thrust + pull()), helm: hands.helm });
    // steel does not go into stone: it stops where it is, and can only come away. It has touched anew when it had come clear by a share of its width first
    const off = gap(placed(shape, next, next.heading), quay.outline);
    if (off <= 0) { if (!s.touching) { s.touching = true; s.touches++; happened(`It has touched the quay at ${knots(Math.abs(s.m.speed))} knots. Go the other way.`, 2); } moved({ ...next, east: s.m.east, north: s.m.north, heading: s.m.heading, speed: 0, turn: 0 }); return; }
    if (off > WATER.alongside.clear * f.width) s.touching = false; moved(next);
    const mark = sea.marks[s.next]; if (mark && range(next, mark) < sea.near) { s.next++; happened(s.next < sea.marks.length ? `Mark ${s.next} of ${sea.marks.length} rounded.` : "The last mark is rounded. Now lie alongside the quay."); }
    const { still, turned, off: far } = WATER.alongside, line = Math.min(Math.abs(turnTo(next.heading, quay.heads)), Math.abs(turnTo(next.heading, quay.heads + 180))), abreast = Math.abs(range(next, quay.face) * Math.cos((bearing(quay.face, next) - quay.heads) * Math.PI / 180)) <= (quay.long - f.length) / 2;
    tell("alongside", Math.abs(next.speed) <= still && line <= turned && off <= far * f.width && abreast, () => `Alongside: stopped ${off.toFixed(1)} m off the quay, ${line.toFixed(0)}° off its line.`);
  }
  return {
    get time() { return now(); }, get settings() { return s.set; }, notes: () => s.notes, cannot: (setting, option) => setting === "sails" && option === "set" && !rig ? "No sails" : setting === "load" && option !== s.set.load && Math.abs(s.m.speed) > WATER.alongside.still ? "Stop first" : undefined,
    set(change) {
      for (const [id, to] of Object.entries(change)) {
        if (s.set[id] === to || id !== "steers" && id !== "sails" && id !== "load" || id === "sails" && !rig || id === "load" && !(g.load && to in LOADS)) continue;
        if (id === "load") { if (this.cannot(id, to)) { happened("Boxes are loaded only while the ship lies still. Stop first.", 1); continue; } s.set = { ...s.set, load: to }; on_ = aboard()!; f = on_.f; happened(stowed(on_)); continue; }
        if (id === "sails") { s.set = { ...s.set, sails: to }; happened(to === "set" ? `Sails set. The wind is from ${three(wind.from)}°, ${knots(wind.speed)} knots.` : "Sails down."); continue; }
        if (to === "stop") give({ speed: 0 }); else if (to === "steady") give({ course: compass(Math.round(s.m.heading)) }); else if (to === "orders") give({ course: round.course(), speed: round.speed() }); else if (to === "hand") { s.aim = {}; s.m = lift(lift(s.m, "course"), "speed"); } else continue;
        steers(to); if (to === "stop") happened("Stop: the steersman takes the way off."); if (to === "steady") happened(`Steady on ${three(s.aim.course!)}°.`);
      }
    },
    steer(levers) { s.levers = controls.map((c) => clamp(Number.isFinite(levers[c.signal]) ? levers[c.signal]! : 0)); },
    go(seconds) { s.due += seconds; for (; s.due >= STEP - 1e-9; s.due -= STEP) tick(); if (!Number.isFinite(s.m.east + s.m.north + s.m.speed + s.m.heading + s.m.turn)) throw new Error("the simulation lost its numbers"); },
    read() {
      const h = held(s.levers), m = s.m, mark = sea.marks[s.next], hull = placed(shape, m, m.heading);
      return {
        knots: m.speed / KNOT, heading: m.heading, course: s.aim.course ?? m.heading, ordered: (s.aim.speed ?? m.speed) / KNOT, swing: m.turn * 60, helm: m.helm * 100, thrust: engine() * 100,
        mark: mark ? range(m, mark) : 0, "mark-bearing": mark ? bearing(m, mark) : m.heading, quay: gap(hull, quay.outline), touches: s.touches, screw: engine() * (v["propeller-speed"] ?? 0),
        steer: -m.helm, ahead: s.handle, go: h.go, turn: h.turn,
        ...(on_ ? { cargo: on_.cargo / 1000, weight: on_.float.displacement / 1000, fore: on_.float.fore, aft: on_.float.aft, heel: s.over![1][0] * 180 / Math.PI, stiff: on_.float.stiff, roll: on_.float.roll } : {}),
      };
    },
    // drawn between the last two steps, so that it does not move in jerks of a tenth of a second
    place(): Place { const k = clamp(s.due / STEP, 0, 1), a = s.was, b = s.m; return { x: a.east + (b.east - a.east) * k, y: a.north + (b.north - a.north) * k, yaw: yawOf(s.heads[0] + (s.heads[1] - s.heads[0]) * k), ...(on_ ? { z: v.draught! - on_.float.draught, pitch: on_.float.trim, roll: s.over![0][0] + (s.over![1][0] - s.over![0][0]) * k } : { z: 0, pitch: 0, roll: 0 }) }; },
    ...(on_ ? { aboard: () => on_!.aboard } : {}),
    world: () => sea.world,
  };
}

/** A vessel on the practice water from values and a start, or going on from what was kept. */
export function open(r: Vessel, values: Values, start: string, kept?: State) { const g = given(r, values), state = kept ?? first(g, start); return { run: machine(g, state), state, g }; }

const sees = (id: string, label: string, unit: string, from: number, to: number, digits: number, more: object = {}) => ({ id, label, unit, from, to, digits, ...more }), moves = (id: string, label: string, unit: string, from: number, to: number) => sees(id, label, unit, from, to, 2, { unseen: true });
/** The run of a vessel, by what its row says of it. */
export const vesselRun = (r: Vessel): Simulation => ({
  label: "Sail",
  about: "Take the vessel round four marks and lay it alongside a quay: by its two handles, or by orders of course and speed that a steersman carries out.",
  note: "For understanding how a vessel answers its helm and its engine, and for a first practice. Nobody learns ship handling from it alone.",
  misses: [...MISSES, "The practice water is laid out for each vessel by its own turning circle and stopping distance: the marks are far apart for a ship and close for a boat.", "Where a fact of the vessel is not stated, the run's first notes say what was taken instead.", "Nothing is felt and nothing is heard. Faster than life, an arrow that is held walks its order on faster too; a tap is one step at any speed.", ...(r.carries ? ["What each box weighs is made up, by a rule: about one in seven is empty, half of the others hold 15 to 20 t, the rest between 8 and 27 t. How the boxes stand in the holds, where the empty ship and its tanks have their middle, is assumed too; what the hull displaces is summed from the hull drawn here.", "The water in the tanks stands still, and the officers' ballast lifts no list: a ship that is loaded heavy to one side stays over, where a real one would pump water across.", "It leans in a turn and rolls out of it. There are no waves, so nothing else rolls it, and no box comes loose."] : [])],
  needs: needs(r), controls,
  settings: [
    { id: "steers", label: "Who steers", short: "Steers", options: [{ id: "hand", label: "By hand", short: "Hand" }, { id: "orders", label: "By orders", short: "Orders" }, { id: "steady", label: "Steady as she goes", short: "Steady", by: ["Digit2", "KeyE", "button3"] }, { id: "stop", label: "Stop", short: "Stop", by: ["Digit1", "Space", "button1"] }] },
    ...(r.carries ? [{ id: "load", label: "On board", short: "Load", options: Object.entries(LOADS).map(([id, { label, short }]) => ({ id, label, short, by: ["Digit3", "KeyX", "button2"] })) } satisfies Setting] : []),
    ...(r.sails ? [{ id: "sails", label: "Sails", options: [{ id: "down", label: "Down", by: ["Digit3", "KeyX", "button2"] }, { id: "set", label: "Set", by: ["Digit3", "KeyX", "button2"] }] } satisfies Setting] : []),
  ],
  readings: [
    sees("knots", "Speed through the water", "kn", -20, 40, 1, { short: "Speed", simple: true }), sees("heading", "Heading", "deg", 0, 360, 0, { simple: true }),
    sees("course", "Ordered course", "deg", 0, 360, 0, { short: "Course", simple: true }), sees("ordered", "Ordered speed", "kn", -20, 40, 0, { short: "Ordered", simple: true }),
    sees("swing", "Rate of turn, to starboard", "°/min", -600, 600, 0, { short: "Turn" }), sees("helm", "Helm, to starboard", "%", -100, 100, 0, { short: "Helm" }), sees("thrust", "Thrust of the engine, ahead", "%", -100, 100, 0, { short: "Thrust" }),
    sees("mark", "To the next mark", "m", 0, 5000, 0, { short: "Mark" }), sees("mark-bearing", "Bearing of the next mark", "deg", 0, 360, 0, { short: "Bearing" }), sees("quay", "Off the quay", "m", 0, 5000, 1, { short: "Quay" }),
    ...(r.carries ? [sees("cargo", "Boxes and what is in them", "t", 0, 9000, 0, { short: "Cargo" }), sees("weight", "The ship with all it carries", "t", 0, 15000, 0, { short: "Weighs" }), sees("fore", "Draught at the bow", "m", 0, 9, 2, { short: "Bow" }), sees("aft", "Draught at the stern", "m", 0, 9, 2, { short: "Stern" }), sees("heel", "Leaning, to starboard", "deg", -20, 20, 1, { short: "Lean" }), sees("stiff", "Metacentric height", "m", 0, 8, 2, { short: "Stiffness" }), sees("roll", "One roll over and back", "s", 0, 40, 0, { short: "Roll" })] : []),
    moves("touches", "Touched the quay", "count", 0, 20), moves("screw", "Screw", "rpm", -2e4, 2e4), ...controls.map((c) => moves(c.signal, c.label, "1", c.from, 1)),
  ],
  ...(r.screws ? { turns: [{ by: "screw", parts: r.screws }] } : {}),
  starts: Object.entries(STARTS).map(([id, { label }]) => ({ id, label })),
  speeds: [1],
  begin: (values, start) => open(r, values, start).run,
});
