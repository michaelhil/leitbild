// A train of the library on a told line (./bodies.ts): one model of several cars, of which each lies on the track by itself, on its own two bogies. What it is made of
// its manifest says: car n is the component `C_car_n`, its bogies' middles are the marks `D_car_n_bogie_front` and `_rear`, on its own frame the one half way between them, and a
// bogie that turns is a joint of a car, about an upright axis; `J_car_n_current_collector` raises a current collector, and the foremost one runs under the wire. Two cars may share a bogie: it is drawn with one of them. Each car is drawn by its lighter version from a distance.
import * as THREE from "three"; import { DeskScreens, type Desk } from "./desk-screen.ts"; import { near } from "./lighter.ts"; import { humsOf, type Hums } from "./line-sound.ts"; import { WIRE } from "./trackway.ts"; import { vehicle, type Vehicle } from "./vehicle.ts";

type C3 = [number, number, number];
/** One car: how far behind the train's front its two bogies stand, m, and what is drawn, its frame half way between them on the rail, ahead along x. */
export interface Car { fore: number; aft: number; root: THREE.Object3D }
/** A bogie: its joint, how far behind the train's front it stands, m, and which car it turns in. */
interface Bogie { joint: string; back: number; car: number }
/** What a train's signals and marks say of it: the cars from the front, without what is drawn, and the bogies. */
export interface Marks { cars: { id: string; mid: number; fore: number; aft: number }[]; bogies: Bogie[] }
interface Lever { id: string; lower: number; upper: number; signal?: string | null; says?: readonly string[] | null }
interface Told { joints: readonly { id: string; type: string; axis?: readonly number[] | null; origin?: readonly number[]; parent?: string }[]; datums: readonly { id: string; origin: readonly number[] }[] }
/** The cars of a manifest, whose train begins `front` m ahead of its origin; none where its parts are no cars. */
export function marks({ joints, datums }: Told, front: number): Marks {
  const at = (id: string) => datums.find((d) => d.id === id)?.origin[0], cars: Marks["cars"] = [];
  for (let n = 1; ; n++) { const a = at(`D_car_${n}_bogie_front`), b = at(`D_car_${n}_bogie_rear`); if (a === undefined || b === undefined) break; cars.push({ id: `C_car_${n}`, mid: (a + b) / 2, fore: front - a, aft: front - b }); }
  return { cars, bogies: joints.flatMap((j) => { const car = cars.findIndex((c) => c.id === j.parent); return car >= 0 && j.type === "revolute" && j.origin && Math.abs(j.axis?.[2] ?? 0) > .99 ? [{ joint: j.id, back: front - j.origin[0]!, car }] : []; }) };
}
/** What the driver's place shows, by its joints' signals: `handle` stands from -1, full brake, to 1, full power, as far as its joint goes either way; `speed` is a needle whose joint says at its end which speed, km/h, it stands at there. */
export function shown(levers: readonly Lever[], handle: number, speed: number): Record<string, number> {
  const all: Record<string, number> = {}, most = (j: Lever) => Number(/^(\d+) km\/h$/.exec(j.says?.[1] ?? "")?.[1]);
  for (const j of levers) { if (j.signal === "handle") all[j.id] = handle < 0 ? -handle * j.lower : handle * j.upper; else if (j.signal === "speed" && most(j)) all[j.id] = j.lower + Math.min(1, Math.abs(speed) * 3.6 / most(j)) * (j.upper - j.lower); }
  return all;
}
/** Where the doors' joints stand, `J_car_n_doors_left` and `_right`; what else moves with a door follows it. */
export const swung = (levers: readonly Lever[], [left, right]: readonly [number, number]): Record<string, number> => Object.fromEntries(levers.flatMap((j) => { const side = /^J_car_\d+_doors_(left|right)$/.exec(j.id)?.[1]; return side ? [[j.id, j.lower + (j.upper - j.lower) * (side === "left" ? left : right)]] : []; }));
/** How far a lever goes until what it raises has come so high, by trying; as far as it goes if that is not enough. */
export function raised({ lower, upper }: Pick<Lever, "lower" | "upper">, high: number, top: (at: number) => number) { if (top(upper) <= high) return upper; let a = lower, b = upper; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (top(m) < high) a = m; else b = m; } return a; }
const HEAD: ReadonlySet<string> = new Set(["head"]);

export class Consist {
  /** Where the driver's handle stands, from -1 to 1. */ handle = 0; /** What stands on the screens of its foremost cab. */ desk?: Desk; /** Its doors on the left and on the right, 0 shut to 1 open; how far behind its front the middle of each lies, m, and s they take. */ readonly open: [left: number, right: number] = [0, 0]; readonly doors: readonly number[]; readonly opens: number; private readonly screens: DeskScreens; private ran = 0; /** The driver's eye in the first car's frame, and the train's length, m. */ readonly eye: C3; readonly length: number; /** What its component says of how its motors sound. */ readonly hums: Hums;
  private constructor(private readonly all: Vehicle, readonly cars: readonly Car[], private readonly bogies: readonly Bogie[], private readonly up: Record<string, number>, ahead: number) { this.eye = [all.eye[0] - ahead, all.eye[1], all.eye[2]]; this.length = all.length; this.doors = all.several("door-places", "m"); this.opens = all.fact("door-time", "s") ?? 3; this.screens = new DeskScreens((id) => all.part(id)); const n = (name: string, unit?: string) => all.fact(name, unit); this.hums = humsOf({ wheel: n("wheel", "m"), ratio: n("gear-ratio"), teeth: n("gear-teeth", "count"), poles: n("motor-poles", "count"), switches: n("switching", "Hz") }); }
  /** The train of this name from the server's library; nothing where that has none, or what it has is no train. */
  static async of(name: string): Promise<Consist | undefined> {
    const v = await vehicle(name, false); if (!v) return undefined; const m = marks(v.manifest, v.mid + v.length / 2); if (!m.cars.length) return undefined; v.root.updateMatrixWorld(true);
    const arm = v.manifest.joints.find((j) => /^J_car_\d+_current_collector$/.test(j.id)), box = new THREE.Box3(), up = arm ? { [arm.id]: raised(arm, WIRE, (at) => { v.pose({ [arm.id]: at }); v.root.updateMatrixWorld(true); return box.setFromObject(v.root).max.y; }) } : {};
    return new Consist(v, m.cars.map(({ id, mid, fore, aft }) => { const [full, light] = v.part(id).map((o) => { const g = new THREE.Group(), place = o.matrixWorld.clone(); g.add(o); place.premultiply(new THREE.Matrix4().makeTranslation(-mid, 0, 0)).decompose(o.position, o.quaternion, o.scale); return g; }); return { fore, aft, root: light ? near(full!, light) : full! }; }), m.bogies, up, m.cars[0]!.mid);
  }
  /** One picture: its speed, m/s, its wheels and lamps, the driver's handle and needle, and its bogies along the track: `along` says which way the track looks so far behind the front, `cars` which way each car does; rad, to the left. */
  step(dt: number, speed: number, along: (back: number) => number, cars: readonly number[]) {
    this.ran += dt; this.screens.show(this.desk, this.ran % 1 < .5); this.all.move(dt, speed, 0, HEAD); this.all.pose({ ...this.up, ...shown(this.all.manifest.joints, this.handle, speed), ...swung(this.all.manifest.joints, this.open), ...Object.fromEntries(this.bogies.map((b) => { const turn = along(b.back) - cars[b.car]!; return [b.joint, Math.atan2(Math.sin(turn), Math.cos(turn))]; })) });
  }
}
