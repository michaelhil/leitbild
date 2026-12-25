// The crushing plant of a quarry as it is drawn (`plant` of its `works`, ./register.ts): belts, machines, huts and boulders. A vehicle stops before it (./drive.ts); the exercise there knows nothing of it.
// A belt is the library's conveyor at a length, slope and foot of its own: its pieces are taken out of its model once, and every belt sets copies of them (shared/copies.ts), so that
// all belts together are one drawing a piece. Near the eye they are the full pieces, farther off those of its light version. Stone goes along the belts that run.
import * as THREE from "three"; import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { pieceOf, undone, type Copies, type Layout } from "../../shared/copies.ts"; import { LAYOUTS } from "../../simulations/layouts/index.ts"; import { matMul, type Mat4 } from "../../shared/math.ts"; import { DRAWN, gives, Heap, type Thing } from "./plant-machines.ts";

type P2 = readonly [number, number]; type P3 = readonly [number, number, number];
/** From where stone gets on to where it falls off, in the place's own frame (the middle of the belt); `bend`: at which end it goes on as another without a drum;
 *  `fed`: the machine or house a chute brings the stone from; `into`: the belt or thing it falls into, else it falls on a heap. */
export interface Belt { id: string; from: P3; to: P3; bend?: "from" | "to" | "both"; covered?: true; empty?: true; fed?: string; into?: string }
export interface PlantFile { belts: readonly Belt[]; things: readonly Thing[] }

/** m from the eye: nearer, a belt is drawn with the full pieces; it keeps them a tenth farther, so that it does not change to and fro. From here on nothing thinner than `THIN` m is drawn. */ const FULL = 45, THIN = .2;
/** m from the eye within which the stone is seen to move. */ const SEEN = 300;
/** Which model is drawn as a belt; how wide its belts are here, m, and how fast they run, m/s. */ const CONVEYOR = "belt-conveyor", WIDE = .8, PACE = 1.6;

/** Where stone gets into a belt's hopper, at its rim, and where it falls out of the hood at its head (the conveyor's `feed.funnel` and `hood.side`). */
export const hopper = (b: Belt): P3 => past(b, b.from, .9, .9), falls = (b: Belt): P3 => past(b, b.to, .55, -.72);
const past = (b: Belt, [x, y, z]: P3, on: number, up: number): P3 => { const dx = b.to[0] - b.from[0], dy = b.to[1] - b.from[1], flat = Math.hypot(dx, dy); return [x + dx / flat * on, y + dy / flat * on, z + up]; };
/** The settings of one belt, and where its model stands: on the ground under where it begins. `ground`: how high it lies at a point of the place. */
export function laid(b: Belt, ground: (x: number, y: number) => number) {
  const [x, y, z] = b.from, dx = b.to[0] - x, dy = b.to[1] - y, dz = b.to[2] - z, flat = Math.hypot(dx, dy), low = ground(x, y), [cx, cy] = [dx / flat, dy / flat];
  const at = { J_length: Math.hypot(flat, dz), J_slope: Math.atan2(dz, flat), J_belt_width: WIDE, J_foot_height: z - low, J_cover: b.covered ? 1 : 0, J_stone_load: b.empty ? 0 : 1, tail: b.bend === "from" || b.bend === "both" ? 0 : 1, head: b.bend === "to" || b.bend === "both" ? 0 : 1 };
  return { at, stands: [cx, -cy, 0, x, cy, cx, 0, y, 0, 0, 1, low, 0, 0, 0, 1] as Mat4, under: (s: number) => ground(x + cx * s, y + cy * s) - low };
}

interface Release { asset: string; modelUrl: string; lightUrl?: string; manifestUrl: string }
interface Told { parameters: Record<string, { value: unknown }>; joints: { id: string; neutral: number }[] }
/** One piece of the model in one material, and the drawing that holds its copies. */ interface Piece { node: string; full: boolean; mesh: THREE.InstancedMesh; geometry: THREE.BufferGeometry; thin: boolean }
/** One belt as it stands. */ interface Standing { belt: Belt; copies: Record<string, THREE.Matrix4[]>; near: boolean; a: THREE.Vector3; b: THREE.Vector3; /** Along it, m. */ way: THREE.Vector3; pitch: number }

/** m between two points of what a vehicle stops before: no vehicle is so narrow that it fits between them. m over the ground: what hangs higher is driven under. */ const APART = 1.4, UNDER = 3.2;
/** Points round a box. */
const round = ({ at: [x, y], yaw, size: [long, wide] }: Pick<Thing, "at" | "yaw" | "size">): P2[] => { const out: P2[] = [], c = Math.cos(yaw), s = Math.sin(yaw), put = (u: number, v: number) => out.push([x + u * c - v * s, y + u * s + v * c]), [a, b] = [long / 2, wide / 2], [n, m] = [Math.ceil(long / APART), Math.ceil(wide / APART)]; for (let i = 0; i <= n; i++) for (const e of [-b, b]) put(-a + long * i / n, e); for (let i = 1; i < m; i++) for (const e of [-a, a]) put(e, -b + wide * i / m); return out; };
/** Where a belt is in a vehicle's way: along it wherever it hangs low, and at its trestles. */
export const inWay = (b: Belt, ground: (x: number, y: number) => number, trestles: readonly P2[]): P2[] => { const [x, y, z] = b.from, [dx, dy, dz] = [b.to[0] - x, b.to[1] - y, b.to[2] - z], n = Math.ceil(Math.hypot(dx, dy) / APART); return [...Array.from({ length: n + 1 }, (_, i): P3 => [x + dx * i / n, y + dy * i / n, z + dz * i / n]).filter(([x, y, z]) => z - 1 < ground(x, y) + UNDER).map(([x, y]): P2 => [x, y]), ...trestles]; };

export class Plant {
  /** In the place's own frame, Z up. */ readonly root = new THREE.Group(); /** What no vehicle goes through: points round every machine and heap, and of the belts that stand. */ readonly solid: P2[];
  private pieces: Piece[] = []; private layout?: Layout; private size: (key: string) => any = () => 0; private readonly standing: Standing[] = []; private waits: Belt[]; private gone = 0; private late = 0; private stones: { full: boolean; mesh: THREE.InstancedMesh; of: Standing[] }[] = []; private readonly eye = new THREE.Vector3();
  /** `compile`: makes the programs of what it is given beside the page, and says when they are there. */
  constructor(private readonly file: PlantFile, private readonly compile: (o: THREE.Object3D) => Promise<unknown>) { this.root.rotation.x = -Math.PI / 2; this.root.visible = false; this.waits = [...file.belts]; this.solid = file.things.flatMap(round); }
  /** Fetches its models and shows it all once it can be drawn without a stop; the first time only. */
  async load() {
    this.root.add(plain(this.file));
    const answer = await fetch("/api/catalog"); if (!answer.ok) throw new Error("the library answered " + answer.status);
    const { releases = [] } = await answer.json() as { releases?: Release[] }, r = releases.find((x) => x.asset === CONVEYOR); if (!r?.lightUrl) throw new Error("the library has no " + CONVEYOR + " with a light version");
    const load = (url: string) => new GLTFLoader().loadAsync(url).then((x) => x.scene), [told, full, light, { layout }] = await Promise.all([fetch(r.manifestUrl).then((x) => x.json() as Promise<Told>), load(r.modelUrl), load(r.lightUrl), LAYOUTS[CONVEYOR]!.load()]);
    this.size = (key) => told.parameters[key]!.value; const { settings } = LAYOUTS[CONVEYOR]!, first = layout(Object.fromEntries(told.joints.filter((j) => j.id in settings).map((j) => [j.id, j.neutral])), this.size);
    this.pieces = [...taken(full, first, true), ...taken(light, first, false)]; for (const p of this.pieces) this.root.add(p.mesh); await this.compile(this.root); this.layout = layout; this.root.visible = true;
  }
  /** One picture. `eye`: where it is seen from, in the place's own frame; `ground`: how high the ground lies there, nothing where none has come yet. Whether something is drawn otherwise than before (its shadow too). */
  step(dt: number, eye: P3, ground: (x: number, y: number) => number | undefined): boolean {
    if (!this.layout) return false; this.eye.set(...eye); let anew = false;
    if (this.waits.length && (this.late -= dt) <= 0) {
      this.late = .5; const [now, later]: [Belt[], Belt[]] = [[], []]; for (const b of this.waits) ([b.from, b.to].every(([x, y]) => ground(x, y) !== undefined) ? now : later).push(b); this.waits = later;
      for (const b of now) { this.standing.push(this.stand(b, (x, y) => ground(x, y)!)); anew = true; }
    }
    const to = new THREE.Vector3(), line = new THREE.Line3(); let least = Infinity;
    for (const s of this.standing) { const d = line.set(s.a, s.b).closestPointToPoint(this.eye, true, to).distanceTo(this.eye), near = d < (s.near ? FULL * 1.1 : FULL); if (!s.belt.empty) least = Math.min(least, d); if (near !== s.near) { s.near = near; anew = true; } }
    this.gone += PACE * dt; if (anew) this.fill(); else if (least < SEEN && dt > 0) for (const s of this.stones) this.slide(s);
    return anew;
  }
  private stand(belt: Belt, ground: (x: number, y: number) => number): Standing {
    const { at, stands, under } = laid(belt, ground), out = this.layout!(at, this.size, under), copies = Object.fromEntries(Object.entries(out).map(([node, rows]) => [node, rows.map((m) => new THREE.Matrix4().set(...(matMul(stands, m) as Parameters<THREE.Matrix4["set"]>)))]));
    this.solid.push(...inWay(belt, ground, (copies.C_trestles ?? []).map(({ elements: e }): P2 => [e[12]!, e[13]!])));
    const a = new THREE.Vector3(...belt.from), b = new THREE.Vector3(...belt.to), way = b.clone().sub(a).normalize(), [one, two] = copies.C_stone ?? []; return { belt, copies, near: false, a, b, way, pitch: one && two ? Math.hypot(two.elements[12]! - one.elements[12]!, two.elements[13]! - one.elements[13]!, two.elements[14]! - one.elements[14]!) : 1 };
  }
  /** Every drawing gets the copies of the belts that are near, or of those that are not. */
  private fill() {
    this.stones = [];
    for (const p of this.pieces) {
      const of = this.standing.filter((s) => s.near === p.full), all = p.thin && !p.full ? [] : of.flatMap((s) => s.copies[p.node] ?? []);
      if (p.mesh.instanceMatrix.count < all.length) { const old = p.mesh; p.mesh = drawing(p.geometry, old.material as THREE.Material, Math.ceil(all.length * 1.3)); old.removeFromParent(); old.dispose(); this.root.add(p.mesh); }
      all.forEach((m, i) => p.mesh.setMatrixAt(i, m)); p.mesh.count = all.length; p.mesh.visible = all.length > 0; p.mesh.instanceMatrix.needsUpdate = true; if (all.length) p.mesh.computeBoundingSphere();
      if (p.node === "C_stone") { const s = { full: p.full, mesh: p.mesh, of }; this.stones.push(s); this.slide(s); }
    }
  }
  /** The stone as far on as the belts have gone; a piece that has come to the next one's place begins again at its own. */
  private slide({ mesh, of }: Plant["stones"][number]) {
    const a = mesh.instanceMatrix.array as Float32Array; let i = 0;
    for (const s of of) { const on = this.gone % s.pitch; for (const { elements: e } of s.copies.C_stone ?? []) { a[i * 16 + 12] = e[12]! + s.way.x * on; a[i * 16 + 13] = e[13]! + s.way.y * on; a[i * 16 + 14] = e[14]! + s.way.z * on; i++; } }
    mesh.instanceMatrix.needsUpdate = true;
  }
}
/** Machines, huts and boulders in one drawing, with the chutes from machine to belt. */
function plain({ things, belts }: PlantFile): THREE.Mesh {
  const o = new Heap(); for (const [n, t] of things.entries()) DRAWN[t.is]!(o.at(t.at[0], t.at[1], t.low, t.yaw), t.size, n); o.at(0, 0, 0, 0);
  for (const b of belts) { const t = things.find((t) => t.id === b.fed); if (t && t.is !== "crusher") { const to = hopper(b); o.chute(gives(t, to), to); } } return o.mesh();
}
const drawing = (g: THREE.BufferGeometry, m: THREE.Material, room: number) => { const t = new THREE.InstancedMesh(g, m, room); t.count = 0; t.visible = false; t.castShadow = t.receiveShadow = true; return t; };
/** The pieces of a model as it is stored, each in its own frame: Z up. */
function taken(model: THREE.Object3D, first: Copies, full: boolean): Piece[] {
  model.updateMatrixWorld(true); const plain = (m: THREE.Matrix4) => m.clone().transpose().toArray() as Mat4, out: Piece[] = []; let root: THREE.Object3D | undefined; model.traverse((o) => { if (!root && o.userData.kind === "component") root = o; });
  const back = root!.matrixWorld.clone().invert();
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return; let up: THREE.Object3D | null = o; while (up && up.userData.kind !== "component") up = up.parent; const node = String(up?.userData.id), places = first[node]; if (!places?.length) return;
    const into = undone(plain(back.clone().multiply(o.matrixWorld))), g = o.geometry as THREE.BufferGeometry, p = pieceOf({ positions: g.attributes.position!.array, normals: g.attributes.normal!.array, indices: g.index!.array }, places.map((m) => matMul(into, m)));
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(p.positions, 3)); geometry.setAttribute("normal", new THREE.Float32BufferAttribute(p.normals, 3)); geometry.setIndex(p.indices); geometry.computeBoundingBox();
    const [, middle] = geometry.boundingBox!.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b) as [number, number, number]; out.push({ node, full, geometry, thin: middle < THIN, mesh: drawing(geometry, o.material as THREE.Material, 1) });
  });
  return out;
}
