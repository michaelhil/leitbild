// How high a railway track lies. It is drawn as flat pieces, a band of ballast and a rail on each side of its middle; near by with its sleepers. Laid on the
// ground of its middle alone, one of the two rails sank wherever the ground falls across the line (12 % of the track at Ski, 9 % at Sandvika).
import type { P } from "./data.ts";
/** m: half the band of the sleepers, the middle of a rail from the track's, how high the band and the rails stand over the bed, a near piece's
 * length, the most the bed is lifted over the ground of its middle, and how far the band's edge may stand over the ground without ballast under it. */
export const TRACK = { half: 1.25, rail: .75, band: .1, top: .2, piece: 3, lift: .5, clear: .25, /** m from one sleeper to the next, half of one along the track, and its top over the bed. */ every: .6, sleeper: .12, tie: .15 };
/** Where sleepers lie on a piece from `s` to `t` metres of its line, metres from the piece's beginning: evenly along the whole line, whatever pieces it is cut into. */
export const sleepers = (s: number, t: number): number[] => { const out: number[] = []; for (let k = Math.ceil(s / TRACK.every - 1e-9); k * TRACK.every < t - 1e-9; k++) out.push(k * TRACK.every - s); return out; };
const AROUND: P[] = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4) * TRACK.half, Math.sin(k * Math.PI / 4) * TRACK.half]);
/** The bed's height at a place of the line: the highest ground within half a sleeper of it, but no more than `lift` over its middle. That is a
 * slope of 40 %; what stands higher is a wall or a cutting beside the line (9 m at Lysaker), not what it lies on. It asks for no direction, so
 * two pieces that meet there, also in a bend or on the line between two squares, lie equally high. */
export const bedAt = ([x, z]: P, ground: (x: number, z: number) => number) => { const middle = ground(x, z); return Math.min(middle + TRACK.lift, AROUND.reduce((h, [a, b]) => Math.max(h, ground(x + a, z + b)), middle)); };
/** Whether a piece from `a` to `e`, its bed at `ya` and `yb`, stands clear of the ground on one side (1: the right of its way, -1: the left), so that
 * ballast is drawn there. On level ground it does not: ballast there would be a bank across the road at every level crossing. */
export const hangs = (a: P, e: P, ya: number, yb: number, side: 1 | -1, ground: (x: number, z: number) => number) => { const o = side * TRACK.half / Math.hypot(e[0] - a[0], e[1] - a[1]), x = -(e[1] - a[1]) * o, z = (e[0] - a[0]) * o, over = (p: P, y: number) => y + TRACK.band - ground(p[0] + x, p[1] + z); return Math.max(over(a, ya), over(e, yb)) > TRACK.clear; };
