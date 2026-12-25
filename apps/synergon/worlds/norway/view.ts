// The country on the screen, in pieces of 125 m. Each is asked for at the detail its distance calls for, sent to the graphics card mesh by
// mesh, and faded over the one before, shadow and all. Squares come and go around the visitor (./country.ts); all of them share the few
// builders, one piece at a time each, the materials and eight fades at a time, so that a fast flight passes five pieces a second.
import * as THREE from "three"; import { SIDE as KM } from "./facts.ts"; import { hash } from "./region.ts"; import { ACROSS, EDGE, SIDE, type Arrays, type Level, type Square } from "./squares.ts"; import type { Ask } from "./builder.ts"; import { copies } from "./cars.ts"; import { settings } from "./settings.ts";
/** A square in the scene: where its middle lies there, and the maps its ground is painted from. */
export interface Ground { i: number; j: number; /** Which of the builders made it and keeps its plan. */ by: number; mid: THREE.Vector2; wide: THREE.Texture; at: THREE.Vector3; relief: THREE.Texture }
export interface Mats { solid(): THREE.Material; glass(): THREE.Material; decal(): THREE.Material; wire: THREE.Material; /** The ground from afar. */ far(g: Ground): THREE.Material; /** The ground close by: the sheet lawns lie on, or the road a kerb lower. */ near(g: Ground, o: { road: THREE.Texture; cut: THREE.Texture; at: THREE.Vector3; lower: boolean }): THREE.Material; fading(m: THREE.Material, u: { value: number }): THREE.Material; /** Parked cars: the look of their copies, and each body once (./cars.ts). */ car(): THREE.Material; bodies: THREE.BufferGeometry[]; blend(m: THREE.Material, way: 0 | 1): THREE.Material; nearest(m: THREE.Material, holes?: boolean): THREE.Material; grass: THREE.Material; tuft: THREE.BufferGeometry }
const made = new WeakMap<ArrayBufferView, THREE.BufferAttribute | THREE.InterleavedBufferAttribute>(), once = <T extends THREE.BufferAttribute | THREE.InterleavedBufferAttribute>(v: ArrayBufferView, f: () => T): T => { let a = made.get(v); if (!a) made.set(v, a = f()); return a as T; };
/** A shape for the graphics card out of lean arrays (./squares.ts): two shapes that share arrays share them there too. */
export function shapeOf(a: Arrays) {
  const g = new THREE.BufferGeometry(), four = (v: Int8Array | Uint8Array) => once(v, () => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(v, 4), 3, 0, true)); g.setAttribute("position", once(a.pos, () => new THREE.BufferAttribute(a.pos, 3))); g.setAttribute("normal", four(a.nor)); if (a.uv) g.setAttribute("uv", once(a.uv, () => new THREE.BufferAttribute(a.uv!, 2)));
  if (a.col) g.setAttribute("color", a.col instanceof Float32Array ? once(a.col, () => new THREE.BufferAttribute(a.col!, 3)) : four(a.col)); if (a.how) g.setAttribute("how", once(a.how, () => Object.assign(new THREE.BufferAttribute(a.how!, 4), { isFloat16BufferAttribute: true }))); return g.setIndex(new THREE.BufferAttribute(a.idx, 1));
}
const BOX = new THREE.Box3();
/** How soon a patch of land is needed, the least first: what may lie in the picture before everything else, the nearer the sooner. `y`: the eye's height; mountains stand 400 m over it or under. */
export const turnOf = (d: number, frame: THREE.Frustum | undefined, x: number, z: number, side: number, y: number) => { if (frame) { BOX.min.set(x, y - 400, z); BOX.max.set(x + side, y + 400, z + side); if (!frame.intersectsBox(BOX)) return UNSEEN + d; } return d; };
/** From this turn on a patch lies outside the picture. */
export const UNSEEN = 1e5;
/** A piece as drawn at one level. */
interface Shown { level: Level; meshes: THREE.Mesh[]; end: (() => void)[]; /** Lays its own ground maps where its square now lies. */ lay?: () => void }
interface Piece { of: Held; a: number; b: number; now?: Shown; d: number; want: Level }
interface Held { ground: Ground; land: THREE.Material; pieces: Piece[] }
/** One fade under way: its own pair of grains, and the materials that use them. */
interface Slot { half: boolean; live: THREE.Material[]; come: { value: number }; go: { value: number }; mats: Record<string, [THREE.Material, THREE.Material]>; depth: [THREE.Material, THREE.Material]; fade?: { piece: Piece; s: Shown; old: Shown; t: number } }
// The distances of full and middle detail, and how long a fade lasts, are settings (fullAsk, fullDrop, gardenAsk, gardenDrop, fade: ./settings.ts).
export class Pieces {
  private held: Held[] = []; private coming: { piece: Piece; s: Shown; at: number }[] = []; private slots: Slot[]; private shared: Record<string, THREE.Material>; private first: Record<string, THREE.Material[]>; private before = 0; private still = false; private from = new THREE.Vector3(1e9, 0, 0); private frame?: THREE.Frustum; private above = 0;
  /** Which builders are at a piece. */ private readonly busy: boolean[]; /** Nobody sees the picture yet: a piece is shown at once, without a fade. */ unseen = false; made = 0; slowest = 0; /** Pieces still coarser than they should be, well inside their distance, when last looked at. */ late = 0; /** For films and pictures: the time to go by. */ clock?: number; /** Milliseconds a fade lasts. */ last = settings.fade; /** The ground is drawn after what stands on it. */ landLast = true; /** Something it draws has come, gone, moved or faded since the world last looked (./world.ts `draw`: the sun's shadow is drawn anew). */ changed = false;
  /** Told when the first of a piece stands, and when a piece is gone: its middle in the scene. */ onStand?: (x: number, z: number, stands: boolean) => void;
  constructor(private readonly scene: THREE.Scene, private readonly ask: (m: Ask, by: number) => void, private readonly m: Mats, crew: number) {
    this.busy = Array.from({ length: crew }, () => false);
    const f: Record<string, () => THREE.Material> = { solid: m.solid, glass: m.glass, decals: m.decal, cars: m.car }, dark = () => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), pair = (g: () => THREE.Material): [THREE.Material, THREE.Material] => [m.blend(g(), 0), m.blend(g(), 1)];
    this.shared = { ...Object.fromEntries(Object.entries(f).map(([k, g]) => [k, g()])), wires: m.wire }; this.first = Object.fromEntries(Object.entries({ ...f, land: m.solid }).map(([k, g]) => [k, pair(g).map((q) => m.nearest(q))]));
    this.slots = Array.from({ length: 8 }, () => { const come = { value: 0 }, go = { value: -1e-4 }; return { come, go, half: false, live: [], mats: { ...Object.fromEntries(Object.entries(f).map(([k, g]) => [k, pair(g)])), wires: [m.wire, m.wire] }, depth: [m.fading(dark(), come), m.fading(dark(), go)] }; });
  }
  /** The cars' bodies, and a look of their own for whoever draws copies of them besides the pieces (./traffic.ts). */
  cars() { return { bodies: this.m.bodies, look: this.m.car() }; }
  /** Which builders are at a piece. */
  get working(): readonly boolean[] { return this.busy; }
  /** Every kind of material once, and `also` those of the world's own (water), each on a mesh drawn as nothing: the world makes their programs from these
   *  before anything is drawn and takes them out again (./world.ts `compile`), so that no shader is made while somebody is moving. `own`: a square whose ground
   *  has a floor of its own (./works.ts), and so programs of its own. */
  warm(also: THREE.Material[], own?: { i: number; j: number }): THREE.Mesh[] {
    const g = this.geometry({ pos: new Float32Array(9), nor: new Int8Array(12), uv: new Float32Array(6), col: new Uint8Array(12), how: new Uint16Array(12), idx: new Uint16Array([0, 1, 2]) }), t = (f: THREE.PixelFormat, n: number) => Object.assign(new THREE.DataTexture(new Uint16Array(n), 1, 1, f, THREE.HalfFloatType), { needsUpdate: true }); g.setDrawRange(0, 0);
    const road = t(THREE.RGBAFormat, 4), at = new THREE.Vector3(0, 0, 1), o = { road, cut: t(THREE.RedFormat, 1), at }, ground: Ground = { i: 0, j: 0, by: 0, mid: new THREE.Vector2(), wide: road, at, relief: road }, z = this.slots[0]!, { near, far, blend, nearest } = this.m, lands = [ground, ...own ? [{ ...ground, ...own }] : []].flatMap((g) => [far(g), blend(far(g), 0), ...[true, false].flatMap((lower) => [near(g, { ...o, lower }), blend(near(g, { ...o, lower }), 0), nearest(blend(near(g, { ...o, lower }), 0), true)])]);
    const out: THREE.Mesh[] = [], copy = (shape: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.InstancedMesh(shape, m, 1); q.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3); return q; };
    for (const m of [...Object.values(this.shared), ...Object.values(z.mats).flat(), ...Object.values(this.first).flat(), ...lands, ...also]) { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; if (m === z.mats.solid![0]) q.customDepthMaterial = z.depth[0]; out.push(q); }
    for (const m of [this.shared.cars!, ...z.mats.cars!, ...this.first.cars!]) { const q = copy(this.m.bodies[0]!, m); q.castShadow = q.receiveShadow = true; if (m === z.mats.cars![0]) q.customDepthMaterial = z.depth[0]; out.push(q); }   // copies of a body have shaders of their own
    { const q = copy(this.m.tuft, this.m.grass); q.receiveShadow = true; out.push(q); }   // the grass by the kerbs: copies too, casting no shadow
    for (const q of out) { q.frustumCulled = false; q.userData.kind = "warm"; this.scene.add(q); } return out;
  }
  private geometry(a: Arrays) { const g = shapeOf(a); if (a.split) g.userData.split = a.split; return g; }
  /** Shapes with triangles drawn only while the eye is inside a tunnel's tube, or only while it is outside every one (./tunnel.ts). */
  private splits = new Set<THREE.BufferGeometry>(); private inTube = false;
  private range(g: THREE.BufferGeometry) { const { at, when, from = 0 } = g.userData.split as NonNullable<Arrays["split"]>; g.setDrawRange(this.inTube ? from : 0, (when === "inside") === this.inTube ? Infinity : at); }
  /** A mesh sent to the graphics card as nothing is drawn from now on. */
  private whole(o: THREE.Mesh) { if (o instanceof THREE.InstancedMesh) o.count = o.instanceMatrix.count; else if (o.geometry.userData.split) this.range(o.geometry); else o.geometry.setDrawRange(0, Infinity); o.frustumCulled = true; }
  /** Whether the eye is inside a tunnel's tube now. */
  tube(inside: boolean) { if (inside === this.inTube) return; this.inTube = inside; this.changed = true; for (const g of this.splits) this.range(g); }
  add(ground: Ground) { const of: Held = { ground, land: this.m.far(ground), pieces: [] }; of.pieces = Array.from({ length: ACROSS * ACROSS }, (_, k) => ({ of, a: k % ACROSS, b: Math.floor(k / ACROSS), d: 0, want: 0 as Level })); this.held.push(of); this.still = false; }
  remove(i: number, j: number) {
    const k = this.held.findIndex((h) => h.ground.i === i && h.ground.j === j), of = this.held[k]; if (!of) return; this.held.splice(k, 1); this.changed = true;
    for (const z of this.slots) if (z.fade?.piece.of === of) { this.drop(z.fade.old); z.fade = undefined; z.live = []; } this.coming = this.coming.filter((c) => { if (c.piece.of !== of) return true; this.drop(c.s); return false; });
    for (const p of of.pieces) { if (p.now) this.stood(p, false); this.drop(p.now); } of.land.dispose();
  }
  private stood(p: Piece, stands: boolean) { const { mid } = p.of.ground; this.onStand?.(mid.x + EDGE + (p.a + .5) * SIDE, mid.y + EDGE + (p.b + .5) * SIDE, stands); }
  /** The scene's middle has been laid elsewhere: every square's own middle has moved with it. */
  moved() { this.changed = true; this.eye = undefined; for (const h of this.held) for (const p of h.pieces) for (const s of [p.now, ...this.coming.filter((c) => c.piece === p).map((c) => c.s), ...this.slots.filter((z) => z.fade?.piece === p).map((z) => z.fade!.old)]) if (s) { s.lay?.(); for (const o of s.meshes) for (const q of [o, o.userData.first as THREE.Mesh | undefined]) if (q) this.place(q, h.ground, o.userData.down); } this.from.set(1e9, 0, 0); }
  private place(o: THREE.Object3D, g: Ground, down = o.userData.down as number | undefined) { o.matrix.setPosition(g.mid.x, -(down ?? 0), g.mid.y); o.matrixWorldNeedsUpdate = true; }
  /** A piece from a builder. */
  take(q: Square, i: number, j: number, by: number) {
    this.busy[by] = false; this.made++; this.slowest = Math.max(this.slowest, q.ms); const of = this.held.find((h) => h.ground.i === i && h.ground.j === j); if (!of) return; const g = of.ground, s: Shown = { level: q.level, meshes: [], end: [] };
    const put = (geo: THREE.BufferGeometry, plain: THREE.Material, cast: boolean, kind: string, make?: () => THREE.Material, holes = false) => { const o = new THREE.Mesh(geo, plain); geo.computeBoundingSphere(); Object.assign(o, { castShadow: cast, receiveShadow: kind !== "wires", matrixAutoUpdate: false }); o.userData = { plain, kind, make, holes, down: (geo.userData as { down?: number }).down }; o.renderOrder = kind === "wires" ? 3 : kind === "land" && this.landLast ? 1 : 0; this.place(o, g); s.meshes.push(o); s.end.push(() => geo.dispose()); if (geo.userData.split) { this.splits.add(geo); this.range(geo); s.end.push(() => this.splits.delete(geo)); } };   // a shape drawn lower (`down`) has it in its matrix
    let near: { road: THREE.Texture; cut: THREE.Texture; at: THREE.Vector3 } | undefined; if (q.near) { const { road, cut, n, x, z, size } = q.near, map = (d: Uint16Array, f: THREE.PixelFormat) => { const t = Object.assign(new THREE.DataTexture(d as Uint16Array<ArrayBuffer>, n, n, f, THREE.HalfFloatType), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); s.end.push(() => t.dispose()); return t; }; near = { road: map(road, THREE.RGBAFormat), cut: map(cut, THREE.RedFormat), at: new THREE.Vector3(0, 0, size) }; const at = near.at; s.lay = () => { at.x = x + g.mid.x; at.y = z + g.mid.y; }; s.lay(); }
    for (const [k, a] of Object.entries(q.parts)) { if (!a) continue; if (k === "upper" || k === "lower") { const own = { road: near!.road, cut: near!.cut, lower: k === "lower", at: near!.at }, make = () => this.m.near(g, own), plain = make(); s.end.push(() => plain.dispose()); const geo = this.geometry(a); geo.userData.down = a.down; put(geo, plain, false, "land", make, true); } else if (k === "land") put(this.geometry(a), of.land, false, "land", () => this.m.far(g)); else { const kind = k === "trim" ? "solid" : k; put(this.geometry(a), this.shared[kind]!, k === "solid", kind); } }
    if (q.tufts.length) {   // grass by the kerbs and walls
      const n = q.tufts.length / 4, o = new THREE.Object3D(), c = new THREE.Color(), t = new THREE.InstancedMesh(this.m.tuft, this.m.grass, n);
      for (let k = 0; k < n; k++) { const [x, y, z, h] = q.tufts.subarray(k * 4, k * 4 + 4) as unknown as [number, number, number, number], e = Math.round((x + (i + .5) * KM) * 100), no = Math.round(((j + .5) * KM - z) * 100), r = (v: number) => hash(e, no, v); o.position.set(x, y, z); o.rotation.y = r(0) * 6.283; o.scale.set(h * (.9 + .6 * r(1)), h * (.7 + .6 * r(2)), h); o.updateMatrix(); t.setMatrixAt(k, o.matrix); const v = .75 + .5 * r(3); t.setColorAt(k, c.setRGB(v * 1.02, v, v * .8)); }
      t.computeBoundingSphere(); t.receiveShadow = true; t.matrixAutoUpdate = false; this.place(t, g); t.userData = { plain: this.m.grass, kind: "grass" }; s.meshes.push(t); s.end.push(() => t.dispose());
    }
    if (q.cars) for (const t of copies(q.cars, this.m.bodies, this.shared.cars!)) { Object.assign(t, { castShadow: true, receiveShadow: true, matrixAutoUpdate: false }); this.place(t, g); t.userData = { plain: this.shared.cars, kind: "cars" }; s.meshes.push(t); s.end.push(() => t.dispose()); }   // parked cars, as copies of three bodies
    this.coming.push({ piece: of.pieces[q.j * ACROSS + q.i]!, s, at: 0 }); if (this.eye && !this.unseen) this.send(this.eye);   // its builder goes on at once, not after the next picture
  }
  /** Plain, or blending in (0) or out (1); the shadow has its own grain as long as a slot is given. */
  private paint(s: Shown, way?: 0 | 1, slot?: Slot, dark: 0 | 1 = 0) {
    for (const o of s.meshes) { const u = o.userData; u.own?.dispose(); u.own = undefined; this.bare(o); const plain = way === undefined || u.kind === "grass" || u.kind === "wires"; o.renderOrder = u.kind === "wires" ? 3 : !plain ? 2 : u.kind === "land" && this.landLast ? 1 : 0; o.material = plain ? u.plain : u.make ? (u.own = this.m.blend(u.make(), way)) : slot!.mats[u.kind]![way]; o.customDepthMaterial = slot && (u.kind === "solid" || u.kind === "cars") ? slot.depth[dark] : undefined; if (plain) continue;
      slot!.live.push(o.material as THREE.Material); const mat = u.holes ? (u.cut = this.m.nearest(this.m.blend(u.make(), way), true)) : this.first[u.kind]![way]!, p = u.first = o instanceof THREE.InstancedMesh ? Object.assign(new THREE.InstancedMesh(o.geometry, mat, 0), { count: o.instanceMatrix.count, instanceMatrix: o.instanceMatrix, instanceColor: o.instanceColor, boundingSphere: o.boundingSphere }) : new THREE.Mesh(o.geometry, mat); p.matrixAutoUpdate = false; p.matrix.copy(o.matrix); p.matrixWorldNeedsUpdate = true; p.renderOrder = 1; this.scene.add(p); }
  }
  private bare(o: THREE.Object3D) { const u = o.userData; if (u.first) this.scene.remove(u.first); u.cut?.dispose(); u.first = u.cut = undefined; }
  private drop(s?: Shown) { if (!s) return; for (const o of s.meshes) { this.scene.remove(o); this.bare(o); o.userData.own?.dispose(); } for (const f of s.end) f(); }
  /** How far a piece is from the eye, and the detail that calls for. */
  private need(t: Piece, e: THREE.Vector3) {
    const g = t.of.ground, x = g.mid.x + EDGE + t.a * SIDE, z = g.mid.y + EDGE + t.b * SIDE, have = t.now?.level ?? -1; t.d = Math.hypot(Math.max(x - e.x, 0, e.x - x - SIDE), Math.max(z - e.z, 0, e.z - z - SIDE), Math.max(0, this.above - 8)); t.want = t.d < settings.fullAsk || have === 2 && t.d < settings.fullDrop ? 2 : t.d < settings.gardenAsk || have >= 1 && t.d < settings.gardenDrop ? 1 : 0; const turn = turnOf(t.d, this.frame, x, z, SIDE, e.y); /* only what the hands wait for: every other piece is made once, as it stays */ if (have < 0 && this.unseen && turn < UNSEEN && t.d > settings.coarseFirst && t.d < settings.firstReach) t.want = 0; return turn;
  }
  /** Nothing was left to ask for, and the eye has hardly moved since. */
  private idle(e: THREE.Vector3) { return this.still && !this.unseen && this.from.distanceToSquared(e) < 9; }
  /** The turn (`turnOf`) of the next piece a builder has to make: where nothing stands yet, or what stands is coarser than its distance calls for. */
  next(by: number, e: THREE.Vector3) { let least = Infinity; if (this.idle(e)) return least; for (const h of this.held) if (h.ground.by === by) for (const t of h.pieces) { const turn = this.need(t, e); if (turn < least && (t.now?.level ?? -1) < t.want && !this.coming.some((c) => c.piece === t)) least = turn; } return least; }
  /** Whether every piece in the picture and within `reach` metres stands at its detail. */
  framed(e: THREE.Vector3, reach: number) { return this.held.every((h) => h.pieces.every((t) => this.need(t, e) >= UNSEEN || t.d >= reach || (t.now?.level ?? -1) >= t.want)); }
  /** Whether every piece in the picture and within `reach` metres stands, at whatever detail, and the nearest (settings.coarseFirst) at theirs. */
  stand(e: THREE.Vector3, reach: number) { return this.held.every((h) => h.pieces.every((t) => this.need(t, e) >= UNSEEN || t.d >= reach || (t.d > settings.coarseFirst ? !!t.now : (t.now?.level ?? -1) >= t.want))); }
  /** Whether nothing of a square is missing in the picture. */
  under(i: number, j: number, e: THREE.Vector3) { return !!this.held.find((h) => h.ground.i === i && h.ground.j === j)?.pieces.every((t) => t.now || this.need(t, e) >= UNSEEN); }
  /** Where the eye is and what it sees, before anything is asked. `above`: how high the eye is over the ground. */
  see(frame: THREE.Frustum | undefined, above: number) { this.frame = frame; this.above = above; }
  /** Once a picture. Never builds anything itself. */
  update(camera: THREE.Camera) {
    const now = this.clock ?? performance.now(), passed = this.unseen ? this.last : Math.max(0, Math.min(100, now - this.before)); this.before = now; const e = camera.position; if (this.coming.length || this.slots.some((z) => z.fade)) this.changed = true;
    for (const z of this.slots) { const q = z.fade; if (!q) continue; q.t += passed; const f = Math.min(1, q.t / this.last); z.come.value = f; z.go.value = -Math.max(1e-4, f); if (f >= .5 && !z.half) { z.half = true; z.live = []; this.paint(q.s, undefined, z, 0); this.paint(q.old, 1, z, 1); } for (const m of z.live) m.opacity = z.half ? 2 - 2 * f : 2 * f; if (f >= 1) { this.paint(q.s); this.drop(q.old); z.fade = undefined; } }
    let sent = false; for (let n = 0; n < this.coming.length; n++) { const c = this.coming[n]!, tile = c.piece;
      if (!tile.now || this.unseen) { for (const o of c.s.meshes.slice(c.at)) this.scene.add(o); for (const o of c.s.meshes.slice(0, c.at)) this.whole(o); if (tile.now) this.drop(tile.now); else this.stood(tile, true); tile.now = c.s; this.coming.splice(n--, 1); continue; }
      if (c.at < c.s.meshes.length) { if (sent) continue; sent = true; const o = c.s.meshes[c.at++]!; if (o instanceof THREE.InstancedMesh) o.count = 0; else o.geometry.setDrawRange(0, 0); o.frustumCulled = false; this.scene.add(o); continue; }   // one mesh a picture goes to the graphics card, drawn as nothing
      const z = this.slots.find((z) => !z.fade); if (!z) break; for (const o of c.s.meshes) this.whole(o); z.come.value = 0; z.go.value = -1e-4; z.half = false; z.live = []; this.paint(c.s, 0, z, 0); this.paint(tile.now, undefined, z, 1); for (const m of z.live) m.opacity = 0; z.fade = { piece: tile, s: c.s, old: tile.now, t: 0 }; tile.now = c.s; this.coming.splice(n--, 1); }
    (this.eye ??= new THREE.Vector3()).copy(e); this.send(e);
  }
  private eye?: THREE.Vector3;
  /** Gives every builder that has none its next piece. */
  private send(e: THREE.Vector3) {
    if (this.busy.every((b) => b) || this.coming.length > 4 && !this.unseen || this.idle(e)) return;
    const best: (Piece | undefined)[] = [], score = this.busy.map(() => Infinity); let waits = false; this.late = 0;
    for (const h of this.held) for (const t of h.pieces) {
      const turn = this.need(t, e), have = t.now?.level ?? -1, by = h.ground.by; if (t.want === have) continue;
      if (this.busy[by] || this.coming.some((q) => q.piece === t) || this.slots.some((s) => s.fade?.piece === t)) { waits = true; continue; } if (have >= 0 && t.want > have && t.d < (t.want === 2 ? settings.fullAsk : settings.gardenAsk) * .8) this.late++; const s = (have < 0 ? 0 : t.want > have ? 1e4 : 3 * UNSEEN) + turn; if (s < score[by]!) { score[by] = s; best[by] = t; } }
    if (!best.some((t) => t)) { if (waits) return; this.still = true; this.from.copy(e); return; } this.still = false; best.forEach((t, by) => { if (!t) return; this.busy[by] = true; this.ask({ piece: [t.of.ground.i, t.of.ground.j, t.a, t.b, t.want] }, by); });
  }
  /** Nothing left to ask for, to send or to fade. */
  get settled() { return this.still && !this.busy.some((b) => b) && !this.coming.length && this.slots.every((z) => !z.fade); }
  /** Whether every piece of a square stands at some level. */
  stands(i: number, j: number) { return !!this.held.find((h) => h.ground.i === i && h.ground.j === j)?.pieces.every((p) => p.now); }
  get have() { return this.held.reduce((s, h) => s + h.pieces.filter((t) => t.now).length, 0); } get levels() { return [0, 1, 2].map((l) => this.held.reduce((s, h) => s + h.pieces.filter((t) => t.now?.level === l).length, 0)); }
  levelOf(m: THREE.Object3D) { for (const h of this.held) for (const t of h.pieces) if (t.now?.meshes.includes(m as THREE.Mesh)) return t.now.level; return undefined; }
}
