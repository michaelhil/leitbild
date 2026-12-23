// Parked cars, as copies of three bodies: an off-roader, a saloon and, most often, a hatchback (the off-roader's shape made smaller). The shapes
// come from three.js's own city example (MIT); the paint, the panes, the lamps and the plates are ours. The builder only says where each car
// stands, how the ground lies under it and its paint (`Parking`); the page holds each body once (`bodies`) and draws every car of a piece as
// copies of it, the ground's slope and the paint given to each copy (`carLook`).
import * as THREE from "three"; import { ground } from "./data.ts"; import { hash } from "./region.ts"; import type { Foot } from "./room.ts"; import { At, Batch, rgb, type C3 } from "./town.ts";
/** A body as plain arrays: places, normals, which part each point belongs to, triangles. */
export interface CarShape { p: Float32Array; n: Float32Array; id: Float32Array; ix: Uint32Array }
/** What the lamps and plates need to know of a body: its ends, half its width, the height of its lamps, which end is the front. */
interface Ends { z0: number; z1: number; wide: number; y: number; front: number }
const ends = (g: CarShape): Ends => {
  let z0 = 0, z1 = 0, wide = 0; for (let i = 0; i < g.p.length; i += 3) if (g.p[i + 1]! > .55 && g.p[i + 1]! < .95) { z0 = Math.min(z0, g.p[i + 2]!); z1 = Math.max(z1, g.p[i + 2]!); wide = Math.max(wide, Math.abs(g.p[i]!)); }
  const roof = (s: number) => { let y = 0; for (let i = 0; i < g.p.length; i += 3) { const z = g.p[i + 2]! * s; if (z > (s > 0 ? z1 : -z0) - .7) y = Math.max(y, g.p[i + 1]!); } return y; };
  return { z0, z1, wide: Math.min(wide, .95), y: .76, front: roof(1) < roof(-1) ? 1 : -1 };
};
const pane = (up: number, y: number): C3 => { const k = Math.max(0, Math.min(1, (y - .95) / .7)) * .5 + Math.max(0, up) * .55; return [.014 + .050 * k, .017 + .066 * k, .020 + .084 * k]; };
/** The share of its paint a point of the body shows: darker towards the sill. */
const shade = (y: number) => Math.max(.22, Math.min(1, (y - .22) / .42));
const spoke = (y: number, z: number): C3 => { const r = Math.hypot(y, z), t = Math.round(Math.atan2(y, z) / (Math.PI / 12)), v = r < .03 ? .30 : ((t % 4) + 4) % 4 < 2 ? .34 : .045; return [v, v, v * 1.02]; };
/** The bodies in their own frame, in the order `Parking` names them: off-roader, saloon, hatchback. A point that shows the paint has its share of it as its colour and is marked in `painted`. Spokes in the wheels, and the dark that always lies under a car. */
export function bodies(shapes: [CarShape, CarShape]): { b: Batch; painted: Uint8Array; /** Three numbers a point, for a car that drives (`drivingLook`): the middle of the wheel it belongs to, up and along, or nought; 1 where it is a brake lamp. */ hubs: Float32Array; /** Which end is its nose, along its own z: 1 or -1. */ front: number }[] {
  return ([[0, 1, 1, 1], [1, 1, 1, 1], [0, .93, .87, .91]] as const).map(([which, kx, ky, kz]) => {
    const g = shapes[which]!, saloon = which === 1, b = new Batch(), marks: number[] = [], hubs: number[] = [], axle = saloon ? 1.38 : 1.40, hub = saloon ? .35 : .39, at = new At(0, 0, 0), put = (x: number, y: number, z: number) => at.p(x, y, z);
    for (let i = 0; i < g.p.length / 3; i++) { const x = g.p[i * 3]!, y0 = g.p[i * 3 + 1]!, z = g.p[i * 3 + 2]!, up2 = g.n[i * 3 + 1]!, k = Math.round(g.id[i]!), k1 = shade(y0), col: C3 = k === 1 ? pane(up2, y0) : k === 2 ? [.018, .018, .019] : k === 3 ? spoke(y0 - hub, Math.abs(z) - axle) : k === 4 ? [.03, .03, .032] : [k1, k1, k1]; if (k > 4 || k < 1) marks.push(b.pos.length / 3); hubs.push(k === 3 ? hub * ky : 0, k === 3 ? Math.sign(z) * axle * kz : 0, 0); b.v(put(x * kx, y0 * ky, z * kz), [g.n[i * 3]!, up2, g.n[i * 3 + 2]!], 0, 0, col, 0, y0 * ky * 1.2, 9, k === 1 ? 1 : k === 2 ? 0 : .8); } const first = 0; for (const i of g.ix) b.idx.push(first + i);
    const e0 = ends(g), e = { front: e0.front, z0: e0.z0 * kz, z1: e0.z1 * kz, wide: e0.wide * kx, y: e0.y * ky }, under = b.pos.length / 3; for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) b.v(put(x * (e.wide - .04), .02, z > 0 ? e.z1 - .12 : e.z0 + .12), [0, 1, 0], 0, 0, [.011, .011, .012], 0, 0, 9, 0); b.idx.push(under, under + 1, under + 2, under, under + 2, under + 3);
    for (const s of [-1, 1] as const) {
      const z0 = (s < 0 ? e.z0 : e.z1) + s * .012, W = e.wide, flat = (x0: number, y0: number, x1: number, y1: number, c: C3, out = 0) => { const n = b.pos.length / 3; for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) b.v(put(x, y, z0 + s * out), [0, 0, s], 0, 0, c, 0, y * 1.2, 9, .6); s > 0 ? b.idx.push(n, n + 1, n + 2, n, n + 2, n + 3) : b.idx.push(n, n + 2, n + 1, n, n + 3, n + 2); };
      const lamp = (m: number, a: number, c: number, y0: number, y1: number, k: C3, out: number) => flat(Math.min(m * a, m * c), e.y + y0, Math.max(m * a, m * c), e.y + y1, k, out);
      for (const m of [-1, 1]) if (s === e.front) { lamp(m, W - .1, W - .46, -.075, .06, [.03, .032, .036], 0); lamp(m, W - .13, W - .27, -.05, .035, [.62, .64, .66], .004); lamp(m, W - .30, W - .43, -.045, .02, [.30, .31, .33], .004); lamp(m, W - .12, W - .34, -.40, -.31, [.02, .02, .022], 0); } else { const from = b.pos.length / 3; lamp(m, W - .1, W - .42, -.07, .08, [.20, .010, .010], 0); lamp(m, W - .13, W - .25, -.045, .0, [.42, .05, .03], .004); for (let i = from; i < b.pos.length / 3; i++) hubs[i * 3 + 2] = 1; }
      if (s === e.front) { flat(-W + .5, e.y - .065, W - .5, e.y + .03, [.016, .016, .018], .002); for (const y of [-.035, .005]) flat(-W + .52, e.y + y - .005, W - .52, e.y + y + .005, [.10, .10, .105], .004); }
      flat(-.27, e.y - .245, .27, e.y - .125, [.60, .60, .58], .006); flat(-W + .17, e.y - .43, W - .17, e.y - .28, [.026, .026, .028], -.004);
    }
    const painted = new Uint8Array(b.pos.length / 3); for (const i of marks) painted[i] = 1; return { b, painted, front: e.front, hubs: Float32Array.from({ length: b.pos.length }, (_, i) => hubs[i] ?? 0) };
  });
}
/** Numbers a car takes in a piece's list: body, place (x, y, z), turn (cos, sin), the ground's slope under it along x and z of its own frame, its paint (square roots). */
export const CAR = 11;
/** Where each body's wheels touch the ground, m from its middle: half the track (at the middle of the tread, 0.12 m in from the tyre's outside)
 * and half the wheelbase, as the car generator builds them (off-roader, saloon, hatchback = the off-roader times .93 across and .91 along). */
const WHEELS: readonly (readonly [number, number])[] = [[.867, 1.40], [.815, 1.38], [.867 * .93, 1.40 * .91]];
/** Half the width and half the length of each body, m, as three.js's car generator builds them (off-roader, saloon, hatchback): the body
 * itself, no wider than 0.95 as `ends` reads it; the mirrors reach 0.19 further at their height (room.test.ts). */
export const FOOT: readonly (readonly [number, number])[] = [[.95, 2.3], [.95, 2.25], [.95 * .93, 2.3 * .91]];
/** Which body a car takes: the off-roader where asked for one, else a saloon one time in three by its place in the national grid, else a
 * hatchback. `frame`: the square it stands in. */
export const bodyOf = (x: number, z: number, suv: boolean, frame: { e: number; n: number }) => suv ? 0 : hash(Math.round((x + frame.e) * 100), Math.round((frame.n - z) * 100), 41) < .34 ? 1 : 2;
/** The ground a car covers (./room.ts): at x, z, turned as its `At` (its width along the turn, its length across it). */
export const footOf = (x: number, z: number, turn: number, suv: boolean, frame: { e: number; n: number }): Foot => { const [hu, hv] = FOOT[bodyOf(x, z, suv, frame)]!; return { c: [x, z], u: [Math.cos(turn), Math.sin(turn)], hu, hv }; };
/** m: no car is parked where the ground under its four wheels twists so that a wheel would stand further than this off it (a rigid body
 * touches four points only on ground that does not twist); the spot stays empty (coordinator, 18 December). */
export const TWIST = .03;
/** Where a square's cars stand, as `bodies` names them; each is set on its four wheels, tilted as the plane that fits the ground under them best
 * (coordinator, 18 December: a rigid body, never bent). `frame`: the square being built. */
export class Parking {
  readonly list: number[] = [];
  /** Spots left empty: the ground under the wheels twists more than TWIST. */
  empty = 0;
  constructor(private readonly frame: { e: number; n: number }) {}
  /** A car at a place; `up`: how far above the ground (less than nothing: standing a kerb lower). */
  park(at: At, suv: boolean, colour: string, up = 0) {
    const paint = rgb(colour), lie = (x: number, z: number) => ground(at.x + x * at.C - z * at.S, at.z + x * at.S + z * at.C);
    const body = bodyOf(at.x, at.z, suv, this.frame), [w, l] = WHEELS[body]!;
    let sum = 0, sx = 0, sz = 0, xx = 0, zz = 0, n = 0, twist = 0; for (const x of [-w, w]) for (const z of [-l, l]) { const h = lie(x, z); sum += h; sx += x * h; sz += z * h; xx += x * x; zz += z * z; twist += x * z > 0 ? h : -h; n++; }
    if (Math.abs(twist) / 4 > TWIST) { this.empty++; return; }   // each wheel would stand a quarter of the twist off the best plane
    this.list.push(body, at.x, sum / n + up, at.z, at.C, at.S, sx / xx, sz / zz, ...paint.map((c) => Math.sqrt(Math.max(0, c))));
  }
}
/** The look of `solid` (./look.ts) for copies of a body: each copy turned, set on its ground and given its paint, which only the painted points take. Its normals are only turned, as if the body were bent onto the ground point by point. */
export function carLook<M extends THREE.Material>(m: M): M {
  const make = m.onBeforeCompile, key = m.customProgramCacheKey(), normals = THREE.ShaderChunk.defaultnormal_vertex, turned = normals.replace("mat3 im = mat3( instanceMatrix );", "mat3 im = mat3( instanceMatrix ); im[ 0 ].y = 0.0; im[ 2 ].y = 0.0;");
  if (turned === normals) throw new Error("three.js's normal chunk has changed: cars would lean their light with the ground");
  m.onBeforeCompile = (s, r) => { make.call(m, s, r); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float painted;").replace("#include <color_vertex>", "vColor = vec4( 1.0 ); vColor.rgb *= color;\n#ifdef USE_INSTANCING_COLOR\n vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, painted );\n#endif").replace("#include <defaultnormal_vertex>", turned); };
  m.customProgramCacheKey = () => key + "|cars"; return m;
}
/** m: half a wheel's height, near enough for all three bodies. */
export const HUB = .36;
/** `carLook` for cars that drive: each copy's wheels turned about their middles (`drive`.x, rad) and its brake lamps lit (`drive`.y, 0 or 1). */
export function drivingLook<M extends THREE.Material>(m: M): M {
  const make = m.onBeforeCompile, key = m.customProgramCacheKey(), roll = (v: string, from: string) => `if ( hub.x > 0.0 ) { vec2 q = ${v}.yz${from}; float c = cos( drive.x ), s = sin( drive.x ); ${v}.yz = vec2( c * q.x - s * q.y, s * q.x + c * q.y )${from.replace("-", "+")}; }`;
  m.onBeforeCompile = (s, r) => { make.call(m, s, r); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 hub; attribute vec2 drive;").replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${roll("objectNormal", "")}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${roll("transformed", " - hub.xy")}\nvColor.rgb += hub.z * drive.y * vec3( 1.9, .07, .04 );`); };
  m.customProgramCacheKey = () => key + "|driving"; return m;
}
/** A piece's cars as copies of the bodies: one set of copies for each body it has. */
export function copies(list: Float32Array, bodies: THREE.BufferGeometry[], look: THREE.Material): THREE.InstancedMesh[] {
  const out: THREE.InstancedMesh[] = [], m = new THREE.Matrix4();
  for (let k = 0; k < bodies.length; k++) {
    let n = 0; for (let q = 0; q < list.length; q += CAR) if (list[q] === k) n++; if (!n) continue;
    const t = new THREE.InstancedMesh(bodies[k]!, look, n), paint = new Float32Array(n * 3); let c = 0;
    for (let q = 0; q < list.length; q += CAR) { if (list[q] !== k) continue; const [, x, y, z, C, S, a, b, r, g, bl] = list.subarray(q, q + CAR) as unknown as number[]; m.set(C!, 0, -S!, x!, a!, 1, b!, y!, S!, 0, C!, z!, 0, 0, 0, 1); t.setMatrixAt(c, m); paint.set([r!, g!, bl!], c * 3); c++; }
    t.instanceColor = new THREE.InstancedBufferAttribute(paint, 3); t.computeBoundingSphere(); out.push(t);
  }
  return out;
}
