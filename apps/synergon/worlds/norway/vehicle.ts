// The vehicle a visitor drives (./drive.ts) or rides along with (./ride.ts): the release in the server's catalogue whose asset is asked for, else
// the ambulance; drawn as its build made it. All the rest its manifest says (asset contract): its
// frame (metres, Z up, X forward, the origin on the ground under the middle of the rear axle), the eye of the first seat with a head's view
// (the driver's, listed first; of an aircraft without one its camera's), the joints that roll (turned about an axle across it through a whole turn;
// the axle's height is the wheel's radius), the joint the steering signal moves and those it takes along, and its lamps by their signal words.
// Its numbers are its component's facts, from its card (`length`, `top-speed`, `width`), never written here: the engine plays it as long as that, its
// nose at the model's front (coordinator, 18 December). One whose body tips carries a load (./load.ts). A vehicle with a lighter version is drawn by that one from a distance (./lighter.ts); both move. Which lamps are on is said in signal words; any vehicle's groups answer to them.
import * as THREE from "three"; import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { type BoxModel, boxOr, Cargo, cleared, fullDeck } from "../../packages/place/cargo.ts"; import { Load } from "./load.ts"; import { near } from "./lighter.ts"; import { LAMP_ON, shines } from "../../shared/lamps.ts"; import { followed, poseFromRest, withFollowers, type JointKinematics, type JointValue, type Trs } from "../../shared/pose.ts"; import type { Values } from "../../shared/simulation.ts";

interface Joint extends JointKinematics { id: string; origin?: number[]; signal?: string | null; says?: string[] | null; follows?: { joint: string; points: [number, number][] } }
interface Manifest { joints: Joint[]; datums: { id: string; origin: number[]; x_axis?: number[]; view?: { head?: boolean } }[]; components: { id: string; lamp?: string; lit?: string }[]; parameters?: Readonly<Record<string, { value: unknown }>> }
interface Release { id: string; asset: string; roles?: readonly string[]; modelUrl: string; lightUrl?: string; manifestUrl: string; footprint: { min: [number, number]; max: [number, number] }; carried?: { carries?: string } }
type Fact = { name: string; value?: unknown; unit?: string };
interface Card { release?: string; facts: Fact[]; simulation?: { values: Values } }
/** The numbers of a fact with several, each written with its unit ("10.2 m"); none where one is no number in this unit. */
export const severalOf = (value: unknown, unit: string): number[] => { const all = Array.isArray(value) ? value.map((v) => typeof v === "string" && v.endsWith(" " + unit) ? Number(v.slice(0, -unit.length - 1)) : NaN) : []; return all.every(Number.isFinite) ? all : []; };
/** A fact's number in metres or metres a second, from the units the library writes; nothing where it is not one of them. */
const IN: Record<string, number> = { m: 1, cm: .01, mm: .001, "m/s": 1, "km/h": 1 / 3.6 };
const fact = (c: Card, name: string) => { const f = c.facts.find((x) => x.name === name); return typeof f?.value === "number" && IN[f.unit ?? ""] ? f.value * IN[f.unit!]! : undefined; };
type C3 = [number, number, number];

export class Vehicle {
  /** In the scene, its origin where `put` sets it. */ readonly root = new THREE.Group();
  /** m, its facts' */ readonly length: number; /** m/s, its facts', if they give one. */ readonly top?: number; /** m, its facts' body without mirrors, if they give one. */ readonly width?: number; /** m ahead of the origin to the middle of its length, the point the street engine moves. */ readonly mid: number;
  /** m from the rear axle to the steered one. */ readonly wheelbase: number; /** m from its middle line to the middle of a wheel. */ readonly half: number; /** The driver's eye in its own frame. */ readonly eye: C3; /** The eye of the seat that looks back, of one that is driven from both ends. */ readonly back?: C3;
  private readonly joints: Joint[]; private readonly nodes = new Map<string, THREE.Object3D[]>(); private readonly rest = new Map<string, Trs>();
  private readonly wheels: { j: Joint; r: number; turned: number }[] = []; /** An aircraft's rotors and propellers. */ private readonly rotors: Joint[] = []; private spun = 0; private readonly steer?: Joint; private readonly steered: Joint[] = [];
  private readonly lamps = new Map<string, { id: string; mesh: THREE.Mesh; off: THREE.Material; on: THREE.Material }[]>(); private burns = 0; private readonly calm = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  /** What it carries, of one whose body tips: its card's simulation says how. */ readonly load?: Load; /** The boxes on the deck of a ship that carries some. */ private readonly cargo?: Cargo;
  /** Whether it has blue lights to switch on. */ get blue() { return this.lamps.has("blue"); }
  constructor(r: Release, /** What its build says of it. */ readonly manifest: Manifest, model: THREE.Object3D, length: number, top?: number, width?: number, light?: THREE.Object3D, runs?: Values, private readonly facts: readonly Fact[] = [], boxes?: BoxModel) {
    this.root.add(light ? near(model, light, length / 2) : model); if (boxes) { this.cargo = new Cargo(boxes); this.cargo.carry(fullDeck(manifest.parameters!)); this.root.add(this.cargo.root); } const m = manifest; this.joints = m.joints; this.length = length; if (top !== undefined) this.top = top; if (width !== undefined) this.width = width; this.mid = r.footprint.max[0] - length / 2;
    const seat = (m.datums.find((d) => d.view?.head) ?? m.datums.find((d) => d.view))?.origin ?? [this.mid, 0, 1.2]; this.eye = [seat[0]!, seat[1]!, seat[2]!]; const back = m.datums.find((d) => d.view?.head && (d.x_axis?.[0] ?? 1) < -.9)?.origin; if (back) this.back = [back[0]!, back[1]!, back[2]!];
    const lit = new Map(m.components.filter((c) => c.lamp && c.lit).map((c) => [c.id, c]));
    for (const one of light ? [model, light] : [model]) one.traverse((o) => {
      const id = (o.userData.id as string | undefined) ?? o.name; if (id) (this.nodes.get(id) ?? this.nodes.set(id, []).get(id)!).push(o); o.castShadow = o.receiveShadow = true;
      if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return; let up: THREE.Object3D | null = o; while (up && up.userData.kind !== "component") up = up.parent;
      const c = up && lit.get(up.userData.id as string); if (!c) return; const off = o.material as THREE.MeshStandardMaterial, on = off.clone(); on.color.setRGB(0, 0, 0); on.emissive = new THREE.Color(c.lit); on.emissiveIntensity = LAMP_ON;
      (this.lamps.get(c.lamp!) ?? this.lamps.set(c.lamp!, []).get(c.lamp!)!).push({ id: c.id, mesh: o, off, on });
    });
    for (const j of m.joints) { const o = this.nodes.get(j.id)?.[0]; if (o) this.rest.set(j.id, { t: o.position.toArray() as C3, q: o.quaternion.toArray() as [number, number, number, number] }); }
    for (const j of m.joints) if (j.type === "revolute" && j.axis && Math.abs(j.axis[1]!) > .99 && j.upper - j.lower > 6 && (j.origin?.[2] ?? 0) > .1) this.wheels.push({ j, r: j.origin![2]!, turned: 0 });
    for (const j of m.joints) if (j.type === "revolute" && /rotor|propeller/.test(j.id) && j.upper - j.lower > 6) this.rotors.push(j);
    this.steer = m.joints.find((j) => j.signal === "steer"); for (const j of m.joints) if (this.steer && j.follows?.joint === this.steer.id) this.steered.push(j);
    const tip = m.joints.find((j) => j.signal === "tip"); if (tip && runs) this.load = new Load(runs, this.nodes.get(tip.id)!);
    this.wheelbase = this.steered.length ? this.steered.reduce((s, j) => s + Math.abs(j.origin?.[0] ?? 0), 0) / this.steered.length : this.length * .6;
    this.half = this.wheels.length ? this.wheels.reduce((s, w) => s + Math.abs(w.j.origin?.[1] ?? 0), 0) / this.wheels.length : (width ?? 1.8) * .43;
  }
  /** The numbers of one of its component's facts that has several, in this unit (`severalOf`). */ several(name: string, unit: string) { return severalOf(this.facts.find((x) => x.name === name)?.value, unit); }
  /** The number of one of its component's facts, in this unit as the component writes it, or without one. */
  fact(name: string, unit?: string) { const f = this.facts.find((x) => x.name === name); return typeof f?.value === "number" && (f.unit || undefined) === unit ? f.value : undefined; }
  /** Where it stands: its origin in the scene, heading `yaw` (0 along the scene's x, to the left), its nose `pitch` up and leaning `roll` to the right. */
  put(at: C3, yaw: number, pitch: number, roll: number) { this.root.position.set(...at); this.root.rotation.set(roll, yaw, pitch, "YZX"); this.root.updateMatrixWorld(true); }
  /** What it carries is drawn as finely as it can be seen from this eye, in the scene. Returns whether that has changed. */
  look(eye: THREE.Vector3): boolean { return this.cargo?.look(eye) ?? false; }
  /** A point of its own frame in the scene, where it stands now. */
  at(p: C3): C3 { const v = this.root.localToWorld(new THREE.Vector3(p[0], p[2], -p[1])); return [v.x, v.y, v.z]; }
  /** One picture: `ms` its speed, m/s (back under nought), over `dt` s; `wheel` the steered wheels' angle, rad, to the left; the lamps on; how fast its rotors turn, rad/s. What its load says moves too, by the joints' signals. */
  move(dt: number, ms: number, wheel: number, on: ReadonlySet<string>, spin = 0) {
    const values: Record<string, JointValue> = {}; for (const w of this.wheels) { w.turned = (w.turned + ms * dt / w.r * Math.sign(w.j.axis![1]!)) % (2 * Math.PI); values[w.j.id] = w.turned; }
    this.burns += dt; this.spun = (this.spun + spin * dt) % (2 * Math.PI); for (const j of this.rotors) values[j.id] = this.spun;
    if (this.steer && this.steered.length) values[this.steer.id] = this.steerFor(wheel);
    if (this.load) { const says = this.load.moves(dt, ms, wheel); for (const j of this.joints) { const v = j.signal ? says[j.signal] : undefined; if (v !== undefined) values[j.id] = Math.max(j.lower, Math.min(j.upper, v)); } }
    this.pose(values);
    this.light(on);
  }
  /** Its lamps alone, for one whose joints are posed and not moved: those whose signal word is in `on` shine, `dt` s after the last picture. */
  light(on: ReadonlySet<string>, dt = 0) { this.burns += dt; for (const [lamp, parts] of this.lamps) for (const p of parts) p.mesh.material = on.has(lamp) && shines(p.id, lamp, this.burns, this.calm) ? p.on : p.off; }
  /** Its joints where these values say, and those that follow them. */
  pose(values: Readonly<Record<string, JointValue>>) { const all = withFollowers(this.joints, values); for (const j of this.joints) { const v = all[j.id], rest = this.rest.get(j.id); if (v === undefined || !rest) continue; const t = poseFromRest(rest, j, v); for (const o of this.nodes.get(j.id)!) { o.position.set(...t.t); o.quaternion.set(...t.q); } } }
  /** A part of its models by its name, on each of them. */
  part(id: string): readonly THREE.Object3D[] { return this.nodes.get(id) ?? []; }
  /** Out of the scene, with what it tipped. Its shapes stay, for the next of its kind. */
  gone() { this.load?.clear(); this.cargo?.dispose(); this.root.removeFromParent(); }
  /** The steering's value that turns the steered wheels, on the mean, by `angle`: their table read backwards. */
  private steerFor(angle: number) {
    const s = this.steer!, mean = (v: number) => this.steered.reduce((a, j) => a + followed(j.follows!.points, v), 0) / this.steered.length; let lo = s.lower, hi = s.upper;
    if (angle <= mean(lo)) return lo; if (angle >= mean(hi)) return hi; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (mean(m) < angle) lo = m; else hi = m; } return (lo + hi) / 2;
  }
}
type Made = ConstructorParameters<typeof Vehicle>;
/** What each vehicle of the library is made of, fetched once: two of a kind share their shapes and materials. */ const had = new Map<string, Promise<Made | undefined>>();
/** What is driven, and what is shown for a vehicle the library does not have. */ const USUAL = "emergency-ambulance";
/** What a visitor can choose to drive: every road vehicle of the server's library, the usual one first; none where there is no library. */
export async function choices(): Promise<{ asset: string; label: string }[]> {
  try { const c = await (await fetch("/api/catalog")).json() as { releases?: (Release & { label: string })[] }; return (c.releases ?? []).filter((r) => r.roles?.includes("road-vehicle")).map(({ asset, label }) => ({ asset, label })).sort((a, b) => Number(b.asset === USUAL) - Number(a.asset === USUAL)); } catch { return []; }
}
/** The vehicle of the server's library with this name, or (`usual`) else the usual one, with its card; nothing where neither is there, or its facts give no length. */
export async function vehicle(asset: string = USUAL, usual = true): Promise<Vehicle | undefined> {
  const key = usual ? asset : asset + " alone"; let made = had.get(key); if (!made) had.set(key, made = fetched(asset, usual)); const m = await made; if (!m) { had.delete(key); return undefined; }
  const [r, manifest, model, length, top, width, light, runs, facts, boxes] = m; return new Vehicle(r, manifest, model.clone(), length, top, width, light?.clone(), runs, facts, boxes);
}
async function fetched(asset: string, usual: boolean): Promise<Made | undefined> {
  try {
    const c = await (await fetch("/api/catalog")).json() as { releases?: Release[] }, named = (n: string) => c.releases?.find((x) => x.asset === n), r = named(asset) ?? (usual ? named(USUAL) : undefined); if (!r) return undefined;
    const load = (url: string) => new GLTFLoader().loadAsync(url).then((x) => x.scene), [m, model, light, card, boxes] = await Promise.all([fetch(r.manifestUrl).then((x) => x.json() as Promise<Manifest>), load(r.modelUrl), r.lightUrl ? load(r.lightUrl) : undefined, fetch(`/components/${encodeURIComponent(r.asset)}.json`).then((x) => x.json() as Promise<Card>), boxOr(r, c.releases ?? [])]); if (boxes) for (const o of [model, light]) if (o) cleared(o);
    const length = card.release === r.id ? fact(card, "length") : undefined; return length ? [r, m, model, length, fact(card, "top-speed"), fact(card, "width"), light, card.simulation?.values, card.facts, boxes] : undefined;
  } catch { return undefined; }
}
