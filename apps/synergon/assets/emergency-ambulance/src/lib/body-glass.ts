// Windscreen and cab windows: clear glass in a black rim, laid on the skin. The sheet is open behind all three; the rim reaches through it,
// so that from inside no cut edge of the sheet shows.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { drawnIn, type Surface } from "../../../../generator/panels.ts";
import { rounded, type Corner } from "../../../../generator/skin.ts";
import { band as edged, pane } from "./body-laid.ts";
import { outerFace } from "./body-shell.ts";
import type { BodySkin } from "./body-skin.ts";

type Has = Pick<Ctx, "p" | "arr">;
/** Where along the profile the skin's middle passes a height, between two of its corners. */
export function level(skin: BodySkin, z: number, from: number, to: number): number { let a = skin.mark(from), b = skin.mark(to); for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (skin.point(m).p[1] > z) a = m; else b = m; } return a; }
/** The windscreen's upper and lower edge as metres along the profile. */
export const screen = (c: Has, skin: BodySkin): Vec2 => { const [z, foot] = c.arr("body.windscreen") as Vec2; return [level(skin, z, 2, 4), skin.mark(4) - foot]; };

const cabWindows = (c: Has) => c.arr("body.cab_glass") as unknown as Corner[][];
/** A glass's outline with its corners `by` further out (in, when negative), rounded with `r` or as the glass is. */
const around = (o: Corner[], by: number, r?: number) => rounded(drawnIn(o.map(([x, z]): Vec2 => [x, z]), -by).map(([x, z], i): Corner => [x, z, r ?? o[i]![2]]), true, 0);
/** The hole in the sheet behind the cab windows of one side, x and z, halfway under their seal: its lower and its upper edge from the rear,
 *  two corners of each window. */
export function cabHole(c: Has): { low: Vec2[]; high: Vec2[] } {
  const [, out] = c.arr("body.cab_seal") as Vec2, o = cabWindows(c).map((w) => drawnIn(w.map(([x, z]): Vec2 => [x, z]), -out));
  return { low: o.flatMap((w) => [w[1]!, w[2]!]), high: o.flatMap((w) => [w[0]!, w[3]!]) };
}

/** A ring between two outlines of as many points, one round the other, with points at most `step` apart along both. */
function ring(inner: Vec2[], outer: Vec2[], step: number, at: Surface, d0: number, d1: number, only: { face?: 1 }): Mesh {
  const lines: Vec2[][] = [[], []];
  inner.forEach((p, i) => { const q = inner[(i + 1) % inner.length]!, n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); [inner, outer].forEach((line, m) => { const s = line[i]!, e = line[(i + 1) % line.length]!; for (let k = 0; k < n; k++) lines[m]!.push([s[0] + ((e[0] - s[0]) * k) / n, s[1] + ((e[1] - s[1]) * k) / n]); }); });
  return edged(lines[1]!, lines[0]!, at, d0, d1, only);
}

export function glass(c: Has, skin: BodySkin): { clear: Mesh[]; rim: Mesh[] } {
  const e = c.p("body.profile_ease"), [under, rim, out] = c.arr("body.glass_depth") as [number, number, number], [across, along, few, apart, close] = c.arr("body.glass_grid") as [number, number, number, number, number], front: Surface = (q, u, d) => skin.wrap(u, q, d);
  // [half width, along the profile] above and below, with round corners: seen from the front
  const [, , h0, h1, r] = c.arr("body.windscreen") as [number, number, number, number, number], [top, foot] = screen(c, skin), shield = (u0: number, w0: number, u1: number, w1: number, q: number): Corner[] => [[-w0, u0, q], [w0, u0, q], [w1, u1, q], [-w1, u1, q]];
  const [c0, c1, w0, w1, cr] = c.arr("body.cowl") as [number, number, number, number, number], whole = shield(top, h0, foot, h1, r), cowl = pane(rounded(shield(foot + c0, w0, skin.mark(4) + c1, w1, cr), true, 0), front, under, out, across, close, e, undefined, outerFace(c));
  // black printed on the windscreen's edge, down through the sheet; round the cab windows a seal of rubber, down to the cab's lining
  const [outside, inside] = c.arr("body.screen_rim") as Vec2, band = ring(around(whole, -inside), around(whole, outside, r + outside), along, front, under - c.p("body.sheet"), rim, outerFace(c)), [wide, , deep, corner] = c.arr("body.cab_seal") as [number, number, number, number];
  const sides = ([1, -1] as const).flatMap((sign) => cabWindows(c).map((o) => ({ clear: pane(rounded(o, true, 0), skin.side(sign), under, out, few, apart, e, undefined, outerFace(c)), rim: ring(rounded(o, true, 0), around(o, wide, corner), apart, skin.side(sign), -deep, rim, outerFace(c)) })));
  return { clear: [pane(rounded(whole, true, 0), front, under, out, across, along, e, undefined, outerFace(c)), ...sides.map((s) => s.clear)], rim: [band, cowl, ...sides.map((s) => s.rim)] };
}
