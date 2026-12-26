// What stands in the special places (./register.ts): the parts of their files (scene/1, packages/components), each a component of the server's library, drawn as its
// build made it. A part stands on the ground the page draws, or floats on its water, and is posed by its file; one statement can lay a whole block of the same thing.
// Where no square is drawn it stands on the far land (./horizon.ts), so that what is tall enough to be seen from there is a landmark; its size alone says how far that is.
// Only what stands within the first reach is on the way of the first picture (./visit.ts): who stands at a quay would else see bare water, for the ground is dug out where a quay
// stands. Of the rest a place's files are asked for when the eye comes within its reach, a model when a part of it is to be seen, and each part appears when its model has come. A component that the library does not have is not drawn, and that is said.
import * as THREE from "three"; import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"; import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Scene } from "@shared/components"; import { behind, things } from "@shared/components/scene"; import { compose, type Pose } from "@shared/components/place";
import { anchorAt, toGrid, wayToGrid } from "../../packages/ground/anchor.ts"; import { ask } from "../../packages/ground/ask.ts"; import { national } from "../../packages/ground/frame.ts";
import { boxOr, Cargo, cleared, fullDeck, type BoxModel } from "../../packages/place/cargo.ts"; import { LAMP_ON } from "../../shared/lamps.ts"; import { limitViolation, poseFromRest, withFollowers, type Follows, type JointKinematics, type JointValue } from "../../shared/pose.ts";
import { laid, picked, type Block, type Box } from "./blocks.ts"; import type { Country } from "./country.ts"; import { LIGHT_FROM } from "./lighter.ts"; import { edge, PLACES, SEEN, SETS, shows, type Entry, type Register, type SetName } from "./register.ts"; import { settings } from "./settings.ts";

/** m the eye goes before what is near and far is told apart again; m beyond its reach at which a place is let go; m from a part at which its full model is asked for. */ const STRIDE = 2, SLACK = 300, AHEAD = 160;
/** m a deck may lie over the ground or the water under a part that stands on it: a pier's or a quay's edge, not a road bridge's. */ const PIER = 4;
/** m: what is nearer than this and has not stood yet waits for the ground of a square, which is on its way. */ const FROM = 800;
/** From the far land to the ground of a square and back a part moves by no more than this in one picture: radians as the eye sees it (a tenth of a pixel), and metres. */ const EASES = 1e-4, LEAST = .02;
/** ms between two looks at whether the ground under a part has come. */ const LOOKS = 400;

interface Release { id: string; asset: string; roles?: readonly string[]; modelUrl: string; lightUrl?: string; manifestUrl: string; footprint: { min: [number, number]; max: [number, number] }; height?: number; anchor: readonly number[]; carried?: { carries?: string } }
interface Manifest { joints: (JointKinematics & { id: string; follows?: Follows })[]; datums: { id: string; origin: number[]; x_axis: number[] }[]; components: { id: string; lamp?: string; lit?: string }[]; parameters?: Readonly<Record<string, { value: unknown }>> }
/** What is drawn of a model in one pose: one mesh for each of its materials. */ type Shape = readonly { shape: THREE.BufferGeometry; look: THREE.Material; painted: boolean }[];
/** One statement of a file, read. */
export interface Part { id: string; is: string; /** On the national grid, by the frame it is placed by. */ e: number; n: number; /** Rad about the vertical, from the grid's east. */ yaw: number; /** m over what it stands on, or `sea`: over the sea. */ up: number; sea: boolean;
  /** What it stands on is what lies under this point: its own, or that of the part it belongs to, `by`. */ foot: readonly [number, number]; by: string; frame?: string; set: Readonly<Record<string, unknown>> }

/** The parts of a place's file, each where it stands on the national grid. */
export function partsOf(scene: Scene): Part[] {
  const from = scene.place && anchorAt(scene.place.lon, scene.place.lat), out: Part[] = [], tops = new Map<string, Part>();
  const { parts } = things(scene); for (const [id, p] of parts) {
    if (p.is === undefined || !p.pose) continue; const { is, set } = behind(scene, { is: p.is, set: p.part.set as never }), on = p.ground === undefined ? undefined : parts.get(p.ground)!.earth!;
    const pose: Pose = on ? compose({ pos: [0, 0, 0], turn: on.turn ?? 0 }, p.pose) : p.pose, at = on ? anchorAt(on.lon, on.lat) : from; if (!at) throw new Error(`${scene.id}: ${id} is placed by metres, and the file says no place they are counted from`);
    const [e, n] = toGrid(at, pose.pos[0], pose.pos[1]), a = pose.turn * Math.PI / 180, [de, dn] = wayToGrid(at, pose.pos[0], pose.pos[1], Math.cos(a), Math.sin(a)), top = p.parent === undefined ? undefined : tops.get(p.path[0]!);
    const one: Part = { id, is, e, n, yaw: Math.atan2(dn, de), up: pose.pos[2] + (on?.up ?? 0), sea: on?.up !== undefined, foot: top?.foot ?? [e, n], by: top?.id ?? id, ...(p.at?.frame && p.at.frame !== "origin" ? { frame: p.at.frame } : {}), set }; if (!top) tops.set(id, one); out.push(one);
  }
  return out;
}

/** Which parts of a place stand: one of a set that is shown stands in place of the part of the same name in the sets before it, with all that belongs to that one. Until its file has come the other stays.
 *  `sails`: the components of the vessels that the page round this one tells of. None of that kind lies at a quay as scenery: it would be a second one in the same berth. */
export function standingNow<T extends { readonly part: Pick<Part, "by" | "is"> }>(parts: ReadonlyMap<SetName, readonly T[] | "coming">, sails: ReadonlySet<string> = new Set()): [T, boolean][] {
  const taken = new Set<string>(), out: [T, boolean][] = []; for (const set of [...SETS].reverse()) { const l = parts.get(set); if (!l || l === "coming") continue; for (const s of l) out.push([s, !taken.has(s.part.by) && !(set === "afloat" && sails.has(s.part.is))]); for (const s of l) taken.add(s.part.by); } return out;
}

/** A model of a component, full or light, in each pose it is asked for; and what the library says of it. */
class Model {
  private readonly raw = new Map<boolean, Promise<THREE.Object3D>>(); private readonly made = new Map<string, Promise<Shape>>(); private said?: Promise<Manifest>;
  private box?: Promise<BoxModel | undefined>;
  constructor(readonly release: Release, private readonly all: readonly Release[] = []) {}
  /** The box it carries, of a ship that carries some. */ private get boxes() { return this.box ??= Promise.resolve(boxOr(this.release, this.all)); }
  /** The boxes on its deck: each ship has its own, drawn from the same shapes. */
  async cargo(): Promise<Cargo | undefined> { const box = await this.boxes; if (!box) return undefined; const c = new Cargo(box); c.carry(fullDeck((await this.manifest).parameters!)); return c; }
  get manifest() { return this.said ??= json<Manifest>(this.release.manifestUrl); }
  /** Where its frame lies in its own metres, and which way that looks: the point on the floor it is placed by, unless another is named. */
  async frame(name?: string): Promise<{ at: readonly number[]; turn: number }> { if (!name) return { at: this.release.anchor, turn: 0 }; const d = (await this.manifest).datums.find((d) => d.id === name); if (!d) throw new Error(`${this.release.asset} has no frame ${name}`); return { at: d.origin, turn: Math.atan2(d.x_axis[1]!, d.x_axis[0]!) }; }
  /** The same for the same words; what does not pose it or light a lamp is no word of it. */
  shape(light: boolean, set: Part["set"]): Promise<Shape> {
    const lit = Array.isArray(set.lit) ? set.lit as string[] : [], posed = Object.entries(set).filter(([k]) => k.startsWith("J_")), key = JSON.stringify([light, posed, lit]); let m = this.made.get(key); if (!m) this.made.set(key, m = this.make(light, Object.fromEntries(posed) as Record<string, JointValue>, new Set(lit))); return m;
  }
  private async make(light: boolean, joints: Record<string, JointValue>, lit: ReadonlySet<string>) {
    let raw = this.raw.get(light); if (!raw) this.raw.set(light, raw = file(light ? this.release.lightUrl! : this.release.modelUrl).then((b) => new GLTFLoader().parseAsync(b, "")).then((g) => g.scene));
    const [manifest, root] = [await this.manifest, (await raw).clone()], nodes = new Map<string, THREE.Object3D[]>(), burns = new Map(manifest.components.filter((c) => c.lamp && c.lit && lit.has(c.lamp)).map((c) => [c.id, c.lit!]));
    if (await this.boxes) cleared(root);
    root.traverse((o) => { const id = (o.userData.id as string | undefined) ?? o.name; if (id) (nodes.get(id) ?? nodes.set(id, []).get(id)!).push(o); });
    for (const [id, v] of Object.entries(joints)) { const j = manifest.joints.find((j) => j.id === id), why = j ? limitViolation(j, v) : "it has no such joint"; if (why) throw new Error(`${id}: ${why}`); }
    const all = withFollowers(manifest.joints, joints); for (const j of manifest.joints) { const v = all[j.id]; if (v === undefined) continue; for (const o of nodes.get(j.id) ?? []) { const t = poseFromRest({ t: o.position.toArray() as [number, number, number], q: o.quaternion.toArray() as [number, number, number, number] }, j, v); o.position.set(...t.t); o.quaternion.set(...t.q); } }
    return melted(root, (o) => { let up: THREE.Object3D | null = o; while (up && up.userData.kind !== "component") up = up.parent; return up ? burns.get(up.userData.id as string) : undefined; });
  }
}
/** A standing model as one mesh for each material: nothing in it moves any more. `burns`: the colour a mesh shines in, as a part of a lamp that is on. */
function melted(root: THREE.Object3D, burns: (o: THREE.Object3D) => string | undefined): Shape {
  root.updateMatrixWorld(true); const by = new Map<string, { look: THREE.Material; all: THREE.BufferGeometry[] }>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return; const was = o.geometry as THREE.BufferGeometry, look = o.material as THREE.MeshStandardMaterial, g = new THREE.BufferGeometry(), lit = burns(o);
    for (const n of ["position", "normal", "uv", "color"]) { const a = was.getAttribute(n); if (!a) continue; const flat = new Float32Array(a.count * a.itemSize); for (let k = 0; k < a.count; k++) for (let c = 0; c < a.itemSize; c++) flat[k * a.itemSize + c] = a.getComponent(k, c); g.setAttribute(n, new THREE.BufferAttribute(flat, a.itemSize)); }
    const ix = new Uint32Array(was.index?.array ?? Array.from({ length: g.getAttribute("position").count }, (_, k) => k)); if (o.matrixWorld.determinant() < 0) for (let k = 0; k < ix.length; k += 3) { const a = ix[k]!; ix[k] = ix[k + 1]!; ix[k + 1] = a; } g.setIndex(new THREE.BufferAttribute(ix, 1)); g.applyMatrix4(o.matrixWorld);
    const key = `${look.uuid}/${lit ?? ""}/${Object.keys(g.attributes)}`; let to = by.get(key); if (!to) by.set(key, to = { look: lit ? shining(look, lit) : look, all: [] }); to.all.push(g);
  });
  return [...by.values()].map(({ look, all }) => { const shape = mergeGeometries(all); for (const g of all) g.dispose(); if (!shape) throw new Error("a model's meshes of one material do not go together"); return { shape, look, painted: /^paint(_|$)/.test(look.name) }; });
}
const shining = (look: THREE.MeshStandardMaterial, lit: string) => { const m = look.clone(); m.color.setRGB(0, 0, 0); m.emissive = new THREE.Color(lit); m.emissiveIntensity = LAMP_ON; return m; };
const file = async (url: string) => { const { status, bytes } = await ask(url); if (status !== 200) throw new Error(`${url}: answer ${status}`); return bytes.buffer as ArrayBuffer; }, json = async <T>(url: string) => JSON.parse(new TextDecoder().decode(await file(url))) as T;

/** One unit of a part: where its middle stands on the national grid, and over what it stands. */ interface Unit { e: number; n: number; /** m over what is under it. */ up: number; colour?: THREE.Color; /** Of its foot above the sea, while there is ground. */ y?: number; /** Where it is on its way to. */ to?: number; /** Read from the ground of a square, and not from the far land. */ sure?: boolean }
/** A part in the picture: the full and the light model, each as often as units show it now. */
export class Shown {
  readonly root = new THREE.Group(); units: Unit[] = []; /** m, its largest measure; m about its middle that all of it lies in; m from its middle to its edge on the ground, of one unit. */ size = 0; round = 0; half = 0; off?: { at: readonly number[]; turn: number }; model?: Model; floats = false; private readonly drawn: { full?: THREE.InstancedMesh[]; light?: THREE.InstancedMesh[] } = {}; private readonly asked = new Set<boolean>(); private seen?: THREE.Vector3; private high = 0; begun = false; failed = false; private dirty = true; /** Whether what is under it has been asked for yet. */ looked = false; /** The boxes of a ship that carries some; whether they have been asked for; whether the part is out of the picture. */ private cargo?: Cargo; private loads = false; private left = false;
  /** `on`: what it stands on, where it belongs to another part. */ constructor(readonly part: Part, readonly on?: Shown) { this.root.visible = false; }
  /** What it is, once the library has said: its measures, and where each unit of it stands. */
  async begin(model: Model) {
    const { part } = this, { footprint: { min, max }, height = 0, roles } = model.release, block = part.set.block as Block | undefined, colours = part.set.colours as string[] | undefined, box: Box = { min, max, high: height }; this.off = await model.frame(part.frame); this.floats = !!roles?.includes("vessel");
    const s = Math.sin(part.yaw), c = Math.cos(part.yaw), seed = block?.seed ?? 0; this.units = (block ? laid(box, block) : [{ x: 0, y: 0, z: 0, k: 0 }]).map(({ x, y, z, k }) => ({ e: part.e + x * c - y * s, n: part.n + x * s + y * c, up: part.up + z, ...(colours?.length ? { colour: new THREE.Color(block ? picked(colours, seed, k) : colours[0]) } : {}) }));
    if (!this.units.length) throw new Error("not one unit fits into its block"); if (this.units.length > 1 && model.release.carried?.carries) throw new Error("a ship that carries boxes stands by itself, not in a block"); const wide = Math.max(max[0] - min[0], max[1] - min[1]); this.size = block ? Math.max(block.long, block.wide, height * block.tiers) : Math.max(wide, height); this.round = this.size + wide; this.half = wide / 2; this.model = model;
  }
  /** Reads what is under each unit: the ground of a square, or while none is drawn the far land. Where there is neither it does not stand: it would hang in the sky. */
  ground(country: Country, eye: THREE.Vector3) {
    this.looked = true; const { part } = this, floats = (this.on ?? this).floats, own = part.by === part.id && !part.sea, under = (e: number, n: number) => { const [x, z] = country.into(e, n), h = country.height(x, z), sea = country.surface(x, z); return h === undefined ? undefined : floats ? sea ?? h : country.stand(x, z, Math.max(h, sea ?? h) + PIER - 1)!; }, land = (e: number, n: number) => country.horizon?.under(e, n, (this.on ?? this).half, eye); let one: number | undefined, sure = false, read = false;
    for (const u of this.units) { const [x, z] = country.into(u.e, u.n), there = country.height(x, z) !== undefined; if (there && u.sure) continue; if (!there && u.y === undefined && Math.hypot(x - eye.x, z - eye.z) < FROM) continue;
      if (!own && !read) { read = true; one = !there ? undefined : part.sea ? 0 : under(...part.foot); sure = one !== undefined; if (one === undefined && (one = land(...part.foot)) !== undefined && part.sea) one = 0; } const g = !own ? one : there ? under(u.e, u.n) : land(u.e, u.n), y = g === undefined ? undefined : g + u.up; u.sure = there && (own || sure); if (y === undefined || u.y === undefined) { if (y !== u.y) { u.y = y; this.dirty = true; } delete u.to; } else if (Math.abs(y - (u.to ?? u.y)) > .05) u.to = y; }
  }
  get stands() { return this.units.some((u) => u.y !== undefined); }
  /** One picture nearer to the ground it has got, seen from `near` m. */
  ease(near: number) { for (const u of this.units) if (u.to !== undefined) { const d = u.to - u.y!, most = Math.max(near * EASES, LEAST); if (Math.abs(d) <= most) { u.y = u.to; delete u.to; } else u.y! += Math.sign(d) * most; this.dirty = true; } }
  /** m from the eye to what is nearest of it. */
  far(eye: THREE.Vector3, country: Country) { const [x, z] = country.into(this.part.e, this.part.n); return Math.max(0, Math.hypot(x - eye.x, (this.units.find((u) => u.y !== undefined)?.y ?? eye.y) - eye.y, z - eye.z) - this.round); }
  /** Whether everything that is to be seen of it now is there, and at rest. */ get whole() { return this.failed || !this.asked.size && !this.units.some((u) => u.to !== undefined); }
  /** Asks for the models that are to be seen, and puts each unit into the one that fits its distance. Returns whether anything in the picture changed. */
  step(eye: THREE.Vector3, country: Country, near: number, came: (o: THREE.Object3D) => void): boolean {
    const m = this.model!; if (m.release.carried?.carries && !this.loads) { this.loads = true; m.cargo().then((c) => { if (!c || this.left) return; came(c.root); this.cargo = c; this.root.add(c.root); this.dirty = true; }, (e: Error) => console.warn(`${this.part.id} is drawn without its boxes: ${e.message}`)); }
    this.ask(near, came); this.ease(near); if (!this.dirty && this.seen && this.seen.distanceToSquared(eye) < STRIDE * STRIDE) return false; (this.seen ??= new THREE.Vector3()).copy(eye);
    const { full, light } = this.drawn; if (!full && !light) return false; const { part, off } = this, turn = part.yaw - off!.turn, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), back = new THREE.Vector3(off!.at[0]!, off!.at[2]!, -off!.at[1]!).applyQuaternion(q), mat = new THREE.Matrix4(), [X, Z] = country.into(part.e, part.n), count = [0, 0]; let low = Infinity, high = -Infinity;
    for (const u of this.units) {
      if (u.y === undefined) continue; at.set(u.e - part.e, u.y, part.n - u.n); low = Math.min(low, u.y); high = Math.max(high, u.y); const close = !light || !!full && Math.hypot(at.x + X - eye.x, u.y - eye.y, at.z + Z - eye.z) < LIGHT_FROM + m.release.footprint.max[0], to = close ? full! : light!, k = count[close ? 0 : 1]!++;
      mat.compose(at.sub(back), q, one); if (this.cargo) { const { root } = this.cargo; root.position.copy(at); root.quaternion.copy(q); root.updateWorldMatrix(true, false); this.cargo.look(eye); }
      for (const o of to) { o.setMatrixAt(k, mat); if (u.colour && o.instanceColor) o.setColorAt(k, u.colour); }
    }
    const ball = new THREE.Sphere(new THREE.Vector3(0, (low + high) / 2, 0), this.round + (high - low) / 2); [full, light].forEach((all, i) => { for (const o of all ?? []) { o.count = count[i]!; o.visible = o.count > 0; o.boundingSphere = ball; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; } }); this.dirty = false; return true;
  }
  /** Asks for the models that are to be seen from `near` m. */
  ask(near: number, came: (o: THREE.Object3D) => void) { const { lightUrl } = this.model!.release; if (lightUrl) this.want(true, came); if (!lightUrl || near < AHEAD) this.want(false, came); }
  private want(light: boolean, came: (o: THREE.Object3D) => void) {
    const to = light ? "light" : "full"; if (this.drawn[to] || this.failed || this.asked.has(light)) return; this.asked.add(light); const tinted = this.units.some((u) => u.colour);
    this.model!.shape(light, this.part.set).then((shape) => {
      const all = shape.map(({ shape, look, painted }) => { const o = new THREE.InstancedMesh(shape, look, this.units.length); if (tinted && painted) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.units.length * 3).fill(1), 3); o.castShadow = o.receiveShadow = true; o.count = 0; o.visible = false; return o; }), g = new THREE.Group(); g.add(...all); came(g); this.root.add(g); this.drawn[to] = all; this.dirty = true;
    }, (e: Error) => { this.failed = true; console.warn(`${this.part.id} is not drawn: ${e.message}`); }).finally(() => this.asked.delete(light));
  }
  /** Out of the picture; the shapes stay, for the next that shows them. */
  gone() { this.left = true; this.cargo?.dispose(); this.root.removeFromParent(); for (const o of [...this.drawn.full ?? [], ...this.drawn.light ?? []]) o.dispose(); }
}

interface Near { parts: Map<SetName, Shown[] | "coming"> }
/** All the places' standing parts, for one world. */
export class Standing {
  private readonly all: { id: string; entry: Entry; box: readonly [number, number, number, number]; near?: Near }[]; private library?: Promise<Map<string, Model>>; private busy = 0; private looked = 0; private changed = false; private readonly missing = new Set<string>();
  /** `files`: under which address each file of the places is to be had. `compile`: makes the programs of what comes. */
  constructor(private readonly scene: THREE.Scene, private readonly country: Country, private readonly files: { sets?: Readonly<Record<string, string>> }, private readonly compile: (o: THREE.Object3D) => void, places: Register = PLACES) { this.all = Object.entries(places).filter(([, p]) => !p.works).map(([id, entry]) => ({ id, entry, box: edge(entry.outline).box })); }
  /** What the vessels are that somebody else moves (./others.ts): `standingNow`. */ sails: ReadonlySet<string> = new Set();
  /** Everything that is to be seen of the places from here is in the picture. */ get settled() { return !this.busy; }
  /** What stands now, for a look at how it goes and for a place's own test: each part, where, what is under it and how far it is over that. */
  get state() { return this.all.flatMap(({ id, near }) => [...near?.parts ?? []].flatMap(([set, l]) => l === "coming" ? [] : l.map((s) => ({ place: id, set, part: s.part.id, is: s.part.is, units: s.units.length, drawn: s.root.visible, floats: s.floats, failed: s.failed, first: s.units.slice(0, 1).map((u) => { const [x, z] = this.country.into(u.e, u.n); return { e: u.e, n: u.n, y: u.y, ground: this.country.height(x, z), water: this.country.surface(x, z) }; })[0] })))); }
  /** One picture; `waits`: nobody sees anything yet, and only what stands within the first reach is asked for. Returns whether anything in the picture has changed. */
  step(eye: THREE.Vector3, waits: boolean): boolean {
    const [e, n] = this.country.out(eye.x, eye.z), now = performance.now(), look = waits || now - this.looked > LOOKS; if (look) this.looked = now; let busy = 0;
    for (const p of this.all) {
      const [w, s, x, y] = p.box, off = Math.hypot(Math.max(w - e, 0, e - x), Math.max(s - n, 0, n - y)); if (off > (p.near ? p.entry.reach + SLACK : waits ? Math.min(settings.firstReach, p.entry.reach) : p.entry.reach)) { if (p.near) this.leave(p); continue; }
      const near = p.near ??= { parts: new Map() }; for (const [set, name] of Object.entries(p.entry.sets) as [SetName, string][]) { const has = near.parts.get(set); if (shows(p.id, set)) { if (!has) this.open(near, p.entry, set, name); } else if (has && has !== "coming") { for (const s of has) s.gone(); near.parts.delete(set); this.changed = true; } }
      for (const l of near.parts.values()) if (l === "coming") busy++; for (const [s, stands] of standingNow<Shown>(near.parts, this.sails)) if (!stands) { if (s.root.visible) { s.root.visible = false; this.changed = true; } } else if (this.one(s, eye, look, waits)) busy++;
    }
    this.busy = busy; const did = this.changed; this.changed = false; return did;
  }
  /** One part of a place; whether something of it is still to come. */
  private one(s: Shown, eye: THREE.Vector3, look: boolean, waits: boolean): boolean {
    if (s.failed) return false; if (!s.begun) { s.begun = true; void this.begin(s); } if (!s.model || s.on && !s.on.model && !s.on.failed) return true;
    const far = s.far(eye, this.country); if (waits) { if (far > settings.firstReach) return false; s.ask(far, this.compile); /* before its ground stands: both are on their way at once */ } if (far > s.size * SEEN) { if (s.root.visible) { s.root.visible = false; this.changed = true; } return false; }
    if (look || !s.looked) s.ground(this.country, eye); if (!s.stands) { if (s.root.visible) { s.root.visible = false; this.changed = true; } return false; } const [x, z] = this.country.into(s.part.e, s.part.n); s.root.position.set(x, 0, z); if (!s.root.visible) { s.root.visible = true; this.changed = true; } if (s.step(eye, this.country, far, this.compile)) this.changed = true; return !s.whole;
  }
  private leave(p: { near?: Near }) { for (const l of p.near!.parts.values()) if (l !== "coming") for (const s of l) s.gone(); delete p.near; this.changed = true; }
  private open(near: Near, entry: Entry, set: SetName, name: string) {
    near.parts.set(set, "coming"); void json<Scene>(this.files.sets?.[name] ?? `places/${name}`).then((scene) => { if (near.parts.get(set) !== "coming") return; const all: Shown[] = []; for (const p of partsOf(scene)) all.push(new Shown(p, all.find((s) => s.part.id === p.by))); near.parts.set(set, all); for (const s of all) this.scene.add(s.root); }).catch((e: Error) => { near.parts.set(set, []); console.warn(`${entry.name}: ${e.message}`); });
  }
  private async begin(s: Shown) {
    try { const m = (await (this.library ??= json<{ releases?: Release[] }>("/api/catalog").then((c) => { const by = new Map<string, Model>(); for (const r of c.releases ?? []) if (!by.has(r.asset)) by.set(r.asset, new Model(r, c.releases)); return by; }))).get(s.part.is); if (m) return await s.begin(m); s.failed = true; if (!this.missing.has(s.part.is)) { this.missing.add(s.part.is); console.warn(`The library has no component "${s.part.is}": it is not drawn.`); } } catch (e) { s.failed = true; console.warn(`${s.part.id} is not drawn: ${(e as Error).message}`); }
  }
}
