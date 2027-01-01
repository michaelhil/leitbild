// A place in the country that several people work in together (packages/place; `works` of its entry, ./register.ts). Its floor is part of the country's ground for everybody. Whoever comes
// near joins it: one of their own, or the one an invitation names. Its machines and the loose stone are then as the program that runs it says; where that does not answer, it
// lies there as scenery. And the way of sitting in one of its machines. Which machine moves which joints with which reading is on the component's card.
import * as THREE from "three"; import { ask } from "../../packages/ground/ask.ts"; import { anchorAt, type Anchor, fromGrid, toGrid, wayToGrid } from "../../packages/ground/anchor.ts"; import { Link, type Lying } from "../../packages/place/link.ts"; import type { Shown } from "../../packages/place/messages.ts";
import { ARROW, stickOf } from "../../packages/bar/input.ts"; import { keyed } from "../../packages/bar/levers.ts"; import { known } from "../../packages/bar/words.ts"; import type { Control, Reading, Setting } from "../../shared/simulation.ts"; import { Falling } from "../../packages/place/chips.ts"; import type { Tables } from "../../packages/place/workplace.ts"; import type { Bare, Ground, Ring, Sheet } from "../../packages/place/ground.ts"; import { SIDE } from "./facts.ts"; import { Crushed, Stone } from "./stone.ts"; import { Chase } from "./chase.ts"; import { Goal } from "./goal.ts"; import { LOOK } from "./ride.ts"; import { tipSays, type Tip } from "./tip.ts"; import { vehicle, type Vehicle } from "./vehicle.ts"; import type { Hands, Look, Spot, Way } from "./visit.ts"; import type { World } from "./world.ts";
import type { WorkedPlace } from "../../packages/place/files.ts"; import { national } from "../../packages/ground/frame.ts"; import type { Earth } from "@shared/components"; import type { Spotted, Worked } from "./register.ts";
import { Plant, type PlantFile } from "./plant.ts"; import { noises, PlantSound } from "./plant-sound.ts";

/** Where its hard floor is to be had, and the program that runs it (ws or a path of this site); without a program it is scenery alone. */ export interface Site { heights: string; line?: string }
/** m from its middle: there one joins it, and beyond the second one leaves it, unless one sits in a machine. */ const NEAR = 450, GONE = 900; /** m of ground about its outline that is drawn as its own. */ const ABOUT = 20;
/** m: a vehicle that sees the plant this far off can still stop. */ const REACH = 70;
/** ms until somebody who wants a machine is told that nobody answers. */ const WAITS = 8000;
const word = () => crypto.randomUUID().slice(0, 8), kept = (key: string, first: () => string) => { const v = sessionStorage.getItem(key) ?? first(); sessionStorage.setItem(key, v); return v; };

type Joints = Readonly<Record<string, { by: string; times: number }>>; interface Drawn { car: Vehicle; joints: Joints }
export class Works {
  readonly name: string; readonly others: readonly string[]; readonly town: string; readonly credit: string; readonly note: string; readonly called: string; readonly machines: Worked["machines"]; readonly above: Worked["above"]; private readonly arrives: Spotted; private readonly gate: Spotted;
  private readonly earth: Earth; private readonly file: Ground; private readonly machinery: WorkedPlace["plant"]; /** Its edge, in its own metres. */ private readonly outline: Ring;
  private readonly anchor: Anchor; /** On the national grid: where one arrives on foot, with both machines and the heap in sight; and its own point, which its frame is laid on. */ readonly spot: [number, number]; private readonly origin: [number, number];
  /** On the national grid: west, south, east, north. */ private readonly box: readonly [number, number, number, number];
  /** For the builders. */ readonly bare: Bare;
  /** The place's own frame in the scene: x its x, z its -y, heights over its origin. */ private readonly root = new THREE.Group(); private readonly cars = new THREE.Group(); private readonly drawn = new Map<string, Drawn>(); private readonly stones = new Map<string, Stone>(); private turn = 0; private readonly swing: number;
  /** Its plant, if it has one, seen from farther than one joins; and the sound of that, once somebody has a switch for it. */ private plant?: Plant; private loud?: PlantSound; get sound() { return this.machinery && (this.loud ??= new PlantSound(noises(this.machinery))); }
  /** Where its machines are in this picture. */ now: Readonly<Record<string, Shown>> = {}; link?: Link;
  private crushed?: Crushed; private stuff?: THREE.Material; private falling?: Falling; /** The heap as it lies in the file, until somebody says how it is. */ private heap?: Map<string, Lying>; private begun = false; private sign?: Goal;
  constructor(readonly id: string, { entry, scene, ground, plant }: WorkedPlace, private readonly site: Site, /** The one an invitation names. */ private readonly asked?: string, /** What the others read of this visitor. */ private readonly who = "Another visitor", /** Where stone is to be tipped, if somebody has set a task here. */ private readonly tip?: Tip) {
    const { works } = entry; this.name = entry.name; this.others = works.others; this.town = works.town; this.credit = ground.credit; this.note = works.note; this.called = works.called; this.machines = works.machines; this.above = works.above; this.arrives = works.arrives; this.gate = works.gate;
    this.earth = scene.place!; this.file = ground; this.machinery = plant; this.anchor = anchorAt(this.earth.lon, this.earth.lat); this.origin = [this.anchor.east, this.anchor.north]; this.outline = entry.outline.map((p) => fromGrid(this.anchor, ...national(...p))); this.spot = this.grid(...this.arrives.at);
    const xs = this.outline.map((p) => p[0]), ys = this.outline.map((p) => p[1]), [e, n] = this.origin; this.box = [e + Math.min(...xs) - ABOUT, n + Math.min(...ys) - ABOUT, e + Math.max(...xs) + ABOUT, n + Math.max(...ys) + ABOUT];
    const [de, dn] = wayToGrid(this.anchor, 0, 0, 1, 0); this.swing = Math.atan2(dn, de); this.bare = { earth: this.earth, heights: site.heights }; this.root.add(this.cars); this.cars.visible = false;
  }
  /** m from its middle. */
  private off(east: number, north: number) { const [w, s, e, n] = this.box; return Math.hypot(east - (w + e) / 2, north - (s + n) / 2); }
  /** Where somebody who picked its spot begins, on foot or by car. */
  arrival(east: number, north: number, road: boolean): Spot | undefined { if (east !== this.spot[0] || north !== this.spot[1]) return undefined; const { at, turn } = road ? this.gate : this.arrives, [e, n] = this.grid(...at); return { east: e, north: n, turn }; }
  near(east: number, north: number) { return this.off(east, north) < NEAR; }
  /** The word that names the one this visitor is in, kept while the tab lives. */
  private get word() { return this.asked ?? kept(this.id, word); }
  /** A link that brings others here. */
  get invitation() { const u = new URL(location.href); u.search = u.hash = ""; u.searchParams.set("place", this.id); u.searchParams.set("with", this.word); if (this.tip) u.searchParams.set("tip", this.tip.said); return u.href; }
  /** The line to its program, once one is near. */
  join() { if (!this.link && this.site.line) { const u = new URL(`${this.site.line}${this.id}/${this.word}`, location.href); u.protocol = u.protocol.replace("http", "ws"); this.link = new Link(u.href, { key: kept("seat", word), name: this.who }); } return this.link; }
  private leave() { this.link?.close(); delete this.link; this.now = {}; this.turn = 0; this.empty(); this.cars.visible = false; }
  private empty() { for (const s of this.stones.values()) s.gone(); this.stones.clear(); }
  /** Whether this place touches a square. */
  lies({ i, j }: { i: number; j: number }) { const [w, s, e, n] = this.box; return i * SIDE < e && (i + 1) * SIDE > w && j * SIDE < n && (j + 1) * SIDE > s; }
  /** The country's ground, with this place's floor over it in the squares it touches. */
  over(m: THREE.MeshStandardMaterial, square: { i: number; j: number }) { return this.lies(square) ? this.floor.floor(m) : m; }
  private get floor() { return this.crushed ??= new Crushed({ outline: this.outline, road: this.file.road }); }
  /** A point of the place on the national grid, and a heading there. */
  grid(x: number, y: number): [number, number] { return toGrid(this.anchor, x, y); }
  heading(yaw: number) { return yaw + this.swing; }
  /** One picture: everything where it is at the moment that is drawn; `at`: where the visitor is. */
  step(world: World, dt: number, at: Spot) {
    const off = this.off(at.east, at.north), had = this.link, [x, z] = world.country.into(...this.origin); this.root.position.set(x, this.earth.up ?? 0, z); this.root.rotation.y = this.swing; this.root.visible = off < GONE; this.root.updateMatrixWorld(); this.crushed?.put(x, z, this.swing);   // its ground is seen from much farther than one joins it
    if (this.tip) (this.sign ??= new Goal()).step(world, off < GONE ? [at.east, at.north] : undefined, this.tip.at, tipSays(this.tip, had?.seat ? [at.east, at.north] : undefined));
    if (this.machinery) { if (off < GONE) this.works(world, dt, off < NEAR, this.machinery); else this.loud?.hear(); }
    if (off > (had ? GONE : NEAR) && !had?.seat) { if (had) this.leave(); return; } if (!this.begun) this.begin(world);
    const link = this.join(), w = link?.whole; if (w && link!.turn !== this.turn) this.anew(world, link!); let moved = false; const lies = w ? link!.lies : this.heap; if (w) this.now = link!.now();
    for (const [id, m] of Object.entries(this.now)) { const d = this.drawn.get(id); if (!d) continue; const { at } = m; d.car.pose(Object.fromEntries(Object.entries(d.joints).map(([j, { by, times }]) => [j, (m.shows[by] ?? 0) * times]))); d.car.put([at.x, at.z, -at.y], at.yaw, -at.pitch, at.roll); moved = true; }
    for (const [id, l] of lies ?? []) { let s = this.stones.get(id); const { on, at } = l.head, holds = on ? this.drawn.get(on.machine)?.car.part(on.node)[0] : this.root; if (!holds) continue; if (!s) { this.stones.set(id, s = new Stone(l, !!on || l.head.long * l.head.cell < 20, this.stuff ??= this.floor.loose())); holds.add(s.root); moved = true; } moved = s.show() || moved; lay(s.root, at, !!on); }
    this.falling!.follow(w ? link!.falls : [], dt); if (moved) world.moved = true;
  }
  /** Its plant, on the country's ground as it is drawn. It begins when the first picture stands: before, its programs would hold up those of the country. */
  private works(world: World, dt: number, near: boolean, file: PlantFile) {
    if (!this.plant) { if (world.pieces.unseen) return; const p = this.plant = new Plant(file, (o) => world.compile(o)); this.root.add(p.root); world.scene.add(this.root); world.solid = (e, n) => this.solid(p, e, n); p.load().catch((e: Error) => console.warn(`the plant of this ${this.called} could not be loaded: ` + e.message)); }
    const eye = this.root.worldToLocal(world.camera.position.clone()), at = new THREE.Vector3(), up = this.earth.up ?? 0;
    if (this.plant.step(dt, [eye.x, -eye.z, eye.y], (x, y) => { const p = this.root.localToWorld(at.set(x, 0, -y)), h = world.country.height(p.x, p.z); return h === undefined ? undefined : h - up; })) world.moved = true;
    const d = world.camera.getWorldDirection(at).applyAxisAngle(world.scene.up, -this.swing); if (near && this.plant.root.visible) this.loud?.hear([eye.x, -eye.z, eye.y], [d.x, -d.z]); else this.loud?.hear();
  }
  /** What of the plant is within reach of a vehicle there: nothing before it is shown. */
  private solid({ solid, root }: Plant, east: number, north: number): [number, number][] { if (!root.visible) return []; const [x, y] = fromGrid(this.anchor, east, north); return solid.filter(([a, b]) => Math.abs(a - x) < REACH && Math.abs(b - y) < REACH).map(([a, b]) => this.grid(a, b)); }
  private begin(world: World) {
    this.begun = true; this.falling = new Falling(); this.root.add(this.falling.mesh); world.scene.add(this.root); world.lies = (x, z) => this.high(x, z);
    void ask(this.site.heights).then(({ status, bytes }) => { if (status === 200) this.heap = new Map([["heap", heaped(this.file, (JSON.parse(new TextDecoder().decode(bytes)) as { hard: Sheet }).hard)]]); });
  }
  /** A whole place has come: the first, or the program began again. */
  private anew(world: World, link: Link) {
    const w = link.whole!; this.turn = link.turn; this.empty(); this.cars.visible = true;
    for (const [id, asset, at] of [...Object.entries(w.machines).map(([id, m]) => [id, m.asset, m.at] as const), ...w.standing.map((s) => [s.id, s.asset, s.at] as const)]) if (!this.drawn.has(id)) void Promise.all([vehicle(asset), fetch(`/components/${encodeURIComponent(asset)}.json`).then((r) => r.json() as Promise<{ simulation?: { joints?: Joints } }>)]).then(([car, card]) => { if (!car || this.drawn.has(id)) return; car.put([at.x, at.z, -at.y], at.yaw, -at.pitch, at.roll); this.drawn.set(id, { car, joints: card.simulation?.joints ?? {} }); this.cars.add(car.root); world.compile(car.root); world.moved = true; });
  }
  car(id: string) { return this.drawn.get(id)?.car; }
  /** How high the loose stone lies at a point of the scene, m above the sea; nothing where none does. */
  private high(x: number, z: number) {
    const p = this.root.worldToLocal(new THREE.Vector3(x, 0, z)); for (const { head: { on, at, long, wide, cell, step }, heights, floor } of (this.link?.whole ? this.link.lies : this.heap)?.values() ?? []) { if (on) continue; const i = Math.floor((p.x - at.x) / cell), j = Math.floor((-p.z - at.y) / cell), k = j * long + i; if (i >= 0 && j >= 0 && i < long && j < wide && heights[k]! > floor[k]!) return (this.earth.up ?? 0) + at.z + heights[k]! * step; } return undefined;
  }
}
/** The heap of the file on the hard floor, as a program would say it. */
function heaped(file: Ground, hard: Sheet): Lying {
  const { corner: [X, Y], long, heights: on } = file.loose, wide = on.length / long, floor = Int32Array.from(on, (_, k) => hard.heights[(Math.floor(k / long) + Y - hard.corner[1]) * hard.long + k % long + X - hard.corner[0]]!);
  return { head: { id: "heap", long, wide, cell: 1, step: .01, at: { x: X - .5, y: Y - .5, z: 0, yaw: 0, pitch: 0, roll: 0 } }, heights: floor.map((h, k) => h + on[k]!), floor, fresh: new Set() };
}
/** A field as it lies in the place, or in a part of a model, whose own heights go along its z. */
function lay(o: THREE.Object3D, { x, y, z, yaw, pitch, roll }: Shown["at"], part: boolean) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, pitch, yaw, "ZYX")); if (part) { o.position.set(x, y, z); o.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)); } else { o.position.set(x, z, -y); o.quaternion.set(q.x, q.z, -q.y, q.w); }
}

/** From behind: metres away, and rad to the side of straight behind it and up; rad it looks up from the seat, down to where the work is; m to its left, where one gets out. */ const AWAY = 15, BESIDE_IT: readonly [number, number] = [.5, -.14], DOWN = -.16, BESIDE = 6;
/** A machine's own table as it is driven here, the simple way of its page: what that has on the arrows is on W A S D and the left stick, the arrows look (and a drag; a controller's second stick is the machine's),
 *  and its real wheel and pedals are its driver's. */
const LETTER = Object.fromEntries(Object.entries(ARROW).map(([key, arrow]) => [arrow, key])), keysOf = (c: Control, of: (k: string) => readonly string[]): Control => ({ ...c, by: [c.by[0].flatMap(of), c.by[1].flatMap(of)] });
export function seatTable(table: Pick<Tables, "settings"> & { controls: readonly Control[] }): { controls: readonly Control[]; settings: readonly Setting[] } {
  const { controls, settings } = keyed(table), arrows = (c: Control) => c.by.flat().some((k) => k in LETTER);
  return { settings, controls: [...controls.filter((c) => c.simple || arrows(c)).map((c): Control => arrows(c) ? { ...keysOf(c, (k) => k in LETTER ? [LETTER[k]!, ...stickOf(k)] : [k]), simple: true } : c), ...LOOK.map((c) => keysOf(c, (k) => /axis/.test(k) ? [] : [k]))] };
}
export class Operate implements Way {
  readonly road = false; at: Spot = { east: 0, north: 0, turn: 0 }; private chase = new Chase(false);
  /** It takes the seat, if that is free; else one looks on from outside. */
  constructor(private readonly works: Works, private readonly machine: string, readonly title: string) {}
  /** It can be had only there. */ near = (east: number, north: number) => this.works.near(east, north);
  /** Beside it, where one gets out, looking at it. */
  get out(): Spot { const m = this.works.now[this.machine]; if (!m) return this.at; const { x, y, yaw } = m.at, [east, north] = this.works.grid(x - Math.sin(yaw) * BESIDE, y + Math.cos(yaw) * BESIDE); return { east, north, turn: Math.atan2(this.at.east - east, this.at.north - north) }; }
  private get tables() { const { link } = this.works; return link?.seat === this.machine ? link.whole?.machines[this.machine]?.tables : undefined; }
  get controls(): readonly Control[] { const t = this.tables; return t ? seatTable(t).controls : LOOK; }
  get readings(): readonly Reading[] { return this.tables?.readings.filter((r) => !r.unseen) ?? []; }
  get switches(): Way["switches"] { const t = this.tables, { link } = this.works; return t && link && { settings: seatTable(t).settings, now: () => link.settings, cannot: () => undefined, choose: (id, option) => link.set({ [id]: option }) }; }
  eye() { return this.chase.eye(); }
  view() { this.chase.view(); }
  zoom(to?: number) { const car = this.works.car(this.machine); return car && this.chase.zoom(car, to); }
  leave() { const { link } = this.works; if (link?.seat === this.machine) link.leave(); }
  async begin(world: World) {
    const { works } = this, link = works.join(), until = Date.now() + WAITS, [east, north] = works.spot; while (!link?.whole) { if (!link || Date.now() > until) throw new Error(`${link?.trouble || `The machines of this ${works.called} do not answer.`} You can still walk, drive and fly here.`); await new Promise((r) => setTimeout(r, 50)); }
    await link.sit(this.machine); works.step(world, 0, { east, north, turn: 0 }); while (!works.car(this.machine) && Date.now() < until) await new Promise((r) => setTimeout(r, 50)); if (!works.car(this.machine)) throw new Error("The machine cannot be shown now."); this.chase = new Chase(!this.tables, BESIDE_IT, AWAY, DOWN); works.step(world, 0, { east, north, turn: 0 }); this.stand();
  }
  private stand() { const m = this.works.now[this.machine]; if (!m) return; const [east, north] = this.works.grid(m.at.x, m.at.y); this.at = { east, north, turn: Math.PI / 2 - this.works.heading(m.at.yaw) }; }
  step(world: World, dt: number, h: Hands): Look {
    const { link, now } = this.works, m = now[this.machine], { "camera-round": _round, "camera-up": _up, ...levers } = h.at; if (this.tables) link!.steer(levers); this.stand();
    const by = m?.by, note = !link?.joined ? link?.trouble || `The line to this ${this.works.called} is lost. Trying again …` : this.tables ? link.note?.text ?? "" : by ? `${by} drives it. You are looking on.` : link.why;
    const says = Object.fromEntries(this.readings.map((r) => [r.id, known(r, link?.readings[r.id] ?? 0)]));
    return { ...this.chase.step(world, dt, this.works.car(this.machine)!, this.works.heading(m?.at.yaw ?? 0), { ...h, at: {} }), note, says };
  }
}
