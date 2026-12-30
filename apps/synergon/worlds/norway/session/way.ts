// Driving a vehicle of a session of the scenario model: one more way of getting about (../visit.ts). The page is a view. It has taken the cab of a
// vehicle, holds a look open and draws what that tells: every component whose definition says a "3d" visual, on this page's own ground. What the hands
// do goes to the session as one request held open, the action the vehicle's visual names. The engine on the server alone decides where the vehicle is;
// the page holds no street engine and no roads for it.
//
// It draws a moment a little before the newest one told, between the two answers that moment lies between. Nearer to the server's present than its
// engine's step it goes on from the last two as they went, for a few steps at most: a guess for the picture, never said back. The keys, the bar and the
// look are the page's own drive's (../drive.ts).
//
// A machine whose engine tells how it is tilted and where its arms and wheels are (./visual.ts) is put and posed as told, so far above the page's
// ground as its engine says. Each action of a component in it that the look says may be requested, and that takes nothing and tells no more than a
// sentence, gets a key under its name, and what such a component says in a sentence is shown when it changes.
//
// The height under the wheels: where the engine says which road of the map a vehicle is on and how far along, and the page draws the edition of the
// map the engine reads, the wheels stand on that road as the page draws it (a bridge's deck, a tunnel's floor). Where the page draws another edition
// it says so, and every vehicle stands on the ground at its place: the page then decides nothing about a road it cannot know to be the same.
import type { Row, Stepper } from "@leitbild/street"; import type { Control } from "../../../shared/simulation.ts"; import { Chase } from "../chase.ts"; import { Goal } from "../goal.ts"; import { Drive, seated } from "../drive.ts"; import { Cars, under } from "../traffic.ts"; import { Carried } from "./carried.ts"; import { cardOf, Shapes } from "./shapes.ts"; import { vehicle, type Vehicle } from "../vehicle.ts"; import type { Hands, Look, Spot, Way } from "../visit.ts"; import type { World } from "../world.ts";
import { createMoment } from "./between.ts"; import { Laid, onStone } from "./ground.ts"; import { spotOf, type Joined } from "./join.ts"; import { Sayings } from "./sayings.ts"; import { saidBy, type Answer, type HeldRequest, type Line, type Visuals, type Watch } from "./line.ts"; import { Hearing } from "./hearing.ts"; import { flatOf, saysAt, type Place } from "./place.ts"; import { actionOf, askedOf, handsOf, isBody, jointed, momentOf, offeredOf, posed, roadsOf, shining, shownOf, signalOf, type Joints, type Levers, type On, type Shown, nearOf, withNear } from "./visual.ts";

/** Words kept at most; steps the picture goes on past the last word at most. */ const MOST = 40, ON = 3;
/** ms between two words of the hands at least, while a lever moves. */ const SOON = 33;
/** The keys of the actions a machine offers, in their order: letters no way of getting about has taken. */ const KEYS = ["KeyG", "KeyH", "KeyJ", "KeyK"] as const;
/** The keys of a machine's own levers (./visual.ts `more`), a pair for each: towards -1, and towards 1. A panel of the machine has the same. */ const PAIRS = [["KeyL", "KeyO"], ["KeyI", "KeyU"]] as const;
/** An action of a component in the vehicle that is offered as a button. */ interface Button { component: string; action: string; label: string; signal: string; key: string; down: boolean }
/** Real seconds the picture can be behind the newest time told: a step of the engine and a little more (always between two words), or less (then it goes on from the last two). */ export const BEHIND = [.12, .06, 0] as const;
/** Not there while a person drives: the vehicle of a session offers no driving by itself from the cab, and does not turn round by itself. */ const BY_ITSELF: ReadonlySet<string> = new Set(["drives", "round", "left", "right", "way"]);
/** What a look told at one moment of the session's time: every component that is drawn, and the page's own vehicle among them. */
interface Word { time: number; all: Shown[]; me?: Shown; pose?: Pose }
/** How the page's own vehicle stands at a word: `low`, m above the sea at the origin of its body, which lies `ahead` metres ahead of its place;
 *  `laid`: the ground under it is known. */
interface Pose extends Place { y: number; low: number; ahead: number; pitch: number; roll: number; ms: number; laid: boolean }
const turned = (a: number, b: number, f: number) => { let d = b - a; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return a + d * f; };
/** The page's plain cars: every car that names no body. The rest are drawn each by itself (./shapes.ts). */
const rowsOf = (w: Word): Row[] => w.all.filter((s) => !isBody(s)).map((s) => [s.name, s.place, [Math.abs(s.speed)]]);
/** For `under` (../traffic.ts), which asks a street engine one thing only, where a vehicle is on the roads: here the session has told that. */
const told = (on: On | undefined) => on && ({ where: () => on } as Pick<Stepper, "where"> as Stepper);

export class InSession implements Way {
  readonly title = "Drive (session)"; readonly road = false; readonly widest = { way: ["← 995 m"] }; at: Spot;
  /** The page's own drive, for its table of keys and readings alone: it never begins. */ private readonly like = new Drive(); get controls(): readonly Control[] { return [...this.like.controls, ...(this.names.more ?? []).slice(0, PAIRS.length).map((l, k): Control => ({ signal: signalOf(l), label: l.name[0]!.toUpperCase() + l.name.slice(1), ends: l.ends, from: -1, by: [[PAIRS[k]![0]], [PAIRS[k]![1]]], simple: true })), ...this.buttons.map((b): Control => ({ signal: b.signal, label: b.label, ends: ["", b.label], from: 0, by: [[], [b.key]], simple: true }))]; } get readings() { return this.like.readings; }
  /** Under which names the action takes the two hands; the actions the components in the vehicle offer, and what they say; which joint of its body goes by which name. */
  private names: Levers = { wheel: "wheel", go: "go" }; private buttons: Button[] = []; private readonly sayings = new Sayings(); private joints?: Joints; /** The stone its own machine holds and lets fall, where its card says a bucket or a tipping body. */ private carried?: Carried;
  /** The loose stone of the session's ground, where it has one. */ private readonly ground = new Laid(); /** The mark where its vehicle goes. */ private readonly goal = new Goal(); /** What is heard of its machine and the others. */ private readonly hearing = new Hearing(); get sound() { return this.heard.at(-1)?.all.some((s) => s.sound) ? this.hearing.at : undefined; }
  private readonly chase = new Chase(false); private readonly cars = new Cars(); private readonly shapes = new Shapes(); private car?: Vehicle; /** The body the page's own vehicle is drawn with: what its visual names, or the page's usual one. */ private drawnAs?: string; private coming?: Promise<Vehicle | undefined>; private begun = 0;
  /** The look held open; the visuals of each definition as far as they are known; the words that wait to be drawn, and how the last one drawn out stood. */
  private watch?: Watch; private readonly visuals = new Map<string, Visuals | undefined>(); private readonly asked = new Set<string>(); private heard: Word[] = []; private was?: Pose; private shown = -1;
  private moment = createMoment(() => this.behind); private wheel = 0; private t = 0; private note = ""; private noteUntil = 0;
  /** The request held open while a hand is on the vehicle, what was last said, and when. */ private held?: HeldRequest; private said = "0,0"; private saidAt = 0; private action = "";
  /** Real seconds the picture is behind the newest time told. */ behind: number = BEHIND[0];
  /** For whoever measures: ms from a change of the hands to the first answer of the session to it; ms between two answers of the look. */ private trips: number[] = []; private gaps: number[] = []; private last = 0; private asks = 0;
  /** Whether the engine reads its roads from the edition of the map this page draws: not known until a visual has named the engine's and the page has
   *  read its own. */
  private same?: boolean; private engines?: string; private mine?: string;
  /** `edition`: the SHA-256 of the list of the edition this page draws, in hex. */
  constructor(private readonly line: Line, readonly joined: Joined, edition?: Promise<string>) { this.at = joined.at; void edition?.then((e) => { this.mine = e; this.compare(); }, () => undefined); }
  private compare() { if (this.same !== undefined || !this.engines || !this.mine) return; this.same = this.engines === this.mine; if (!this.same) this.tell("This session's roads are of another edition of the map than this page draws: on bridges and in tunnels vehicles are drawn on the ground."); }
  /** For whoever measures: whether vehicles are laid on the roads the engine names. */ get onRoads() { return this.same; }
  eye() { return this.chase.eye(); }
  view() { this.chase.view(); }
  zoom(to?: number) { return this.car && this.chase.zoom(this.car, to); }
  going() { this.coming ??= vehicle(); }
  /** Only where its vehicle is: the session says where that is, not the page. */
  /** The page keeps this by itself, without the way it is of: so it is a function that knows its way. */
  near = (east: number, north: number) => Math.hypot(east - this.at.east, north - this.at.north) < 2000;
  /** For whoever measures: the body the page's own vehicle is drawn with, and how many others are bodies of the library and boxes. */ get drawn() { return { mine: this.drawnAs, ...this.shapes.figures, ground: this.ground.figures }; }
  figures() { const mean = (v: readonly number[]) => v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : 0; return { handToAnswer: mean(this.trips), worst: Math.round(Math.max(0, ...this.trips)), betweenAnswers: mean(this.gaps), longest: Math.round(Math.max(0, ...this.gaps)), drawn: this.heard.at(-1)?.all.length ?? 0, behind: this.behind, runs: +this.moment.runs.toFixed(2), is: this.watch?.is ?? "closed" }; }

  async begin(world: World) {
    const mine = ++this.begun;
    this.watch?.close(); this.heard = []; this.was = undefined; this.shown = -1; this.wheel = 0; this.moment = createMoment(() => this.behind); this.cars.clear(); this.shapes.clear(); this.chase.ahead(); this.trips = []; this.gaps = []; this.last = 0;
    const { session, cab, vehicle: name } = this.joined; this.action = ""; this.buttons = []; this.sayings.clear(); this.ground.clear(); this.joints = undefined;
    // the cab was left when somebody walked or flew on: it is taken again; where it is still this agent's, that is refused and changes nothing
    await this.line.request(session, undefined, cab, "take"); if (mine !== this.begun) return;
    const watch = await this.line.watch(session, cab, () => this.hear()); if (mine !== this.begun) return watch.close(); this.watch = watch;
    // its first word of where the engine has it, and the action its visual names for hands
    for (const until = performance.now() + 8000; !this.heard.some((w) => w.me) || !this.action;) {
      if (watch.is === "over") throw new Error(watch.why ?? "The role is no longer yours."); if (performance.now() > until) throw new Error("The session has not said where the vehicle is.");
      await new Promise((r) => setTimeout(r, 20)); if (mine !== this.begun) return; const of = watch.components.get(name)?.of; this.action = of === undefined ? "" : actionOf(this.visuals.get(of)) ?? "";
    }
    this.heard = this.heard.filter((w) => w.me); this.names = handsOf(this.visuals.get(watch.components.get(name)!.of!));
    // the actions the components in it offer
    for (const inner of watch.components.get(name)?.contains ?? []) {
      const it = watch.components.get(inner), of = it?.of, acts = of === undefined ? undefined : await this.line.actions(of); if (mine !== this.begun) return;
      for (const action of offeredOf(it, acts)) { const key = KEYS[this.buttons.length]; if (key) this.buttons.push({ component: inner, action, label: action[0]!.toUpperCase() + action.slice(1), signal: `button ${this.buttons.length + 1}`, key, down: false }); }
    }
    // the body its visual names, as the library has it; where it names none, or the library has none of that name, the page's usual one
    const body = this.heard[0]!.me!.body, named = body === undefined ? undefined : await vehicle(body, false); if (mine !== this.begun) return named?.gone();
    const as = named ? body! : "usual"; if (body !== undefined && !named) this.tell(`This page's library has no body "${body}": it draws its usual vehicle.`);
    const card = named ? await cardOf(body!) : undefined; if (named) { if (mine !== this.begun) return named.gone(); this.joints = card!.joints; }
    if (!this.car || this.drawnAs !== as) { const car = named ?? await (this.coming ??= vehicle()); if (mine !== this.begun) return; if (!car) { this.coming = undefined; throw new Error("The library offers no vehicle for the road."); } this.carried?.gone(); this.carried = undefined; this.car?.gone(); this.car = car; this.drawnAs = as; if (!named) this.coming = undefined; } else named?.gone();
    this.carried ??= named ? Carried.of(this.car, card!.values, world.scene) : undefined; world.compile(this.car.root);
    const p = this.pose(world, this.heard[0]!); this.at = spotOf(p); world.scene.add(this.car.root);
  }
  /** Somebody walks or flies on: the hands are off, and the cab is left for another. */
  leave() { this.begun++; this.off(); this.watch?.close(); this.watch = undefined; this.carried?.gone(); this.carried = undefined; this.car?.root.removeFromParent(); this.cars.clear(); this.shapes.clear(); this.ground.clear(); this.goal.gone(); this.hearing.gone(); void this.line.request(this.joined.session, undefined, this.joined.cab, "leave"); }

  /** The visuals of a definition, once they have come: nothing while they are asked for, null where it has none. */
  private readonly visualsOf = (of: string) => this.visuals.has(of) ? this.visuals.get(of) ?? null : undefined;
  /** An answer of the look: what is drawn of it, as one word of its moment. */
  private hear(again = false) {
    const w = this.watch; if (!w) return; const now = performance.now(); if (!again) { if (this.last) { this.gaps.push(now - this.last); if (this.gaps.length > 100) this.gaps.shift(); } this.last = now; }
    if (!again && this.asks && w.components.get(this.joined.vehicle)?.variables?.does === "steered") { this.trips.push(now - this.asks); if (this.trips.length > 50) this.trips.shift(); this.asks = 0; }
    if (w.is === "over") return this.tell(w.why ?? "The role is no longer yours."); if (w.is === "broken") return this.tell("The way to the server of the sessions is lost; it is tried again.");
    const seen: Shown[] = [], near: Shown[] = []; let me: Shown | undefined, mine: Visuals | undefined;
    for (const held of w.components.values()) {
      if (held.of === undefined) continue; if (!this.visuals.has(held.of)) { if (!this.asked.has(held.of)) { const of = held.of; this.asked.add(of); void this.line.visuals(of).then((v) => { this.visuals.set(of, v); this.hear(true); }); } continue; }
      const v = this.visuals.get(held.of); if (!this.engines) { const r = roadsOf(v); if (r) { this.engines = r; this.compare(); } } const s = shownOf(held, v); near.push(...nearOf(held, v)); if (!s) continue; seen.push(s); if (held.name === this.joined.vehicle) { me = s; mine = v; }
    }
    const all = withNear(seen, near);
    // what a component says in a sentence, when it changes: of everything the role sees
    for (const said of this.sayings.hear(w.components, this.visualsOf, this.joined.vehicle)) this.tell(said, 8);
    // visuals that came after the word: the same moment again with what they show. In a session that stands no answer follows that would say it
    const newest = this.heard.at(-1); if (again && newest) { newest.all = all; if (me) newest.me = me; return; }
    const time = momentOf(mine, w.time), heard = this.moment.hear(time, now / 1000); if (heard === false) return; if (heard === "anew") { this.heard = []; this.was = undefined; this.shown = -1; }
    const word: Word = { time, all, ...(me ? { me } : {}) }, last = this.heard.at(-1);
    // of one moment what was told last is so
    if (last?.time === time) this.heard[this.heard.length - 1] = word; else { this.heard.push(word); if (this.heard.length > MOST) this.was = this.heard.shift()!.pose ?? this.was; }
  }
  /** What the hands do, as `wheel` (1 all the way to the left) and `go` (1 ahead to -1), and the brake where the visual names one (./visual.ts askedOf): said at once when it changes, soon while a lever moves, and
   *  with every hand off the request ends. Refused, or the way lost: the next change of the hands opens another. */
  private hands(h: Hands, now: number) {
    const order = askedOf(this.names, h.at), text = Object.values(order).join(",");
    if (text === this.said) return; const rests = Object.values(order).every((v) => !v); if (!rests && now - this.saidAt < SOON) return; this.said = text; this.saidAt = now;
    const { session, cab, vehicle: name } = this.joined;
    if (this.held) this.held.change(order); else if (!rests) { if (!this.asks) this.asks = now; const one: HeldRequest = this.held = this.line.hold(session, cab, name, this.action, order, (a: Answer) => { if (a.done) return; if (this.held === one) this.held = undefined; one.close(); this.said = ""; this.tell(saidBy(a)); }); }
    if (rests) this.off();
  }
  private off() { this.held?.close(); this.held = undefined; this.said = Object.values(askedOf(this.names, {})).join(","); }
  /** How the vehicle stands at a word: each wheel on the ground there; `before`: how it stood a word earlier. */
  private pose(world: World, w: Word, before?: Pose): Pose {
    const me = w.me, c = world.country, v = this.car!; if (!me) return before ?? { east: this.at.east, north: this.at.north, yaw: Math.PI / 2 - this.at.turn, y: 0, low: 0, ahead: -v.mid, pitch: 0, roll: 0, ms: 0, laid: false };
    // the origin of its body lies behind the middle of its length, and that so far ahead of its place as its visual says
    const { east, north, yaw } = me.place, ahead = me.middle - v.mid, wheel = under(world, this.same ? told(me.on) : undefined, me.name, me.place, (before?.y ?? c.height(...c.into(east, north)) ?? 0) + .5);
    // tilted as its engine told: so far above the ground at its place as that says, with the loose stone that lies there
    if (me.tilt) { const here = onStone(world, me.place, wheel(0, 0)), y = here === undefined ? before?.y ?? 0 : here + me.up; return { east, north, yaw, y, low: y + Math.tan(me.tilt.pitch) * ahead, ahead, pitch: me.tilt.pitch, roll: me.tilt.roll, ms: me.speed, laid: here !== undefined }; }
    const rl = wheel(ahead, v.half), rr = wheel(ahead, -v.half), fl = wheel(ahead + v.wheelbase, v.half), fr = wheel(ahead + v.wheelbase, -v.half);
    const on = rl !== undefined && rr !== undefined && fl !== undefined && fr !== undefined ? seated({ rl, rr, fl, fr }, v.wheelbase, v.half) : undefined, y = on ? on.low + Math.tan(on.pitch) * v.mid : before?.y ?? 0;
    return { east, north, yaw, y, low: on?.low ?? y, ahead, pitch: on?.pitch ?? 0, roll: on?.roll ?? 0, ms: me.speed, laid: !!on };
  }
  step(world: World, dt: number, h: Hands): Look {
    const car = this.car!, now = performance.now(), all = this.heard, t = this.moment.at(now / 1000) ?? all[0]!.time; this.t += dt; if (dt && this.action) this.hands(h, now);
    // the ground first, as it lies now: what stands on it is then laid on its top
    this.ground.hear(world, this.watch?.components, this.visualsOf); this.ground.show(world); if (this.ground.note) { this.tell(this.ground.note, 8); this.ground.note = ""; }
    // the two words the moment that is drawn lies between; past the last of them, the last two, and only while answers still come
    while (all.length > 2 && all[1]!.time <= t) this.was = all.shift()!.pose ?? this.was; const a = all[0]!, b = all[1] ?? a;
    for (const w of [a, b]) if (w.time > this.shown) { this.shown = w.time; this.cars.hear(world, undefined as never, rowsOf(w), this.joined.vehicle); this.shapes.hear(world, w.all.filter((s) => isBody(s) && s.name !== this.joined.vehicle), (s) => this.same ? told(s.on) : undefined); }
    if (!a.pose?.laid) a.pose = this.pose(world, a, this.was); if (b !== a && !b.pose?.laid) b.pose = this.pose(world, b, a.pose); const p = a.pose, q = b.pose!, step = b.time - a.time, f = b === a ? 0 : Math.max(0, Math.min(now - this.last < 250 ? ON : 1, (t - a.time) / step)), on = (x: number, y: number) => x + (y - x) * f;
    const east = on(p.east, q.east), north = on(p.north, q.north), yaw = turned(p.yaw, q.yaw, f), ms = on(p.ms, q.ms), [x, z] = world.country.into(east + Math.cos(yaw) * q.ahead, north + Math.sin(yaw) * q.ahead); this.at = { east, north, turn: Math.PI / 2 - yaw }; this.goal.step(world, [east, north], flatOf(b.me?.to), saysAt({ east, north }, b.me?.to));
    for (const one of this.buttons) { const down = (h.at[one.signal] ?? 0) > .5; if (down && !one.down) void this.line.request(this.joined.session, this.joined.cab, one.component, one.action).then((answer) => this.tell(saidBy(answer), 6), () => this.tell(`"${one.label}" did not reach the session.`)); one.down = down; }
    this.cars.show(world, Math.min(1, f), dt); this.shapes.show(world, Math.min(1, f), dt); car.put([x, on(p.low, q.low), z], yaw, on(p.pitch, q.pitch), on(p.roll, q.roll));
    // its steered wheels as its turning asks for; its lamps as its engine says them, and where it tells none the brakes of one that slows
    if (b !== a && Math.abs(q.ms) > .5 && step > 0) this.wheel = Math.atan(car.wheelbase * (turned(p.yaw, q.yaw, 1) - p.yaw) / step / q.ms);
    // its joints as its engine says them; else its wheels as its speed and its turning move them
    const lit = b.me?.lamps ? shining(b.me.lamps, this.t) : new Set(b !== a && Math.abs(q.ms) < Math.abs(p.ms) - .02 ? ["brake"] : ms < -.05 ? ["reverse"] : []);
    if (b.me && jointed(this.joints, b.me.says)) { car.pose(posed(this.joints, a.me?.says, b.me.says, f)); car.light(lit, dt); } else car.move(dt, ms, this.wheel, lit);
    // the stone in its bucket or its body, as full as its engine says, and what falls from it
    if (b.me && this.carried?.show(on(a.me?.says.full ?? b.me.says.full ?? 0, b.me.says.full ?? 0), b.me.says.falls ?? 0, dt, (px, pz) => this.shapes.under(world, undefined, px, pz))) world.moved = true;
    const look = this.chase.step(world, dt, car, yaw, { ...h, at: {} }, Math.abs(ms)); if (dt) this.hearing.hear({ a, b, part: f }, this.joined.vehicle, look.eye, look.aim, (s) => { const [X, Z] = world.country.into(s.place.east, s.place.north); return [X, this.shapes.stand(s.name)?.low ?? look.eye[1], Z]; }, now);
    return { ...look, note: this.t < this.noteUntil ? this.note : "", without: BY_ITSELF, says: { speed: `${Math.round(Math.abs(q.ms) * 3.6)} km/h`, way: "–" } };
  }
  private tell(text: string, seconds = 4) { this.note = text; this.noteUntil = this.t + seconds; }
}
