// The boxes a ship carries, each the component of the library that it is, drawn so that hundreds cost little. A box is drawn as finely as it can be seen: the full
// model near the eye, its lighter version further off, and from there on a plain box of twelve triangles. One that stands in the middle of the stow, others on both sides and
// one above, shows only its two ends, and only those are drawn of it. Every kind is one instanced mesh for each material, so that the count of boxes costs no draw calls,
// and which box is drawn how is only told apart again when the eye has gone some way. All throw their shadow as plain boxes.
// `boxOf` loads the box a ship's release names (`carries`, from the component.toml of its asset). Whoever shows the ship puts `root` into the ship's model, where x is ahead, y up and z to starboard (glTF's axes), and calls `look` with the eye for each picture.
import * as THREE from "three"; import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"; import type { Aboard } from "../../shared/simulation.ts";

/** m from the eye to a box: up to here the full model, and up to here the lighter one. m the eye goes before it is told apart again. */
export const FINE = 24, LIGHT = 130, STRIDE = 1.5;
/** m: how much of a box's length at each end is drawn of one that shows only its ends. A plain box stands so far inside the real one's outline, and its shadow so far that no wall lies in its own shadow. */
const END = .5, WITHIN = .02, SHADE = .12;
/** A corrugated wall takes less light than a flat one: a plain box is so much darker, or it would light up as it takes the other's place. */ const RIBBED = .86;

type Shape = readonly { shape: THREE.BufferGeometry; look: THREE.Material; painted: boolean }[];
interface Kind { whole: Shape; ends: Shape }
/** A container's models as every ship that carries it shares them. */
export interface BoxModel { readonly full: Kind; readonly light: Kind; readonly plain: Kind; readonly shade: THREE.BufferGeometry; readonly size: THREE.Vector3; readonly colours: readonly THREE.Color[] }

/** A model as one mesh for each material, in its own axes; `keep`: which of its triangles, by their corners. */
function melted(root: THREE.Object3D, keep?: (x: number) => boolean): Shape {
  root.updateMatrixWorld(true); const by = new Map<string, { look: THREE.Material; all: THREE.BufferGeometry[] }>(), back = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return; const was = o.geometry as THREE.BufferGeometry, look = o.material as THREE.Material, g = new THREE.BufferGeometry();
    for (const n of ["position", "normal"]) { const a = was.getAttribute(n), flat = new Float32Array(a.count * 3); for (let k = 0; k < a.count; k++) for (let c = 0; c < 3; c++) flat[k * 3 + c] = a.getComponent(k, c); g.setAttribute(n, new THREE.BufferAttribute(flat, 3)); }
    const own = back.clone().multiply(o.matrixWorld), turned = own.determinant() < 0; g.applyMatrix4(own); const p = g.getAttribute("position"), from = was.index?.array ?? Array.from({ length: p.count }, (_, k) => k), ix: number[] = [];
    for (let k = 0; k < from.length; k += 3) { const [a, b, c] = turned ? [from[k + 1]!, from[k]!, from[k + 2]!] : [from[k]!, from[k + 1]!, from[k + 2]!]; if (!keep || [a, b, c].every((i) => keep(p.getX(i)))) ix.push(a, b, c); }
    if (!ix.length) return; g.setIndex(ix); let to = by.get(look.name); if (!to) by.set(look.name, to = { look, all: [] }); to.all.push(g);
  });
  return [...by.values()].map(({ look, all }) => { const shape = mergeGeometries(all); for (const g of all) g.dispose(); if (!shape) throw new Error("a box's meshes of one material do not go together"); return { shape, look, painted: /^paint(_|$)/.test(look.name) }; });
}
const block = (x: number, y: number, z: number, less: number) => new THREE.BoxGeometry(x - 2 * less, y - 2 * less, z - 2 * less).translate(0, y / 2, 0);

/** The box from its two models as the library built them, and the colours it is painted in. */
export function boxModel(full: THREE.Object3D, light: THREE.Object3D, colours: readonly string[]): BoxModel {
  const size = new THREE.Box3().setFromObject(light).getSize(new THREE.Vector3()), end = (x: number) => Math.abs(x) > size.x / 2 - END, kind = (o: THREE.Object3D): Kind => ({ whole: melted(o), ends: melted(o, end) });
  const flat = block(size.x, size.y, size.z, WITHIN), look = new THREE.MeshStandardMaterial({ color: new THREE.Color(RIBBED, RIBBED, RIBBED), roughness: .8, metalness: 0 }), ends = flat.clone(); ends.setIndex([...flat.index!.array].slice(0, 12));      // three's box begins with its two ends
  return { full: kind(full), light: kind(light), plain: { whole: [{ shape: flat, look, painted: true }], ends: [{ shape: ends, look, painted: true }] }, shade: block(size.x, size.y, size.z, SHADE), size, colours: colours.map((c) => new THREE.Color(c)) };
}
const LEVELS = ["full", "light", "plain"] as const;

export class Cargo {
  readonly root = new THREE.Group(); private boxes: Aboard = []; private places = new Float32Array(0); private inner: boolean[] = []; private drawn: { level: number; ends: boolean; painted: boolean; o: THREE.InstancedMesh }[] = []; private shade?: THREE.InstancedMesh; private seen?: THREE.Vector3; private level = new Uint8Array(0); private lit: number[] = []; private hue = new THREE.Color();
  /** `node`: the part of the ship its boxes are, for whoever picks them. */
  constructor(private readonly box: BoxModel, readonly node = "") {}
  /** The boxes on board now. The same list again changes nothing. */
  carry(boxes: Aboard) {
    if (boxes === this.boxes) return; this.boxes = boxes; this.clear(); const n = boxes.length, { size } = this.box; this.level = new Uint8Array(n).fill(9); this.inner = []; if (!n) return;
    const has = new Set(boxes.map((b) => `${b.bay}/${b.row}/${b.tier}`)), at = (b: Aboard[number], row: number, tier: number) => has.has(`${b.bay}/${b.row + row}/${b.tier + tier}`); this.inner = boxes.map((b) => at(b, -1, 0) && at(b, 1, 0) && at(b, 0, 1)); this.places = new Float32Array(n * 3); boxes.forEach(({ at: [x, y, z] }, i) => this.places.set([x, z, -y], i * 3));
    const inside = this.inner.filter(Boolean).length, all = new THREE.Box3(); boxes.forEach((_, i) => all.expandByPoint(new THREE.Vector3().fromArray(this.places, i * 3))); all.min.x -= size.x / 2; all.max.x += size.x / 2; all.min.z -= size.z / 2; all.max.z += size.z / 2; all.max.y += size.y; const ball = all.getBoundingSphere(new THREE.Sphere());
    const mesh = (shape: THREE.BufferGeometry, look: THREE.Material, count: number) => { const o = new THREE.InstancedMesh(shape, look, count); o.boundingBox = all; o.boundingSphere = ball; o.userData.roomMember = this.node; o.count = 0; this.root.add(o); return o; };
    LEVELS.forEach((l, level) => { for (const ends of [false, true]) { const count = ends ? inside : n - inside; if (count) for (const { shape, look, painted } of this.box[l][ends ? "ends" : "whole"]) { const o = mesh(shape, look, count); o.receiveShadow = true; if (painted) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3); this.drawn.push({ level, ends, painted, o }); } } });
    // the shadow of them all: seen by the lamps alone
    const s = this.shade = mesh(this.box.shade, SHADOW, n), m = new THREE.Matrix4(); s.count = n; s.castShadow = true; s.raycast = () => {}; boxes.forEach((_, i) => s.setMatrixAt(i, m.makeTranslation(this.places[i * 3]!, this.places[i * 3 + 1]!, this.places[i * 3 + 2]!)));
  }
  /** How it is drawn from an eye in the scene. Returns whether anything has changed. */
  look(eye: THREE.Vector3): boolean {
    const n = this.boxes.length; if (!n) return false; const e = this.root.worldToLocal(eye.clone()); if (this.seen && this.seen.distanceToSquared(e) < STRIDE * STRIDE) return false; const first = !this.seen; (this.seen ??= new THREE.Vector3()).copy(e);
    const { size, colours } = this.box, p = this.places; let changed = first;
    for (let i = 0; i < n; i++) { const x = Math.max(0, Math.abs(e.x - p[i * 3]!) - size.x / 2), y = Math.max(0, p[i * 3 + 1]! - e.y, e.y - p[i * 3 + 1]! - size.y), z = Math.max(0, Math.abs(e.z - p[i * 3 + 2]!) - size.z / 2), d = Math.sqrt(x * x + y * y + z * z), was = this.level[i]!;
      // one goes back to the finer only a tenth nearer, so that nothing changes to and fro at the edge
      const to = d < FINE * (was > 0 && was < 9 ? .9 : 1) ? 0 : d < LIGHT * (was > 1 && was < 9 ? .9 : 1) ? 1 : 2; if (to !== was) { this.level[i] = to; changed = true; } }
    if (!changed) return false; const m = new THREE.Matrix4(), tone = new THREE.Color();
    for (const { level, ends, painted, o } of this.drawn) { let k = 0; for (let i = 0; i < n; i++) if (this.level[i] === level && this.inner[i] === ends) { o.setMatrixAt(k, m.makeTranslation(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!)); if (painted) { tone.copy(colours[this.boxes[i]!.colour % colours.length]!); if (this.lit[i]) tone.lerp(this.hue, this.lit[i]!); o.setColorAt(k, tone); } k++; } o.count = k; o.visible = k > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
    return true;
  }
  /** Lights boxes up: how much of this colour each takes, 0 to 1. */
  light(of: (b: Aboard[number]) => number, hue: THREE.Color) { const now = this.boxes.map(of); if (now.every((k, i) => k === (this.lit[i] ?? 0))) return; this.lit = now; this.hue = hue; delete this.seen; }
  /** What is drawn now: boxes at each level, and the triangles and draw calls of them all. */
  get cost() { const at = [0, 0, 0]; for (const l of this.level) if (l < 3) at[l]!++; const on = [...this.drawn.map(({ o }) => o), ...(this.shade ? [this.shade] : [])].filter((o) => o.count); return { full: at[0]!, light: at[1]!, plain: at[2]!, ends: this.inner.filter(Boolean).length, draws: on.length, triangles: on.reduce((a, o) => a + o.count * o.geometry.index!.count / 3, 0) }; }
  /** Its meshes go; the box's own shapes and materials stay, for the next that carries it. */
  private clear() { for (const o of [...this.root.children] as THREE.InstancedMesh[]) { o.removeFromParent(); o.dispose(); } this.drawn = []; delete this.shade; delete this.seen; }
  dispose() { this.clear(); this.boxes = []; }
}
/** Draws nothing, and throws a shadow. */
const SHADOW = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/** What is read of a release here (shared/room.ts RoomRelease). */
interface Release { id: string; asset: string; modelUrl: string; lightUrl?: string; carried?: { carries?: string } }
const had = new Map<string, Promise<BoxModel>>();
/** The box this ship carries, loaded once for all ships; nothing for one that carries none. */
export function boxOf(ship: Release, releases: readonly Release[]): Promise<BoxModel> | undefined {
  const name = ship.carried?.carries; if (!name) return undefined; const r = releases.find((x) => x.asset === name); if (!r?.lightUrl) return Promise.reject(new Error(`the library has no ${name} with a lighter version`));
  let b = had.get(r.id); if (!b) { const load = (url: string) => new GLTFLoader().loadAsync(url).then((x) => x.scene); had.set(r.id, b = Promise.all([load(r.modelUrl), load(r.lightUrl), fetch(`/components/${encodeURIComponent(name)}.json`).then((x) => x.json() as Promise<{ facts: { name: string; value?: unknown }[] }>)]).then(([full, light, card]) => { const colours = card.facts.find((f) => f.name === "colours")?.value; if (!Array.isArray(colours) || !colours.length) throw new Error(`${name} states no colours`); return boxModel(full, light, colours as string[]); })); b.catch(() => had.delete(r.id)); }
  return b;
}

/** A full deck as the ship's own model has it, from its description: the numbers of params/cargo.toml. */
export function fullDeck(parameters: Readonly<Record<string, { value: unknown } | undefined>>): Aboard {
  const length = parameters["hull.length"]?.value as number;
  const get = <T>(k: string) => { const v = parameters[`cargo.${k}`]?.value; if (v === undefined) throw new Error(`the ship's description has no cargo.${k}`); return v as T; }, [long, wide, high] = get<number[]>("box"), pitch = wide! + get<number>("gap"), pattern = get<number[]>("pattern"), [a, b, c] = get<number[]>("turn"), tiers = get<number[]>("full"), out: Aboard[number][] = [];
  get<number[][]>("bays").forEach(([s, base, rows, fewer], bay) => { for (let row = 0; row < rows!; row++) for (let tier = 0; tier < tiers[bay]! - (row === 0 || row === rows! - 1 ? fewer! : 0); tier++) out.push({ at: [s! + long! / 2 - length / 2, (row - (rows! - 1) / 2) * pitch, base! + tier * high!], bay, row, tier, colour: pattern[(bay * a! + row * b! + tier * c!) % pattern.length]! }); });
  return out;
}
/** Which of the two parts of the ship's own model a box belongs to: the tiers of a half-full deck, or those a full one adds. */
export const partOf = (parameters: Readonly<Record<string, { value: unknown } | undefined>>) => { const part = parameters["cargo.part"]!.value as number[]; return (b: Aboard[number]) => b.tier < part[b.bay]! ? "C_boxes_lower" : "C_boxes_upper"; };
/** What a viewer hides of a ship whose boxes are drawn here: the plain ones of its own model. */
export const PLAIN = /^C_boxes_/;
/** The plain boxes out of a ship's own model, to make room for the real ones. */
export function cleared(model: THREE.Object3D) { const plain: THREE.Object3D[] = []; model.traverse((o) => { if (PLAIN.test((o.userData.id as string | undefined) ?? o.name)) plain.push(o); }); for (const o of plain) o.removeFromParent(); }
/** The same as `boxOf` for who goes on without: a box that does not come is said, and the ship keeps its plain ones. */
export const boxOr = (ship: Release, releases: readonly Release[]) => boxOf(ship, releases)?.catch((e: Error) => { console.warn(`The boxes of ${ship.asset} are drawn plainly: ${e.message}`); return undefined; });
