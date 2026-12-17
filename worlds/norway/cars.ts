// Parked cars. The shapes come from three.js's own city example (MIT); the paint, the panes, the lamps and the plates are ours.
import { ground } from "./data.ts"; import { hash } from "./region.ts"; import { At, rgb, type Batch, type C3 } from "./town.ts";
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
const shade = (c: C3, y: number): C3 => { const k = Math.max(.22, Math.min(1, (y - .22) / .42)); return [c[0] * k, c[1] * k, c[2] * k]; };
const spoke = (y: number, z: number): C3 => { const r = Math.hypot(y, z), t = Math.round(Math.atan2(y, z) / (Math.PI / 12)), v = r < .03 ? .30 : ((t % 4) + 4) % 4 < 2 ? .34 : .045; return [v, v, v * 1.02]; };
/** Draws cars into a batch: an off-roader, a saloon or, most often, a hatchback (the off-roader's shape made smaller). Darker towards the sill, spokes in its wheels, and the dark that always lies under a car. `frame`: the square being built. */
export const parker = (shapes: [CarShape, CarShape], frame: { e: number; n: number }) => {
  const of = shapes.map(ends);
  return (b: Batch, at: At, suv: boolean, colour: string, up = 0) => {
    const lie = (x: number, z: number) => ground(x, z) + up, saloon = !suv && hash(Math.round((at.x + frame.e) * 100), Math.round((frame.n - at.z) * 100), 41) < .34, g = shapes[saloon ? 1 : 0]!, [kx, ky, kz] = suv || saloon ? [1, 1, 1] as const : [.93, .87, .91] as const, first = b.pos.length / 3, paint = rgb(colour), axle = saloon ? 1.38 : 1.40, hub = saloon ? .35 : .39;
    const put = (x: number, y: number, z: number) => { const q = at.p(x, y, z); q[1] += lie(q[0], q[2]) - at.y; return q; };
    for (let i = 0; i < g.p.length / 3; i++) { const x = g.p[i * 3]!, y0 = g.p[i * 3 + 1]!, z = g.p[i * 3 + 2]!, up2 = g.n[i * 3 + 1]!, k = Math.round(g.id[i]!), col: C3 = k === 1 ? pane(up2, y0) : k === 2 ? [.018, .018, .019] : k === 3 ? spoke(y0 - hub, Math.abs(z) - axle) : k === 4 ? [.03, .03, .032] : shade(paint, y0), nx = g.n[i * 3]!, nz = g.n[i * 3 + 2]!; b.v(put(x * kx, y0 * ky, z * kz), [nx * at.C - nz * at.S, up2, nx * at.S + nz * at.C], 0, 0, col, 0, y0 * ky * 1.2, 9, k === 1 ? 1 : k === 2 ? 0 : .8); } for (const i of g.ix) b.idx.push(first + i);
    const e0 = of[saloon ? 1 : 0]!, e = { front: e0.front, z0: e0.z0 * kz, z1: e0.z1 * kz, wide: e0.wide * kx, y: e0.y * ky }, under = b.pos.length / 3; for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) b.v(put(x * (e.wide - .04), .02, z > 0 ? e.z1 - .12 : e.z0 + .12), [0, 1, 0], 0, 0, [.011, .011, .012], 0, 0, 9, 0); b.idx.push(under, under + 1, under + 2, under, under + 2, under + 3);
    for (const s of [-1, 1] as const) {
      const z0 = (s < 0 ? e.z0 : e.z1) + s * .012, W = e.wide, flat = (x0: number, y0: number, x1: number, y1: number, c: C3, out = 0) => { const n = b.pos.length / 3; for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) b.v(put(x, y, z0 + s * out), [-s * at.S, 0, s * at.C], 0, 0, c, 0, y * 1.2, 9, .6); s > 0 ? b.idx.push(n, n + 1, n + 2, n, n + 2, n + 3) : b.idx.push(n, n + 2, n + 1, n, n + 3, n + 2); };
      const lamp = (m: number, a: number, c: number, y0: number, y1: number, k: C3, out: number) => flat(Math.min(m * a, m * c), e.y + y0, Math.max(m * a, m * c), e.y + y1, k, out);
      for (const m of [-1, 1]) if (s === e.front) { lamp(m, W - .1, W - .46, -.075, .06, [.03, .032, .036], 0); lamp(m, W - .13, W - .27, -.05, .035, [.62, .64, .66], .004); lamp(m, W - .30, W - .43, -.045, .02, [.30, .31, .33], .004); lamp(m, W - .12, W - .34, -.40, -.31, [.02, .02, .022], 0); } else { lamp(m, W - .1, W - .42, -.07, .08, [.20, .010, .010], 0); lamp(m, W - .13, W - .25, -.045, .0, [.42, .05, .03], .004); }
      if (s === e.front) { flat(-W + .5, e.y - .065, W - .5, e.y + .03, [.016, .016, .018], .002); for (const y of [-.035, .005]) flat(-W + .52, e.y + y - .005, W - .52, e.y + y + .005, [.10, .10, .105], .004); }
      flat(-.27, e.y - .245, .27, e.y - .125, [.60, .60, .58], .006); flat(-W + .17, e.y - .43, W - .17, e.y - .28, [.026, .026, .028], -.004);
    }
  };
};
