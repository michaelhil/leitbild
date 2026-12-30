// Looking on in a session of the scenario model: one more way of getting about (../visit.ts), for a role that only sees. The page holds the role's
// look open and draws what that tells, as the way of driving does (./way.ts), and its eye goes along with one component that is drawn: behind it, or
// from where somebody would sit in it. Nothing is requested of that component: no hand is on anything. Another component is chosen with a key (N), and
// the page then goes along with that one: switching the view is choosing a component. A role that says where its view opens (./join.ts) begins above
// that point, to the south of it, looks down at it at a slant with north at the top, and stays there: nobody walks and no vehicle is chosen until N is
// pressed, and N comes back to there after the last component; where that says which way to look as well, somebody stands there and looks about. A role
// in a component that says where one sits in it begins in that seat. The loose stone of the session's ground is drawn as its engine tells it
// (./ground.ts), what a component says in a sentence is shown when it changes (./sayings.ts), and machines that say how they sound are heard (./hearing.ts).
import type { Row, Stepper } from "@leitbild/street"; import type { Control } from "../../../shared/simulation.ts"; import { Chase, type Seen } from "../chase.ts"; import { LOOK } from "../ride.ts"; import { Cars } from "../traffic.ts"; import type { Hands, Look, Spot, Way } from "../visit.ts"; import type { World } from "../world.ts";
import { Goal } from "../goal.ts"; import { Laid } from "./ground.ts"; import { Hearing } from "./hearing.ts"; import { flatOf, saysAt } from "./place.ts"; import { spotOf, type Joined } from "./join.ts"; import type { Line } from "./line.ts"; import { Sayings } from "./sayings.ts"; import { Shapes } from "./shapes.ts"; import { isBody, type On, type Shown } from "./visual.ts"; import { placed, Words, type Word } from "./words.ts";

/** Real seconds the picture is behind the newest time told: always between two words. */ const BEHIND = .12;
const NEXT: Control = { signal: "next", label: "Go along with the next one", ends: ["", "Next"], from: 0, by: [[], ["KeyN"]], simple: true };
const told = (on: On | undefined) => on && ({ where: () => on } as Pick<Stepper, "where"> as Stepper);
/** The one after `now` among those drawn, in the order of their names; the first where `now` is not among them. Nothing where nothing is drawn; and,
 *  where the role can look from `above`, after the last of them: then the eye goes back up. */
export function nextOf(drawn: readonly string[], now: string | undefined, above = false, first?: ReadonlySet<string>): string | undefined { const all = [...new Set(drawn)].sort((a, b) => +!!first?.has(b) - +!!first?.has(a) || (a < b ? -1 : a > b ? 1 : 0)); return all.length ? all[(now === undefined ? -1 : all.indexOf(now)) + 1] ?? (above ? undefined : all[0]) : undefined; }
/** Degrees the eye opens when it looks down from above. */ const WIDE = 50;
/** From so many metres above the ground at most the page looks down: higher, it draws haze and a square of ground with nothing to make out on it. A role
 *  says the height its view opens from for a map as well (8 km, 20 km): where it says more than this, the page begins with the first component
 *  and not from above, and N comes to the view from above, at this height, after the last. */
export const HIGHEST = 900;
/** Degrees the eye looks down from above where the role does not say it: half a right angle, as in the model's own 3D view. */ const SLANT = 45;
/** Degrees: flatter than the first is no look from above, and at 90 no way is up in the picture; at the second it is straight down to whoever looks. */ const FLAT = 20, STRAIGHT = 89;
/** Where the eye is that looks from above at a point: m over it, and m south of it. It is as high as the role says, `up`, and so far south that it looks
 *  `down` as many degrees. A picture narrower than it is high, as in a pane, is taken from so much farther that as much lies in it from side to side.
 *  Never farther from the point than `HIGHEST`. `times`: what whoever looks made of it. */
export function overlooking(up: number, aspect: number, down = SLANT, times = 1): { high: number; south: number } {
  const a = Math.max(FLAT, Math.min(STRAIGHT, down)) * Math.PI / 180, off = Math.min(HIGHEST, up * Math.max(1, 1 / aspect) * times / Math.sin(a)); return { high: off * Math.sin(a), south: off * Math.cos(a) };
}
/** How near and how far whoever looks from above can go, of where the view opened; m above the ground there at least. */ const NEARER = .3, FARTHER = 3, CLEAR = 3;
/** ms that the first picture waits at most for what the last definitions show: then it is drawn without them. */ const SHOWS = 2000;
/** m above the land, as it is drawn from afar, from which the eye looks down on a component whose ground has not come yet. */ const COMING = 250;
/** Those drawn with a body of their own: they come first when the next one is chosen, before a plain box and the cars of the town. */
export const bodied = (all: readonly Pick<Shown, "name" | "body">[]): Set<string> => new Set(all.filter((s) => s.body !== undefined).map((s) => s.name));

export class Along implements Way {
  readonly title = "Ride (session)"; readonly road = false; readonly controls: readonly Control[] = [NEXT, ...LOOK]; at: Spot;
  private readonly chase: Chase; private readonly stands = new Chase(false); private readonly cars = new Cars(); private readonly shapes = new Shapes(); private readonly ground = new Laid(); /** The mark where the component goes that the eye goes along with. */ private readonly goal = new Goal(); /** What is heard of the machines about. */ private readonly hearing = new Hearing(); private readonly sayings = new Sayings(); private readonly words: Words; private begun = 0; private shown = -1; private down = false;
  /** The component the eye goes along with, and how it stood in the last picture. */ private with?: string; private last?: { x: number; y: number; z: number; yaw: number; up: number; length: number; high: number; seat?: Shown["seat"] };
  private t = 0; private note = ""; private noteUntil = 0; private same?: boolean; private mine?: string;
  /** Told the component that was chosen, so that the page's address can name it. */ chose: (component: string) => void = () => {};
  /** It as the eye sees it: its middle is the point that is told. */
  private readonly it: Seen = (() => { const self = this; return { get length() { return self.last?.length ?? 4.5; }, mid: 0, get eye(): [number, number, number] { const l = self.last; return l?.seat ? [l.seat.ahead, -l.seat.right, l.seat.up] : [(l?.length ?? 4.5) / 4, 0, Math.max(1.1, (l?.high ?? 1.5) * .75)]; }, at: ([X, Y, Z]) => { const { x, y, z, yaw, up } = self.last!, c = Math.cos(yaw), s = Math.sin(yaw); return [x + c * X - s * Y, y + up * X + Z, z - s * X - c * Y]; } } satisfies Seen; })();
  /** `edition`: the SHA-256 of the list of the edition of the map this page draws, in hex. */
  constructor(private readonly line: Line, readonly joined: Joined, edition?: Promise<string>) { this.chase = new Chase(!joined.seated); this.at = joined.at; this.with = joined.vehicle || undefined; this.words = new Words(line, BEHIND, () => this.with); void edition?.then((e) => { this.mine = e; }, () => undefined); }
  /** The switch of the sound, where anything that is told has one. */ get sound() { return this.words.newest?.all.some((s) => s.sound) ? this.hearing.at : undefined; }
  /** For whoever measures: the component the eye goes along with, how many are drawn, and what is laid of the ground. */ get figures() { return { with: this.with, drawn: this.words.newest?.all.length ?? 0, ...this.shapes.figures, ground: this.ground.figures, is: this.words.is }; }
  eye() { return this.chase.eye("On board"); } view() { this.chase.view(); } /** From above too: so many times as far off as where the view opened. */
  zoom(to?: number) { if (!this.isAbove) return this.chase.zoom(this.it, to); if (this.joined.above!.yaw !== undefined) return undefined; const all = Math.log(FARTHER / NEARER); if (to !== undefined) this.times = NEARER * Math.exp(Math.max(0, Math.min(1, to)) * all); return Math.log(this.times / NEARER) / all; }
  /** Nothing is gone along with: the role looks from where it says its view opens. */ private get isAbove() { return this.with === undefined && !!this.joined.above; } private times = 1;
  near = (east: number, north: number) => Math.hypot(east - this.at.east, north - this.at.north) < 2000;

  async begin(world: World) {
    const mine = ++this.begun, { session, cab } = this.joined; this.cars.clear(); this.shapes.clear(); this.ground.clear(); this.sayings.clear(); this.shown = -1; this.last = undefined; world.nearest = .2;
    // the role was left when somebody walked or flew on: it is taken again; where it is still this agent's, that is refused and changes nothing
    await this.line.request(session, undefined, cab, "take"); if (mine !== this.begun) return; await this.words.open(session, cab); if (mine !== this.begun) return;
    for (const until = performance.now() + 8000, shown = until - 8000 + SHOWS; ;) {
      const b = this.words.whole || performance.now() > shown ? this.words.between() : undefined; if (b && this.with === undefined && this.joined.above && this.joined.above.up <= HIGHEST) return; const first = b && this.with === undefined ? nextOf(b.b.all.map((s) => s.name), undefined, false, bodied(b.b.all)) : undefined, it = b && (this.with === undefined ? b.b.all.find((s) => s.name === first) : placed(this.with, b)); if (it) { this.with = it.name; this.at = spotOf(it.place); return; }
      if (this.words.is === "over") throw new Error(this.words.why ?? "The role is no longer yours."); if (performance.now() > until) throw new Error(this.with === undefined ? "This role sees nothing yet that the page can draw." : `The session has not said where ${this.with} is.`);
      await new Promise((r) => setTimeout(r, 20)); if (mine !== this.begun) return;
    }
  }
  /** Somebody walks or flies on: the look is closed and the role is left for another. */
  leave() { this.begun++; this.words.close(); this.cars.clear(); this.shapes.clear(); this.ground.clear(); this.goal.gone(); this.hearing.gone(); void this.line.request(this.joined.session, undefined, this.joined.cab, "leave"); }

  private rows(w: Word): Row[] { return w.all.filter((s) => !isBody(s)).map((s) => [s.name, s.place, [Math.abs(s.speed)]]); }
  /** The next component that is drawn is the one the eye goes along with from now on. */
  private next(all: readonly Shown[]) { const name = nextOf(all.map((s) => s.name), this.with, !!this.joined.above, bodied(all)); if (name === this.with) return; this.with = name; this.shown = -1; this.last = undefined; this.chase.ahead(); this.chose(name ?? ""); this.tell(name === undefined ? "From above." : `With ${all.find((s) => s.name === name)?.label ?? name}.`); }
  /** Looking down on the point the role says its view opens above, north at the top, at a slant or as steeply as the role says; or about from there, where it says which way somebody looks. */
  private fromAbove(world: World, dt: number, h: Hands): Look { const c = world.country, { east, north, yaw } = this.joined.above!, up = Math.min(this.joined.above!.up, HIGHEST), [x, z] = c.into(east, north), low = this.floor = c.height(x, z) ?? this.floor ?? this.afar(world, east, north) ?? 0;
    if (yaw !== undefined) { this.at = { east, north, turn: Math.PI / 2 - yaw }; const k = Math.cos(yaw), s = Math.sin(yaw); return { ...this.stands.step(world, dt, { length: 1, mid: 0, eye: [0, 0, up], at: ([X, Y, Z]) => [x + k * X - s * Y, low + Z, z - s * X - k * Y] }, yaw, h), note: this.said }; }
    const { high, south } = overlooking(up, world.camera.aspect, this.joined.above!.down, this.times), under = c.height(x, z + south);
    this.at = { east, north, turn: 0 }; return { eye: [x, Math.max(low + high, under === undefined ? -Infinity : under + CLEAR), z + south], aim: [x, low, z], fov: WIDE, note: this.said }; }
  private floor?: number;
  /** m above the sea: the land as it is drawn from afar, where its own ground has not come yet. */ private afar(world: World, east: number, north: number) { const h = world.horizon; return h?.round(east, north, 3000) ? h.up(east, north) : undefined; }
  step(world: World, dt: number, h: Hands): Look {
    const look = this.seen(world, dt, h);
    if (dt) this.hearing.hear(this.words.between(), this.chase.inside ? this.with : undefined, look.eye, look.aim, (s) => { const [x, z] = world.country.into(s.place.east, s.place.north); return [x, this.shapes.stand(s.name)?.low ?? look.eye[1], z]; });
    return look;
  }
  private seen(world: World, dt: number, h: Hands): Look {
    this.t += dt; const b = this.words.between(), c = world.country, stay = (): Look => { const p = world.camera.position, d = world.camera.getWorldDirection(p.clone()); return { eye: [p.x, p.y, p.z], aim: [p.x + d.x, p.y + d.y, p.z + d.z], fov: world.camera.fov, note: this.words.is === "open" ? this.said : this.words.why ?? "The way to the server of the sessions is lost; it is tried again." }; };
    this.goal.step(world, undefined, undefined); if (!b) return stay(); const press = (h.at.next ?? 0) > .5; if (press && !this.down) this.next(b.b.all); this.down = press;
    // the ground first, as it lies now: what stands on it is then laid on its top; and what was said since the last picture
    this.ground.hear(world, this.words.held, this.words.visualsOf); this.ground.show(world); if (this.ground.note) { this.tell(this.ground.note); this.ground.note = ""; }
    for (const said of this.sayings.hear(this.words.held, this.words.visualsOf)) this.tell(said, 8);
    if (this.same === undefined && this.words.roads && this.mine) { this.same = this.words.roads === this.mine; if (!this.same) this.tell("This session's roads are of another edition of the map than this page draws: on bridges and in tunnels vehicles are drawn on the ground."); }
    // the plain cars but the one the eye goes along with; that one, and everything that is no plain car, each by itself
    for (const w of [b.a, b.b]) if (w.time > this.shown) { this.shown = w.time; this.cars.hear(world, undefined as never, this.rows(w), this.with ?? ""); this.shapes.hear(world, w.all.filter((s) => isBody(s) || s.name === this.with), (s) => this.same ? told(s.on) : undefined, this.with); }
    const part = Math.min(1, b.part); this.cars.show(world, part, dt); this.shapes.show(world, part, dt);
    if (this.with === undefined && this.joined.above) return this.fromAbove(world, dt, h);
    const it = this.with === undefined ? undefined : placed(this.with, b); if (!it) { if (this.with !== undefined && !this.said) this.tell(`${this.with} is not in what this role sees any more. N goes along with another.`); return stay(); }
    const [x, z] = c.into(it.place.east, it.place.north), stand = this.shapes.stand(it.name), ground = stand?.low ?? this.last?.y ?? c.height(x, z); this.at = spotOf(it.place); this.goal.step(world, [it.place.east, it.place.north], flatOf(it.to), saysAt(it.place, it.to));
    // the ground there has not come yet (a component far from where the eye was): the eye waits over its place, above the land as it is drawn from afar,
    // and never at the height of the sea under the ground. What stands there is laid when the ground has come (./shapes.ts)
    if (ground === undefined) { const far = this.afar(world, it.place.east, it.place.north) ?? this.floor ?? 0; return { eye: [x, far + COMING, z], aim: [x, far, z - COMING * .02], fov: WIDE, note: `Coming to ${it.label ?? it.name} …` }; }
    // whoever sits in it looks over the stern where it goes so: from the same seat at the other end
    const turned = !!it.seat?.turned; this.last = { x, z, y: ground, seat: it.seat, yaw: it.place.yaw + (turned ? Math.PI : 0), up: Math.tan(stand?.pitch ?? 0) * (turned ? -1 : 1), length: stand?.length ?? it.size[0], high: stand?.high ?? it.size[2] };
    return { ...this.chase.step(world, dt, this.it, it.place.yaw, h, Math.abs(it.speed)), note: this.said };
  }
  private get said() { return this.t < this.noteUntil ? this.note : ""; }
  private tell(text: string, seconds = 4) { this.note = text; this.noteUntil = this.t + seconds; }
}
