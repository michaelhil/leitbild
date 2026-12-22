// What a vehicle that tips carries on the roads (./drive.ts): loose stone, as on its own page (simulations/truck-hauling: the same stone, the same numbers, from the
// component's card). It says how hard the engine can pull against weight and slope, which joints it moves, and what lies in the body and on the ground. Not here, but
// on its own page: springs that lean, falling over, wheels in the heap, tyres that slip. The visitor begins with a full body.
import * as THREE from "three"; import { open, type V } from "../../simulations/truck-hauling/model.ts"; import type { Layout, Site } from "../../simulations/truck-hauling/site.ts"; import type { Field, Place, Values } from "../../shared/simulation.ts";

type C3 = [number, number, number];
/** A slide of the stone, s; the heap's ground: squares a side, of .1 m, and how far its middle is good for, m; under so much no stone is drawn, m; slower than this it stands, m/s. */
const SLIDE = 1 / 60, SIDE = 240, NEAR = 7, THIN = .012, STANDS = .3, G = 9.81, /** m, as its own page lifts it */ LIFT = .1;
/** m/s²: what is left of the engine's push for a vehicle of so many kg at `ms` on a road that rises by `up` (rad), after tyres and air. */
export const pullOf = (v: Pick<V, "power" | "gears" | "pull" | "rolling" | "air">, kg: number, ms: number, up: number) => (Math.min(v.pull, v.power * v.gears / Math.max(.5, Math.abs(ms))) - .6 * v.air * ms * ms) / kg - G * (Math.sin(up) + v.rolling * Math.cos(up));

/** Stone as it lies on a field: a point every `skip` squares, faces only where something lies. */
class Heap {
  readonly mesh: THREE.Mesh; private readonly long: number; private readonly wide: number; private seen = -1;
  constructor(private readonly field: Field & { floor: Int32Array }, private readonly skip: number, stuff: THREE.Material) {
    const long = this.long = Math.floor(field.long / skip), wide = this.wide = Math.floor(field.wide / skip), at = new Float32Array(long * wide * 3), tint = new Float32Array(long * wide * 3), g = new THREE.BufferGeometry();
    // the outermost points lie on the field's edge, so that the stone meets the body's sides
    const place = (k: number, of: number) => k === 0 ? 0 : k === of - 1 ? of * skip * field.cell : (k + .5) * skip * field.cell;
    for (let y = 0, i = 0; y < wide; y++) for (let x = 0; x < long; x++, i += 3) { at[i] = place(x, long); at[i + 2] = -place(y, wide); const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453, c = .72 + .4 * (s - Math.floor(s)); tint[i] = c; tint[i + 1] = c * .96; tint[i + 2] = c * .9; }
    g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("color", new THREE.BufferAttribute(tint, 3)); this.mesh = new THREE.Mesh(g, stuff); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.show();
  }
  show() {
    if (this.seen === this.field.changed) return; this.seen = this.field.changed; const { long, wide, skip } = this, { heights, floor, step } = this.field, g = this.mesh.geometry, at = g.getAttribute("position") as THREE.BufferAttribute, lies = new Uint8Array(long * wide), faces: number[] = [];
    for (let y = 0, i = 0; y < wide; y++) for (let x = 0; x < long; x++, i++) { const k = y * skip * this.field.long + x * skip, h = heights[k]!; at.setY(i, h * step); lies[i] = (h - floor[k]!) * step > THIN ? 1 : 0; }
    for (let y = 0; y < wide - 1; y++) for (let x = 0; x < long - 1; x++) { const a = y * long + x, b = a + 1, c = a + long, d = c + 1; if (lies[a] || lies[b] || lies[c] || lies[d]) faces.push(a, b, d, a, d, c); }
    at.needsUpdate = true; g.setIndex(faces); g.computeVertexNormals();
  }
}
export class Load {
  private readonly v: V; private site: Site; private readonly stuff = new THREE.MeshStandardMaterial({ color: 0x7a766f, vertexColors: true, roughness: 1, flatShading: true });
  /** What lies in the body, drawn on every model of it; the ground of the heap, where it is on the national grid. */ private inside?: Heap; private shown: THREE.Object3D[] = []; private heap?: { east: number; north: number; up: number; drawn: Heap }; private readonly left: { east: number; north: number; up: number; mesh: THREE.Mesh }[] = [];
  /** The body, rad, and which way it goes; the last axle: lifted, 0 to 1, and its wheels, rad; time not yet slid. */ private tip = 0; private way = 0; private lifted = 0; private last = 0; private due = 0;
  constructor(private readonly values: Values, private readonly bodies: readonly THREE.Object3D[]) { const one = open(values, "loaded", { lay: this.lay(16, () => 0, 1) }); this.v = one.v; this.site = one.site; }
  private lay(side: number, floor: (x: number, y: number) => number, load: number): Layout { const at = -side * .05; return { corner: [at, at], side, floor, loose: () => 0, things: [], starts: { loaded: { x: 0, y: 0, yaw: 0, load } } }; }
  /** Its heaps go with it. */
  clear() { for (const o of [...this.shown, ...this.left.map((l) => l.mesh), ...(this.heap ? [this.heap.drawn.mesh] : [])]) { o.removeFromParent(); (o as THREE.Mesh).geometry.dispose(); } this.left.length = 0; delete this.heap; }
  /** A full body, down, and no heap anywhere. */
  begin() {
    this.clear(); this.tip = this.way = this.lifted = this.last = this.due = 0;
    this.site = open(this.values, "loaded", { lay: this.lay(16, () => 0, 1) }).site; this.fill();
  }
  private fill() {
    for (const o of this.shown) o.removeFromParent(); const f = this.site.fields().find((x) => x.on)!, one = this.inside = new Heap(this.site.load, 1, this.stuff);
    this.shown = this.bodies.map((b) => { const m = new THREE.Mesh(one.mesh.geometry, this.stuff); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; /* the model measures up along z, the scene along y */ m.position.set(f.at.x, f.at.y, f.at.z); m.rotation.x = Math.PI / 2; b.add(m); return m; });
  }
  get kg() { return this.site.weight().units * this.site.load.volume * this.v.density; } get tonnes() { return this.kg / 1000; }
  /** m/s², for the engine; with the body up it goes no faster than its driver lets it on its own page. */
  pull(ms: number, up: number) { const most = pullOf(this.v, this.v.mass + this.kg, ms, up); return this.tip > .03 ? Math.min(most, this.v.paceRaised - ms) : most; }
  /** The button that tips (1) or lowers (-1): pressed again it stops there. `at`: where it stands on the national grid; `ground`: how high it is there. What is said of it. */
  press(way: 1 | -1, ms: number, at: Place, scene: THREE.Object3D, ground: (east: number, north: number) => number | undefined): string {
    if (this.way === way) { this.way = 0; return "The body stays there"; } if (way < 0) { this.way = this.tip ? -1 : 0; return this.tip ? "The body goes down" : "The body is down"; }
    if (Math.abs(ms) > STANDS && !this.tip) return "Stand still, then tip"; if (this.tip >= this.v.tips) return "The body is all the way up"; this.way = 1;
    const back = this.v.ahead - this.v.long, x = at.x + Math.cos(at.yaw) * back, y = at.y + Math.sin(at.yaw) * back; if (this.heap && Math.hypot(this.heap.east - x, this.heap.north - y) < NEAR) return "The body goes up";
    // a piece of ground under the tail, its heights read every metre; what lies in the body comes along, and a heap left behind stays as it is
    if (this.heap) this.left.push({ ...this.heap, mesh: this.heap.drawn.mesh }); const half = SIDE * .05, many = 2 * half + 1, read = Float64Array.from({ length: many * many }, (_, k) => (ground(x + k % many - half, y + Math.floor(k / many) - half) ?? at.z) - at.z);
    const floor = (a: number, b: number) => { const p = Math.max(0, Math.min(many - 1.001, a + half)), q = Math.max(0, Math.min(many - 1.001, b + half)), i = Math.floor(p), j = Math.floor(q), u = p - i, w = q - j, h = (c: number, d: number) => read[d * many + c]!; return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w; };
    const was = this.site, next = this.site = open(this.values, "loaded", { lay: this.lay(SIDE, floor, 0) }).site; was.load.heights.forEach((units, i) => next.load.add(i, units)); const drawn = new Heap(next.ground, 2, this.stuff); this.heap = { east: x, north: y, up: at.z, drawn }; scene.add(drawn.mesh); this.fill(); return "The body goes up";
  }
  /** On by `dt` s, the vehicle standing there; `into`: a point of the grid in the scene, which may have moved. */
  step(dt: number, at: Place, into: (east: number, north: number) => [number, number]) {
    const v = this.v; if (this.way) { this.tip = Math.max(0, Math.min(v.tips, this.tip + this.way * v.tips / (this.way > 0 ? v.up : v.down) * dt)); if (this.tip === 0 || this.tip === v.tips) this.way = 0; }
    const h = this.heap, put = (m: THREE.Object3D, p: { east: number; north: number; up: number }) => { const [x, z] = into(p.east - SIDE * .05, p.north - SIDE * .05); m.position.set(x, p.up + .01, z); }; for (const l of this.left) put(l.mesh, l); if (!h) return; put(h.drawn.mesh, h);
    const bed = { ...at, x: at.x - h.east, y: at.y - h.north, z: at.z - h.up, tip: this.tip }; for (this.due = Math.min(.1, this.due + dt); this.due >= SLIDE; this.due -= SLIDE) this.site.step(bed); h.drawn.show(); this.inside!.show();
  }
  /** What moves with it, by the joints' signals: the body; the last axle, which turns the other way, stands straight when it goes fast, and lifts when there is little on it. */
  moves(dt: number, ms: number, wheel: number): Record<string, number> {
    const v = this.v, back = v.gap / 2 + v.lastGap, base = v.base + v.gap / 2, to = Math.abs(ms) > v.locks ? 0 : -Math.atan(back * Math.tan(wheel) / base), by = 1.5 * v.rate * dt; this.last += Math.max(-by, Math.min(by, to - this.last));
    const up = this.tip < .02 && this.kg < v.liftBelow * (this.lifted > .5 ? 1.2 : 1) ? 1 : 0; this.lifted += Math.max(-dt / v.liftTime, Math.min(dt / v.liftTime, up - this.lifted));
    return { tip: this.tip, "steer-last": this.last, "lift-axle": this.lifted * LIFT };
  }
}
