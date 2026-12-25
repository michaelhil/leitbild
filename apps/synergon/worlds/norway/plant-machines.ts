// The machines and buildings of a crushing plant beside its belts (plant.ts): a crusher on tracks, one on a steel stand, a screen on such a stand, one on tracks that a loader fills, a dark clad house, a platform, containers, boulders and heaps.
// Each is drawn into the box it was measured in, in its own frame: x the way the stone goes, z up from the ground. Sizes in metres. Nothing here is copied from a maker's drawing: the
// proportions are those that such machines share.
import * as THREE from "three";

type P3 = readonly [number, number, number];
/** A thing of the plant: what it is, the middle of its foot in the place's frame, how it is turned, the box it is drawn into and how high its foot lies. */
export interface Thing { id: string; is: string; at: readonly [number, number]; yaw: number; size: P3; low: number }
const c = (hex: string) => new THREE.Color(hex), STEEL = c("#8f979b"), DARK = c("#3b4043"), RUBBER = c("#292b2d"), PAINT = c("#a98945"), SHEET = c("#6d777c"), RAIL = c("#c2a040"), CLAD = c("#767d80"), ROOF = c("#868c8f"), GRILL = c("#2f3335"), WORN = c("#a7a39b");
const HUTS = ["#7d8a90", "#8a6f58", "#6f7f6d", "#8f8f8a"].map(c), STONES = ["#8b8883", "#7f7c78", "#979189"].map(c), UP = new THREE.Vector3(0, 0, 1);

/** Everything in one drawing, painted point by point. */
export class Heap {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly col: number[] = []; private here = new THREE.Matrix4();
  at(x: number, y: number, z: number, yaw: number) { this.here = new THREE.Matrix4().makeRotationZ(yaw).setPosition(x, y, z); return this; }
  put(g: THREE.BufferGeometry, m: THREE.Matrix4, k: THREE.Color) {
    const f = (g.index ? g.toNonIndexed() : g).applyMatrix4(m.premultiply(this.here)), n = f.attributes.position!.count; f.computeVertexNormals(); for (const x of f.attributes.position!.array) this.pos.push(x); for (const x of f.attributes.normal!.array) this.nor.push(x); for (let i = 0; i < n; i++) this.col.push(k.r, k.g, k.b); g.dispose();
  }
  /** A block between two corners, leaned about its middle: `lean` rad, the end ahead down. */
  block(a: P3, b: P3, k: THREE.Color, lean = 0) { this.put(new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]), new THREE.Matrix4().makeRotationY(lean).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), k); }
  /** A square bar from one place to another. */
  bar(a: P3, b: P3, w: number, k: THREE.Color, h = w) {
    const from = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(from), long = d.length(), x = d.clone().normalize(), y = Math.abs(x.z) > .99 ? new THREE.Vector3(0, 1, 0) : UP.clone().cross(x).normalize(), z = x.clone().cross(y);
    this.put(new THREE.BoxGeometry(long, w, h), new THREE.Matrix4().makeBasis(x, y, z).setPosition(from.addScaledVector(d, .5)), k);
  }
  /** A drum lying across, about y. */
  drum(x: number, y: number, z: number, r: number, wide: number, k: THREE.Color, faces = 14) { this.put(new THREE.CylinderGeometry(r, r, wide, faces), new THREE.Matrix4().setPosition(x, y, z), k); }
  /** A drum standing upright: its middle, how wide below and above, how high. */
  round(x: number, y: number, z: number, low: number, up: number, high: number, k: THREE.Color, faces = 20) { this.put(new THREE.CylinderGeometry(up, low, high, faces), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, z), k); }
  /** Four leaning walls of sheet from a lower to an upper opening: each from x, to x, half its width, its height. */
  funnel(low: readonly [number, number, number, number], high: readonly [number, number, number, number], k: THREE.Color) {
    const ring = ([x0, x1, y, z]: typeof low): P3[] => [[x0, -y, z], [x1, -y, z], [x1, y, z], [x0, y, z]], a = ring(low), b = ring(high), pos: number[] = [];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; for (const p of [a[i]!, a[j]!, b[j]!, a[i]!, b[j]!, b[i]!, a[i]!, b[j]!, a[j]!, a[i]!, b[i]!, b[j]!]) pos.push(...p); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); this.put(g, new THREE.Matrix4(), k);
  }
  /** A handrail along points: posts, a rail and one halfway, and on a deck a board at the feet. */
  rail(...at: P3[]) { for (let i = 0; i + 1 < at.length; i++) { const [a, b] = [at[i]!, at[i + 1]!]; if (a[2] === b[2]) this.bar([a[0], a[1], a[2] + .06], [b[0], b[1], b[2] + .06], .02, RAIL, .12); const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 1.5)); for (const h of [1.05, .55]) this.bar([a[0], a[1], a[2] + h], [b[0], b[1], b[2] + h], .045, RAIL); for (let k = 0; k <= n; k++) { const p = a.map((v, q) => v + (b[q]! - v) * k / n) as unknown as P3; this.bar(p, [p[0], p[1], p[2] + 1.05], .045, RAIL); } } }
  /** Stairs from the ground at x0 up to a deck at x1, `y` their middle. */
  stairs(x0: number, x1: number, y: number, high: number) { const n = Math.round(high / .22); for (const s of [-.35, .35]) this.bar([x0, y + s, 0], [x1, y + s, high], .05, STEEL, .2); for (let k = 1; k <= n; k++) { const x = x0 + (x1 - x0) * (k - .5) / n; this.block([x - .12, y - .35, high * k / n - .04], [x + .12, y + .35, high * k / n], STEEL); } for (const s of [-.35, .35]) this.rail([x0, y + s, 0], [x1, y + s, high]); }
  /** A closed chute down which stone slides, with a collar where it ends. */
  chute(a: P3, b: P3) { this.bar(a, b, .9, SHEET, .5); this.block([b[0] - .5, b[1] - .5, b[2] - .3], [b[0] + .5, b[1] + .5, b[2] + .25], SHEET); }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(); for (const [name, a] of [["position", this.pos], ["normal", this.nor], ["color", this.col]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: .1 })); m.castShadow = m.receiveShadow = true; return m;
  }
}

/** A jaw crusher on tracks: hopper, feeder, jaw with two flywheels, engine house, and a belt that carries the stone out ahead to `ahead` m. */
const reach = ([long]: P3) => { const ahead = long / 2; return { ahead, slope: Math.min(.42, 2.4 / (ahead - .4)) }; };
function crusher(o: Heap, size: P3) {
  const { ahead, slope } = reach(size), back = -Math.min(6.2, ahead);
  for (const y of [-1.2, 1.2]) { o.block([-1.6, y - .25, .06], [2, y + .25, .86], DARK); for (const x of [-1.6, 2]) o.drum(x, y, .46, .42, .5, DARK); for (const z of [.02, .84]) for (let x = -1.7; x < 2.1; x += .22) o.block([x, y - .28, z], [x + .16, y + .28, z + .06], RUBBER); for (let x = -1.1; x < 1.8; x += .55) o.drum(x, y * 1.02, .3, .16, .52, STEEL, 10); }
  for (const y of [-.75, .75]) o.block([back + .8, y - .12, 1], [4.4, y + .12, 1.36], PAINT); for (const x of [-3.6, -1.4, 1.1, 3.6]) o.block([x, -.8, 1.05], [x + .2, .8, 1.3], PAINT);
  // hopper on the feeder
  o.funnel([back + .7, back + 3.9, .55, 2.05], [back, back + 4.1, 1.35, 3.35], SHEET); for (const x of [back + .5, back + 1.7, back + 2.9]) for (const y of [-1, 1]) o.bar([x, y * .62, 2.05], [x, y * 1.4, 3.35], .09, PAINT); for (const y of [-1, 1]) o.bar([back, y * 1.37, 3.35], [back + 4.1, y * 1.37, 3.35], .1, PAINT);
  o.block([back + .6, -.6, 1.5], [-1.1, .6, 2.05], DARK); for (const y of [-.7, .7]) for (const x of [back + 1, -1.8]) o.bar([x, y, 1.3], [x, y, 1.75], .14, STEEL);
  // the jaw: a heavy ribbed box, leaning walls, two flywheels
  o.block([-1.15, -.72, 1.3], [.75, .72, 2.95], PAINT); for (const x of [-1, -.4, .2]) for (const y of [-1, 1]) o.block([x, y * .72 - .06, 1.4], [x + .1, y * .72 + .06, 2.9], PAINT); o.block([-1.2, -.6, 2.95], [.3, .6, 3.15], DARK);
  for (const y of [-.98, .98]) { o.drum(.15, y, 2.45, .62, .16, DARK, 22); o.drum(.15, y, 2.45, .2, .24, STEEL, 12); }
  // the engine house with its grilles, the exhaust, a walkway beside it
  o.block([1.15, -1.15, 1.4], [4.2, .95, 3.05], PAINT); o.block([1.1, -1.18, 3.05], [4.25, .98, 3.13], SHEET); for (const [x0, x1] of [[1.4, 2.4], [2.9, 3.9]] as const) for (let z = 1.75; z < 2.8; z += .14) o.block([x0, -1.18, z], [x1, -1.14, z + .07], GRILL); for (let y = -.9; y < .7; y += .16) o.block([4.19, y, 1.7], [4.23, y + .09, 2.8], GRILL); o.bar([1.6, -.6, 3.1], [1.6, -.6, 3.6], .13, GRILL);
  o.block([1.1, .98, 1.34], [4.4, 1.62, 1.4], STEEL); o.rail([1.1, 1.6, 1.4], [4.4, 1.6, 1.4]); for (let z = .3; z < 1.3; z += .28) o.block([4.4, 1.05, z], [4.55, 1.6, z + .04], STEEL); for (const y of [1.03, 1.6]) o.bar([4.48, y, .15], [4.48, y, 1.4], .04, STEEL, .16);
  // the belt under it, and out ahead
  const z = (x: number) => .75 + Math.max(0, x - .4) * slope; for (const y of [-.58, .58]) o.bar([-1.2, y, .72], [.4, y, .72], .07, PAINT, .2); for (const y of [-.58, .58]) o.bar([.4, y, z(.4)], [ahead, y, z(ahead)], .07, PAINT, .24);
  o.bar([.4, 0, z(.4) + .1], [ahead, 0, z(ahead) + .1], .92, RUBBER, .03); o.bar([.6, 0, z(.6) + .16], [ahead - .1, 0, z(ahead - .1) + .16], .5, WORN, .12); o.drum(ahead, 0, z(ahead), .2, 1.05, DARK); o.bar([.4, 0, z(.4) - .14], [ahead, 0, z(ahead) - .14], .9, RUBBER, .02);
  for (const y of [-.62, .62]) o.bar([4.1, y, 2.9], [4.4 + (ahead - 4.4) * .55, y, z(4.4 + (ahead - 4.4) * .55)], .06, STEEL);
}
/** A screen on a steel stand: a leaning box on springs with its decks, a chute under it, a platform on one side with stairs. */
const leaning = ([long, wide, high]: P3) => {
  const L = Math.min(long - 1, 5.6), W = Math.min(wide - .6, 2.1), lean = .3, deck = Math.max(1.6, high - 2.6), mid = deck + 1.25, end = L / 2, along = (s: number, n: number): P3 => [s * Math.cos(lean) + n * Math.sin(lean), 0, mid - s * Math.sin(lean) + n * Math.cos(lean)];
  return { L, W, lean, deck, mid, end, along, box: along(-end + .3, .7) };
};
function screen(o: Heap, size: P3) {
  const [long, wide] = size, { L, W, lean, deck, mid, end, along, box } = leaning(size), y1 = W / 2 + .12;
  for (const x of [-end + .4, end - .4]) for (const y of [-y1, y1]) { const top = mid - x * Math.tan(lean) - .75; o.bar([x, y, 0], [x, y, top], .22, STEEL); o.block([x - .3, y - .25, 0], [x + .3, y + .25, .05], STEEL); o.drum(x, y, top + .16, .14, .16, DARK, 10); }
  for (const y of [-y1, y1]) { o.bar([-end + .4, y, deck - .1], [end - .4, y, deck - .1], .2, STEEL); o.bar([-end + .4, y, .3], [end - .4, y, deck - .2], .09, STEEL); o.bar([end - .4, y, .3], [-end + .4, y, deck - .2], .09, STEEL); } for (const x of [-end + .4, end - .4]) { o.bar([x, -y1, deck - .1], [x, y1, deck - .1], .2, STEEL); o.bar([x, -y1, .3], [x, y1, deck - .2], .09, STEEL); }
  // the box: two side plates with ribs, two decks with stone, cross tubes, the shaft that shakes it
  const side = (s: number, n: number, y: number): P3 => { const [x, , z] = along(s, n); return [x, y, z]; };
  for (const y of [-W / 2, W / 2]) { o.bar(side(-end, 0, y), side(end, 0, y), .05, PAINT, 1.25); for (let k = 0; k <= 6; k++) { const s = -end + .15 + (L - .3) * k / 6; o.bar(side(s, -.6, y * 1.04), side(s, .6, y * 1.04), .08, PAINT); } for (const n of [-.62, .62]) o.bar(side(-end, n, y * 1.03), side(end, n, y * 1.03), .12, PAINT, .08); }
  for (const [n, k] of [[.32, WORN], [-.25, WORN]] as const) o.bar(along(-end + .1, n), along(end + .15, n), W - .08, k, .07); for (const s of [-end + .5, 0, end - .5]) o.drum(...along(s, -.45), .08, W, STEEL, 8);
  o.drum(...along(-.2, .1), .17, W + .5, DARK, 12); for (const y of [-1, 1]) { const p = along(-.2, .1); o.drum(p[0], y * (W / 2 + .3), p[2], .42, .1, DARK, 18); }
  // the feed box above its upper end, the chutes below
  { const [x, , z] = box; o.funnel([x - .4, x + .5, W / 2 - .2, z], [x - .7, x + .7, W / 2, z + .8], SHEET); } o.funnel([-.7, .5, .45, Math.max(.7, deck - 1.3)], [-end + .5, end - .5, W / 2 - .1, deck + .15], SHEET); { const [x, , z] = along(end + .1, 0); o.funnel([x - .1, x + .6, .45, z - .9], [x - .1, x + .6, W / 2 - .05, z], SHEET); }
  o.put(new THREE.ConeGeometry(1.5, 1, 14), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-.1, 0, .4), WORN); // what falls through both decks
  if (wide > W + 1.3) { const y0 = y1 + .15, y = Math.min(wide / 2, y0 + .8); o.block([-end + .4, y0, deck - .06], [end - .4, y, deck], STEEL); o.rail([-end + .4, y0, deck], [-end + .4, y, deck], [end - 1.1, y, deck]); if (long > L + 1.4) o.stairs(end + Math.min(1.6, deck * .6), end - .4, (y0 + y) / 2, deck); for (const x of [-end + .5, end - .5]) o.bar([x, y - .05, 0], [x, y - .05, deck], .1, STEEL); }
}
/** A crusher that a belt fills from above, on a steel stand: a round bowl in which a cone turns, a hopper over it, its motor beside it, and under it a belt that carries the stone out ahead. */
const CONE = { x: -2.2, deck: 3, rim: 6.4, out: 3.6, end: 4 };
function cone(o: Heap) {
  const { x, deck, rim, out, end } = CONE, up = (a: number) => 1.35 + (end - 1.35) * (a - x + 1.4) / (out - x + 1.4), [x0, x1] = [x - 1.6, x + 3.4];
  for (const a of [x0, x1]) for (const b of [-1.5, 1.5]) { o.bar([a, b, 0], [a, b, deck], .24, STEEL); o.block([a - .3, b - .3, 0], [a + .3, b + .3, .06], STEEL); } for (const b of [-1.5, 1.5]) { o.bar([x0, b, deck], [x1, b, deck], .24, STEEL); o.bar([x0, b, .3], [x + .9, b, deck - .1], .1, STEEL); o.bar([x1, b, .3], [x + .9, b, deck - .1], .1, STEEL); } for (const a of [x0, x + 1.2, x1]) o.bar([a, -1.5, deck], [a, 1.5, deck], .24, STEEL);
  o.round(x, 0, deck + .5, .95, .95, 1, PAINT); o.round(x, 0, deck + 1.08, 1.12, 1.12, .16, STEEL, 24); o.round(x, 0, deck + 1.55, 1.1, .8, .8, PAINT); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; o.round(x + 1.03 * Math.cos(a), 1.03 * Math.sin(a), deck + .85, .07, .07, .5, DARK, 8); } o.round(x, 0, deck - .35, .7, .6, .7, SHEET);
  o.funnel([x - .5, x + .5, .5, deck + 1.9], [x - 1.1, x + 1.1, 1.1, rim], SHEET); for (const a of [-.95, .95]) for (const b of [-.95, .95]) o.bar([x + a, b, deck], [x + a, b, rim - .1], .1, PAINT);
  o.block([x + 1.8, -.55, deck + .12], [x + 3.1, .35, deck + .95], PAINT); o.drum(x + 1.6, -.1, deck + .55, .4, .16, DARK, 18); o.bar([x + .95, -.1, deck + .55], [x + 1.6, -.1, deck + .55], .2, STEEL); for (let a = x + 1.95; a < x + 3; a += .16) o.block([a, .35, deck + .2], [a + .08, .39, deck + .85], GRILL);
  o.block([x0, 1.5, deck + .02], [x1, 2.05, deck + .1], STEEL); o.rail([x0, 1.5, deck + .1], [x0, 2.05, deck + .1], [x1 - .9, 2.05, deck + .1]); o.stairs(x1 + 2.2, x1, 1.75, deck + .1);
  for (const b of [-.55, .55]) o.bar([x - 1.4, b, up(x - 1.4)], [out, b, up(out)], .07, PAINT, .24); o.bar([x - 1.4, 0, up(x - 1.4) + .1], [out, 0, up(out) + .1], .9, RUBBER, .03); o.bar([x - .3, 0, up(x - .3) + .16], [out - .1, 0, up(out - .1) + .16], .5, WORN, .12); o.drum(out, 0, up(out), .2, 1, DARK); for (const b of [-.55, .55]) o.bar([out - .9, b, 0], [out - .9, b, up(out - .9)], .1, STEEL);
}
/** A screen on tracks that a wheel loader fills: a low hopper behind, a belt from it up to the leaning box, and three belts of its own that carry the sizes out, ahead and to both sides. */
const SIEVE = { side: 1.3, high: 3.3 };
function sieve(o: Heap, [long, wide]: P3) {
  const { side, high } = SIEVE, x = long / 2, y = wide / 2;
  for (const b of [-1.15, 1.15]) { o.block([-1.9, b - .25, .06], [1.9, b + .25, .84], DARK); for (const a of [-1.9, 1.9]) o.drum(a, b, .45, .4, .5, DARK); for (const z of [.02, .82]) for (let a = -2; a < 2; a += .22) o.block([a, b - .28, z], [a + .16, b + .28, z + .06], RUBBER); o.bar([-x + .5, b * .7, 1.05], [x - 2.2, b * .7, 1.05], .16, PAINT, .3); }
  o.funnel([-x + .8, -x + 3.2, .55, 1.5], [-x, -x + 4, 1.7, 3], SHEET); for (const b of [-1, 1]) { o.bar([-x, b * 1.7, 3], [-x + 4, b * 1.7, 3], .1, PAINT); for (const a of [-x + .7, -x + 3.3]) o.bar([a, b * .8, 1.05], [a, b * 1.55, 2.9], .1, PAINT); } o.bar([-x + .9, 0, 1.4], [-x + 3.1, 0, 2.2], 1.1, WORN, .5);
  o.bar([-x + .6, 0, 1.25], [-.6, 0, 3.9], .95, RUBBER, .06); for (const b of [-.55, .55]) o.bar([-x + .6, b, 1.2], [-.6, b, 3.85], .07, PAINT, .26);
  { const at = (s: number, n: number): P3 => [1.2 + s * Math.cos(.26) + n * Math.sin(.26), 0, 3.25 - s * Math.sin(.26) + n * Math.cos(.26)], beside = (s: number, n: number, b: number): P3 => { const [a, , z] = at(s, n); return [a, b, z]; }; for (const b of [-.85, .85]) { o.bar(beside(-2, 0, b), beside(2, 0, b), .06, PAINT, .9); for (let k = 0; k <= 5; k++) o.bar(beside(-1.9 + k * .76, -.45, b * 1.04), beside(-1.9 + k * .76, .45, b * 1.04), .07, PAINT); } for (const n of [.25, -.2]) o.bar(at(-1.95, n), at(2.1, n), 1.62, WORN, .06); o.drum(...at(-.1, .05), .14, 2.1, DARK, 12); for (const a of [-.5, 2.7]) for (const b of [-.8, .8]) o.bar([a, b, 1.1], [a, b, 2.75 - (a - 1.2) * .27], .13, STEEL); }
  o.funnel([side - .9, side + .9, .35, 1.6], [-.4, 2.8, .8, 2.5], SHEET); o.block([-3.1, -1.5, 1.2], [-1.6, -.75, 2.2], PAINT); for (let a = -3; a < -1.7; a += .15) o.block([a, -1.53, 1.35], [a + .08, -1.5, 2.1], GRILL);
  const belt = (a: P3, b: P3, w: number) => { o.bar(a, b, w, RUBBER, .04); o.bar([a[0], a[1], a[2] + .07], [b[0], b[1], b[2] + .07], w * .55, WORN, .1); o.bar([a[0], a[1], a[2] - .14], [b[0], b[1], b[2] - .14], w * .8, PAINT, .16); };
  belt([.4, 0, 1.25], [x, 0, high], .9); for (const b of [-1, 1]) { belt([side, b * .5, 1.35], [side, b * y, high], .7); o.bar([side, b * .9, 1.1], [side, b * (y - .8), high - .55], .08, STEEL); } o.bar([2.2, 0, 1.05], [x - 1, 0, high - .5], .1, STEEL);
}
/** A long dark house of ribbed sheet with a flat gable, a door and openings where the belts go in and out. */
function house(o: Heap, [long, wide, high]: P3) {
  const x = long / 2, y = wide / 2, eaves = high - .5; o.block([-x, -y, .15], [x, y, eaves], CLAD); o.block([-x - .05, -y - .05, 0], [x + .05, y + .05, .2], STEEL);
  for (let s = -x + .2; s < x; s += .4) for (const e of [-1, 1]) o.block([s, e * y - .03, .2], [s + .12, e * y + .03, eaves], CLAD); for (let s = -y + .2; s < y; s += .4) for (const e of [-1, 1]) o.block([e * x - .03, s, .2], [e * x + .03, s + .12, eaves], CLAD);
  for (const e of [-1, 1]) o.bar([0, e * (y + .2) / 2, eaves + .26], [.01, e * (y + .2) / 2, eaves + .26], .01, ROOF); const tilt = Math.atan2(.45, y + .2), half = Math.hypot(.45, y + .2); for (const e of [-1, 1]) o.put(new THREE.BoxGeometry(long + .4, half, .06), new THREE.Matrix4().makeRotationX(-e * tilt).setPosition(0, e * (y + .2) / 2, eaves + .24), ROOF);
  o.block([x - 2.2, y, .2], [x - 1.2, y + .05, 2.3], SHEET); for (const s of [-x * .6, 0]) o.block([s - .7, y, eaves - 2], [s + .7, y + .06, eaves - .9], GRILL); for (const e of [-1, 1]) o.block([e * x - .04, -.75, eaves - 2.2], [e * x + .04, .75, eaves - .8], GRILL); o.block([1.5, -y - .06, .1], [5, -y, 4.2], SHEET); for (let z = .5; z < 4.2; z += .5) o.block([1.5, -y - .09, z], [5, -y, z + .05], STEEL);
}
/** Where two belts meet: a small deck on four legs with a rail and a box between the belts. */
function platform(o: Heap, [long, wide, high]: P3) {
  const x = long / 2 - .9, y = wide / 2 - .1, deck = high - 2.2; for (const a of [-x, x]) for (const b of [-y, y]) o.bar([a, b, 0], [a, b, deck], .16, STEEL); for (const b of [-y, y]) { o.bar([-x, b, .2], [x, b, deck - .1], .08, STEEL); o.bar([x, b, .2], [-x, b, deck - .1], .08, STEEL); }
  o.block([-x - .1, -y - .1, deck], [x + .1, y + .1, deck + .1], STEEL); o.rail([x, -y, deck + .1], [-x, -y, deck + .1], [-x, y, deck + .1], [x, y, deck + .1]); o.funnel([-.4, .5, .35, deck - .5], [-.8, .8, .7, deck + 1.1], SHEET); o.stairs(x + 1.7, x, 0, deck);
}
/** A container, or huts of its size: ribbed walls in a frame, two doors at one end. */
function box(o: Heap, [long, wide, high]: P3, k: THREE.Color) {
  const x = long / 2, y = wide / 2; o.block([-x + .05, -y + .05, .12], [x - .05, y - .05, high - .05], k); for (const a of [-1, 1]) for (const b of [-1, 1]) o.block([a * x - .08, b * y - .08, 0], [a * x + .08, b * y + .08, high], k); for (const z of [.06, high - .1]) for (const b of [-1, 1]) o.block([-x, b * y - .06, z], [x, b * y + .06, z + .12], k); for (const z of [.06, high - .1]) for (const a of [-1, 1]) o.block([a * x - .06, -y, z], [a * x + .06, y, z + .12], k);
  for (let s = -x + .25; s < x - .2; s += .3) for (const b of [-1, 1]) o.block([s, b * (y - .05) - .025, .2], [s + .14, b * (y - .05) + .025, high - .12], k); o.block([x - .05, -.02, .2], [x, .02, high - .15], DARK); for (const b of [-.55, .55]) o.bar([x + .02, b * y, .2], [x + .02, b * y, high - .15], .04, STEEL);
}
/** Boulders that fill the box they were measured in, and reach no farther. */
function rocks(o: Heap, [long, wide, high]: P3, n: number) {
  let seed = n * 7919 + 11; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, most = Math.min(high, wide, 2.5), many = Math.max(2, Math.round((long * wide) / (most * most) * 1.1));
  for (let i = 0; i < many; i++) {
    const r = most / 2 * (i ? .5 + .45 * chance() : 1), g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position!, corners = new Map<string, number>();
    for (let k = 0; k < p.count; k++) { const key = [p.getX(k), p.getY(k), p.getZ(k)].map((v) => v.toFixed(3)).join(), s = corners.get(key) ?? .72 + .28 * chance(); corners.set(key, s); p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s * .85); }
    const x = i ? (chance() - .5) * (long - 2 * r) : 0, y = i ? (chance() - .5) * (wide - 2 * r) : 0; o.put(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, r * .7), new THREE.Quaternion().setFromAxisAngle(UP, chance() * 6), new THREE.Vector3(r, r, r)), STONES[i % STONES.length]!);
  }
}
/** Broken stone as it lies under a belt's head: a cone with a blunt top and a rough face, its edge a little under the ground. */
function heap(o: Heap, [long, wide, high]: P3, n: number) {
  let seed = n * 7919 + 5; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rings = 7, round = 26, at = Array.from({ length: rings + 1 }, (_, i) => { const own = Array.from({ length: round }, () => [1 + (chance() - .5) * .12, (chance() - .5) * .09 * high]); return Array.from({ length: round + 1 }, (_, k): P3 => { const out = i / rings, a = 2 * Math.PI * k / round, [r, up] = own[k % round] as [number, number]; return i ? [Math.cos(a) * long / 2 * out * r, Math.sin(a) * wide / 2 * out * r, high * (1 - out ** 1.15) + (i < rings ? up : -.3)] : [0, 0, high]; }); });
  const pos: number[] = []; for (let i = 0; i < rings; i++) for (let k = 0; k < round; k++) for (const p of [at[i]![k]!, at[i + 1]![k]!, at[i + 1]![k + 1]!, at[i]![k]!, at[i + 1]![k + 1]!, at[i]![k + 1]!]) pos.push(...p);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.put(g, new THREE.Matrix4(), STONES[n % STONES.length]!);
}
/** A point of a thing's own frame in the place's. */
const out = ({ at, yaw, low }: Thing, [x, y, z]: P3): P3 => [at[0] + x * Math.cos(yaw) - y * Math.sin(yaw), at[1] + x * Math.sin(yaw) + y * Math.cos(yaw), low + z];
/** Where a thing takes stone in: the middle of a crusher's hopper or of a screen's feed box, at its rim. */
export const takes = (t: Thing): P3 => { if (t.is === "crusher") return out(t, [2.05 - Math.min(6.2, reach(t.size).ahead), 0, 3.35]); if (t.is === "cone") return out(t, [CONE.x, 0, CONE.rim]); const [x, , z] = leaning(t.size).box; return out(t, [x, 0, z + .8]); };
/** Where a thing gives stone out towards `to`: off a crusher's belt, off the nearest belt of a screen on tracks, off a screen's lower end, or through the wall of a house, a man's height over `to`. */
export function gives(t: Thing, to: P3): P3 {
  if (t.is === "crusher") { const { ahead, slope } = reach(t.size); return out(t, [ahead + .35, 0, .75 + (ahead - .4) * slope]); }
  if (t.is === "cone") return out(t, [CONE.out + .3, 0, CONE.end]);
  if (t.is === "sieve") { const { side, high } = SIEVE, far = (p: P3) => Math.hypot(p[0] - to[0], p[1] - to[1]); return ([[t.size[0] / 2 + .3, 0, high], [side, t.size[1] / 2 + .3, high], [side, -t.size[1] / 2 - .3, high]] as P3[]).map((p) => out(t, p)).sort((a, b) => far(a) - far(b))[0]!; }
  if (t.is === "screen") { const { along, end } = leaning(t.size), [x, , z] = along(end + .1, 0); return out(t, [x + .25, 0, z - .5]); }
  const [dx, dy] = [to[0] - t.at[0], to[1] - t.at[1]], held = (v: number, half: number) => Math.max(-half, Math.min(half, v)), c = Math.cos(t.yaw), s = Math.sin(t.yaw); const [x, y] = out(t, [held(dx * c + dy * s, t.size[0] / 2 - .6), held(dy * c - dx * s, t.size[1] / 2), 0]); return [x, y, to[2] + 1 + .5 * Math.hypot(to[0] - x, to[1] - y)];
}
/** What each kind of thing is drawn as. */
export const DRAWN: Readonly<Record<string, (o: Heap, size: P3, n: number) => void>> = { crusher, cone, screen, sieve, house, platform, rocks, heap, box: (o, size, n) => box(o, size, HUTS[n % HUTS.length]!) };
