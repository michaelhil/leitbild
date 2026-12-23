// A place that several people work in (packages/place), in the country: its machines, what stands there and the loose stone, all as the program that runs it says; and the
// way of sitting in one of its machines, or of looking on. Which machine moves which joints with which reading is on the component's card.
import * as THREE from "three"; import { anchorAt, toGrid, wayToGrid } from "../../packages/ground/anchor.ts"; import type { Link } from "../../packages/place/link.ts"; import type { Shown } from "../../packages/place/messages.ts";
import { known } from "../../packages/bar/words.ts"; import type { Control, Reading } from "../../shared/simulation.ts"; import { Falling } from "../../packages/place/chips.ts"; import type { GroundFile } from "../../packages/place/ground.ts"; import { Crushed, Stone } from "./stone.ts"; import type { C3 } from "./town.ts"; import { vehicle, type Vehicle } from "./vehicle.ts"; import type { Hands, Look, Spot, Way } from "./visit.ts"; import type { World } from "./world.ts";

type Joints = Readonly<Record<string, { by: string; times: number }>>; interface Drawn { car: Vehicle; joints: Joints }
export class Works {
  /** The place's own frame in the scene: x its x, z its -y, heights over its origin. */ private readonly root = new THREE.Group(); private readonly drawn = new Map<string, Drawn>(); private readonly stones = new Map<string, Stone>(); private turn = 0; private anchor?: ReturnType<typeof anchorAt>; private swing = 0;
  /** Where its machines are in this picture. */ now: Readonly<Record<string, Shown>> = {};
  private readonly crushed: Crushed; private readonly stuff: THREE.Material; private readonly falling = new Falling();
  /** Whoever is here may be somebody else. */ readonly free = true;
  /** What it lays over the country's ground. */ readonly ground: Crushed["floor"];
  constructor(readonly link: Link, file: GroundFile) { this.crushed = new Crushed(file); this.stuff = this.crushed.loose(); this.ground = this.crushed.floor; }
  /** A point of the place on the national grid, and a heading there. */
  grid(x: number, y: number): [number, number] { return toGrid(this.anchor!, x, y); }
  heading(yaw: number) { return yaw + this.swing; }
  /** One picture: everything where it is at the moment that is drawn. */
  step(world: World, dt: number) {
    const { link } = this, w = link.whole; if (!w) return; if (link.turn !== this.turn) this.begin(world);
    const [x, z] = world.country.into(this.anchor!.east, this.anchor!.north); this.root.position.set(x, w.earth.up ?? 0, z); this.root.rotation.y = this.swing; this.root.updateMatrixWorld(); this.crushed.put(x, z, this.swing); this.now = link.now(); let moved = false;
    for (const [id, m] of Object.entries(this.now)) { const d = this.drawn.get(id); if (!d) continue; const { at } = m; d.car.pose(Object.fromEntries(Object.entries(d.joints).map(([j, { by, times }]) => [j, (m.shows[by] ?? 0) * times]))); d.car.put([at.x, at.z, -at.y], at.yaw, -at.pitch, at.roll); moved = true; }
    for (const [id, l] of link.lies) { let s = this.stones.get(id); const { on, at } = l.head, holds = on ? this.drawn.get(on.machine)?.car.part(on.node)[0] : this.root; if (!holds) continue; if (!s) { this.stones.set(id, s = new Stone(l, !!on || l.head.long * l.head.cell < 20, this.stuff)); holds.add(s.root); } moved = s.show() || moved; lay(s.root, at, !!on); }
    this.falling.follow(link.falls, dt); if (moved) world.moved = true;
  }
  private begin(world: World) {
    const w = this.link.whole!; this.turn = this.link.turn; this.anchor = anchorAt(w.earth.lon, w.earth.lat); const [e, n] = wayToGrid(this.anchor, 0, 0, 1, 0); this.swing = Math.atan2(n, e); for (const s of this.stones.values()) s.gone(); this.stones.clear(); world.scene.add(this.root); this.root.add(this.falling.mesh);
    for (const [id, asset, at] of [...Object.entries(w.machines).map(([id, m]) => [id, m.asset, m.at] as const), ...w.standing.map((s) => [s.id, s.asset, s.at] as const)]) if (!this.drawn.has(id)) void Promise.all([vehicle(asset), fetch(`/components/${encodeURIComponent(asset)}.json`).then((r) => r.json() as Promise<{ simulation?: { joints?: Joints } }>)]).then(([car, card]) => { if (!car || this.drawn.has(id)) return; car.put([at.x, at.z, -at.y], at.yaw, -at.pitch, at.roll); this.drawn.set(id, { car, joints: card.simulation?.joints ?? {} }); this.root.add(car.root); world.compile(car.root); world.moved = true; });
  }
  car(id: string) { return this.drawn.get(id)?.car; }
}
/** A field as it lies in the place, or in a part of a model, whose own heights go along its z. */
function lay(o: THREE.Object3D, { x, y, z, yaw, pitch, roll }: Shown["at"], part: boolean) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, pitch, yaw, "ZYX")); if (part) { o.position.set(x, y, z); o.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)); } else { o.position.set(x, z, -y); o.quaternion.set(q.x, q.z, -q.y, q.w); }
}

/** From outside: metres away, and how far up, rad; the middle of what is looked at, m above its place. */ const AWAY = 15, UP = .33, MIDDLE = 1.6, /** rad to the side of straight behind */ ASIDE = .5;
export class Operate implements Way {
  readonly road = false; at: Spot = { east: 0, north: 0, turn: 0 }; private look: [number, number] = [0, 0]; private outside: boolean;
  /** `sits`: it takes the seat, if that is free; without it one looks on from outside. */
  constructor(private readonly works: Works, private readonly machine: string, readonly title: string, private readonly sits: boolean) { this.outside = !sits; }
  private get tables() { return this.sits && this.works.link.seat === this.machine ? this.works.link.whole?.machines[this.machine]?.tables : undefined; }
  get controls(): readonly Control[] { return this.tables?.controls ?? []; }
  get readings(): readonly Reading[] { return this.tables?.readings.filter((r) => !r.unseen) ?? []; }
  get switches(): Way["switches"] { const t = this.tables, { link } = this.works; return t && { settings: t.settings, now: () => link.settings, cannot: () => undefined, choose: (id, option) => link.set({ [id]: option }) }; }
  eye = () => ({ label: this.outside ? "From outside" : "The driver's", next: this.outside ? "the driver's" : "from outside", icon: this.outside ? "view-around" as const : "view-cab" as const });
  view() { this.outside = !this.outside; this.look = [0, 0]; }
  leave() { if (this.sits) this.works.link.leave(); }
  async begin(world: World) { const { link } = this.works; while (!link.whole) await new Promise((r) => setTimeout(r, 50)); if (this.sits) await link.sit(this.machine); this.outside = !this.tables; this.look = [0, 0]; this.works.step(world, 0); this.stand(); }
  private stand() { const m = this.works.now[this.machine]; if (!m) return; const [east, north] = this.works.grid(m.at.x, m.at.y); this.at = { east, north, turn: Math.PI / 2 - this.works.heading(m.at.yaw) }; }
  step(world: World, _dt: number, h: Hands): Look {
    const { link, now } = this.works, m = now[this.machine], car = this.works.car(this.machine), c = world.country; if (this.tables) link.steer(h.at); this.stand(); this.look = [this.look[0] + h.look[0], Math.max(-1.2, Math.min(1.2, this.look[1] + h.look[1]))];
    const [x, z] = c.into(this.at.east, this.at.north), y = (link.whole?.earth.up ?? 0) + (m?.at.z ?? 0), yaw = this.works.heading(m?.at.yaw ?? 0), by = m?.by; const note = !link.joined ? "The line to the place is lost. Trying again …" : this.tables ? link.note?.text ?? "" : by ? `${by} drives.` : this.sits ? link.why : "Nobody drives.";
    const says = Object.fromEntries(this.readings.map((r) => [r.id, known(r, link.readings[r.id] ?? 0)])), more = { note, says };
    if (!this.outside && car) { const eye = car.at(car.eye), a = yaw - this.look[0], t = this.look[1] - .16; return { eye, aim: [eye[0] + Math.cos(a) * Math.cos(t) * 30, eye[1] + Math.sin(t) * 30, eye[2] - Math.sin(a) * Math.cos(t) * 30], fov: 62, ...more }; }
    const a = yaw + Math.PI + ASIDE - this.look[0], t = Math.max(-.05, Math.min(1.45, UP - this.look[1])), eye: C3 = [x + Math.cos(a) * Math.cos(t) * AWAY, y + MIDDLE + Math.sin(t) * AWAY, z - Math.sin(a) * Math.cos(t) * AWAY]; eye[1] = Math.max(eye[1], world.ground(eye[0], eye[2], y) + .8); return { eye, aim: [x, y + MIDDLE, z], fov: 50, ...more };
  }
}
