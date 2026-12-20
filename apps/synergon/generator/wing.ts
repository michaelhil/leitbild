// Wings and tails for everything that flies on a wing: closed solids through a few aerofoil sections, with taper, sweep, rise and twist. Every size is an
// argument or a share of one. A wing runs along +y with its nose towards +x; the other half is its mirror image (kit.mirrorY), a tail is turned into its place by
// whoever draws it. What can move on its own, or has another colour, is a piece of its own: pieces side by side only touch.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec3 } from "./math.ts";
import { mix } from "./skin.ts";

/** The wing at one place along its span. */
export interface Section { y: number; /** The front edge. */ x: number; /** The chord line at a quarter of the chord. */ z: number; chord: number; /** The greatest thickness. */ thick: number; /** Nose up, rad. */ twist?: number }
export interface Wing { /** From the root out, y rising. */ sections: readonly Section[]; /** How far the middle line is bent up, as a share of the chord. */ camber: number; /** Points along each side of a section. */ points: number }
/** Part of a wing: from where to where along the span, and which share of the chord, from the front edge (0) to the rear edge (1). What begins behind the front edge is a flap: its nose is round. */
export interface Piece { span: readonly [number, number]; chord?: readonly [number, number] }

/** Half the thickness between front edge and rear edge, as a share of the whole: the four-digit section of the textbooks, its last term a little smaller, so that
 *  the rear edge keeps a tenth: thin, but not nothing. */
const half = (u: number) => 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u ** 2 + 0.2843 * u ** 3 - 0.0936 * u ** 4);
const ROUND = 4;                  // steps of a flap's nose
const TURN = Math.PI / 180;       // between two sections that are twisted against each other there is one more for every degree: flat strips would cut the solid short

/** The section at any place along the span, straight between its neighbours. */
export function section(w: Wing, y: number): Required<Section> {
  const s = w.sections, at = s.findIndex((q) => q.y >= y - 1e-9), i = at < 0 ? s.length - 1 : Math.max(1, at), a = s[i - 1]!, b = s[i]!, t = (y - a.y) / (b.y - a.y);
  return { y, x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), chord: mix(a.chord, b.chord, t), thick: mix(a.thick, b.thick, t), twist: mix(a.twist ?? 0, b.twist ?? 0, t) };
}
/** A point of the wing: `u` the share of the chord from the front edge, `side` 1 on the upper side, -1 on the lower, 0 on the middle line between them. */
export function point(w: Wing, y: number, u: number, side: number): Vec3 {
  const s = section(w, y), c = Math.cos(s.twist), q = Math.sin(s.twist), dx = (0.25 - u) * s.chord, dz = 4 * w.camber * u * (1 - u) * s.chord + side * half(u) * s.thick;
  return [s.x - 0.25 * s.chord + dx * c - dz * q, y, s.z + dx * q + dz * c];
}
/** How long a flap's round nose is, as a share of the chord: half as long as the flap is thick there. So its axis lies that far behind where it begins. */
export function nose(w: Wing, y: number, from: number): number { const s = section(w, y); return (half(from) * s.thick) / s.chord; }

function ring(w: Wing, y: number, from: number, to: number): Vec3[] {
  const n = w.points, r = from > 0 ? nose(w, y, from) : 0, at: [u: number, full: number][] = [];
  for (let i = 1; i <= ROUND && r > 0; i++) { const a = (Math.PI * i) / (2 * ROUND); at.push([from + r * (1 - Math.cos(a)), Math.sin(a)]); }
  // close together at the front edge, so that it is round, and wider towards the rear
  for (let i = 1; i <= n; i++) at.push([r > 0 ? mix(from + r, to, i / n) : to * (i / n) ** 2.2, 1]);
  return [...at.map(([u, f]) => point(w, y, u, f)).reverse(), point(w, y, from, 0), ...at.map(([u, f]) => point(w, y, u, -f))];
}
/** One closed solid of the wing: smooth along the span and round the front edge, sharp at the rear edge, where it is cut and at its ends. */
export function piece(k: Kit, w: Wing, p: Piece): Mesh {
  const [a, b] = p.span, [from, to] = p.chord ?? [0, 1];
  if (!(a < b && from >= 0 && from < to && to <= 1)) throw new Error(`wing: a piece from ${a} to ${b} along the span, ${from} to ${to} of the chord`);
  const all = w.sections.flatMap((s, i) => { const next = w.sections[i + 1]; if (!next) return [s.y]; const n = Math.max(1, Math.ceil(Math.abs((next.twist ?? 0) - (s.twist ?? 0)) / TURN - 1e-6)); return Array.from({ length: n }, (_, j) => mix(s.y, next.y, j / n)); });
  const places = [a, ...all.filter((y) => y > a + 1e-6 && y < b - 1e-6), b];
  return k.loft(places.map((y) => ring(w, y, from, to)), { crease: 55 });
}

/** Where a flap turns, as a joint has it: the place, the turn about z, then the rise about x; the flap's axis is then y. */
export interface Hinge { pos: Vec3; yaw: number; rise: number }
/** A mesh of the whole machine, as it has to be drawn in the frame of that joint. */
export const inHinge = (k: Kit, m: Mesh, h: Hinge): Mesh => k.rotate(k.rotate(k.translate(m, [-h.pos[0], -h.pos[1], -h.pos[2]]), [0, 0, 1], -h.yaw), [1, 0, 0], -h.rise);
