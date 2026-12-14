// What is drawn on the skin: shut lines of cab doors, bonnet, left side door and fuel flap, handles, the side door's rail, beads in the
// roof, and the stripe of green and white squares.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { dense, drawnIn, panel, ribbon, softRect, type Surface } from "../../../../generator/panels.ts";
import { rounded, type Corner } from "../../../../generator/skin.ts";
import { pane } from "./body-laid.ts";
import type { BodySkin } from "./body-skin.ts";
import { level } from "./body-glass.ts";

type Has = Pick<Ctx, "p" | "arr">; type Four = [number, number, number, number]; type Five = [number, number, number, number, number];
const SIDES = [1, -1] as const;

export function seams(c: Has, skin: BodySkin): Mesh[] {
  const [width, d0, d1, step, close] = c.arr("body.seam") as Five, [R, from, to, n] = c.arr("body.cab_door_arch") as Four, hub = (c.arr("body.arch") as unknown as Vec2[])[0]![1], [belt0, belt1] = c.arr("body.shoulder") as Vec2, cells = c.p("body.belt_cells");
  // a line over the shoulder has points where the shell's rows are, so that it bends with them
  const rows = Array.from({ length: cells + 1 }, (_, k) => belt0 + ((belt1 - belt0) * k) / cells), crossing = (o: Vec2[]) => o.flatMap((p, i) => { const q = o[(i + 1) % o.length]!; return [p, ...rows.filter((z) => (z - p[1]) * (z - q[1]) < 0).sort((a, b) => Math.abs(a - p[1]) - Math.abs(b - p[1])).map((z): Vec2 => [p[0] + ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]), z])]; });
  const line = (o: Vec2[], at: Surface, closed = true) => ribbon(closed ? crossing(dense(o, step)) : dense(o, close, true), width, at, d0, d1, { closed });
  const arch = Array.from({ length: n + 1 }, (_, k): Corner => { const a = ((from + ((to - from) * k) / n) * Math.PI) / 180; return [skin.axle + R * Math.cos(a), hub + R * Math.sin(a)]; }), door = rounded([...(c.arr("body.cab_door") as unknown as Corner[]), ...arch, ...(c.arr("body.cab_door_front") as unknown as Corner[])], true, 0);
  const [back, h0, h1, z, r] = c.arr("body.bonnet") as Five, u0 = skin.mark(4) + back, u1 = level(skin, z, 5, 8), [x0, x1, z0, z1, q] = c.arr("body.left_door") as Five, [fx, fz, fa, fb, fr] = c.arr("body.fuel_flap") as Five;
  // the joint over the bumper runs level: metres across and a height, laid on the nose
  const [high, beside, lip, near] = c.arr("body.nose_line") as Four, halved = (a: number, b: number, low: (m: number) => boolean) => { for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (low(m)) a = m; else b = m; } return a; };
  const nose: Surface = (a, v, d) => skin.wrap(halved(skin.mark(5), skin.length, (u) => skin.wrap(u, a, 0)[2] > v), a, d), end = halved(beside, skin.axle, (a) => nose(a, high, 0)[0] > lip);
  return [...SIDES.map((s) => line(door, skin.side(s))), line(rounded([[u0, h0], [u1, h1, r], [u1, -h1, r], [u0, -h0]], false, 0), skin.wrap, false), ...SIDES.map((s) => ribbon(dense([[s * beside, high], [s * end, high]], near, true), width, nose, d0, d1)), line(softRect(x0, z0, x1, z1, q), skin.side(1)), line(softRect(fx - fa, fz - fb, fx + fa, fz + fb, fr, 3), skin.side(1))];
}

/** Handles of the doors that are drawn shut, in a dark hollow each, and the rails of the side doors. */
export function fittings(c: Has, skin: BodySkin): Mesh[] {
  const [x, z, a, b] = c.arr("body.cab_handle") as Four, [ga, gb, g0, g1, gr] = c.arr("body.cab_grip") as Five, side = c.arr("body.side_handle") as Vec2, [under, rim] = c.arr("body.glass_depth") as Vec2;
  const places: [Surface, Vec2][] = [...SIDES.map((s): [Surface, Vec2] => [skin.side(s), [x, z]]), [skin.side(1), side]], [d0, d1, edge] = c.arr("body.rail_depth") as [number, number, number];
  return [
    ...places.flatMap(([at, [px, pz]]) => [panel(dense(softRect(px - a, pz - b, px + a, pz + b, b, 4), a), at, under, rim), panel(dense(softRect(px - ga, pz - gb, px + ga, pz + gb, gb, 3), ga), at, g0 - g1, g1, { bevel: gr })]),
    ...SIDES.map((s) => { const [r0, r1, low, high] = c.arr(s > 0 ? "body.rail_left" : "body.rail") as Four; return panel(softRect(r0, low, r1, high, edge, 1), skin.side(s), d0, d1, { bevel: edge }); }),
  ];
}

/** Fields pressed into the plain left wall and the door in it. */
export function fields(c: Has, skin: BodySkin): Mesh[] {
  const [z0, z1, r, high, slope] = c.arr("body.field") as Five, [, , few, apart] = c.arr("body.glass_grid") as Four;
  return (c.arr("body.fields") as unknown as Vec2[]).map(([x0, x1]) => { const foot = softRect(x0, z0, x1, z1, r); return pane(drawnIn(foot, slope), skin.side(1), -high, high, few, apart, c.p("body.profile_ease"), foot); });
}

/** Beads pressed into the roof, their ends sloped like their sides. */
export function ribs(c: Has, skin: BodySkin): Mesh[] {
  const [x0, x1, half, high, slope] = c.arr("body.ribs") as Five, along = [x0, x0 + slope, x1 - slope, x1].map(skin.over), across = [-half, slope - half, half - slope, half];
  return (c.arr("body.rib_places") as number[]).map((y) => lattice(3, 3, (i, j, s) => skin.wrap(along[i]!, y + across[j]!, s ? (i % 3 && j % 3 ? high : 0) : -high)));
}

/** The stripe: square number n from the rear axle is green when n is even, as on the doors. */
export function stripe(c: Has, skin: BodySkin): { green: Mesh[]; white: Mesh[] } {
  const [low, tall, size] = c.arr("layout.stripe") as [number, number, number], [d0, d1] = c.arr("body.stripe_depth") as Vec2, out = { green: [] as Mesh[], white: [] as Mesh[] };
  SIDES.forEach((sign) => (c.arr(sign > 0 ? "body.stripe_left" : "body.stripe_right") as unknown as Vec2[]).forEach(([from, to]) => {
    for (let n = Math.floor(from / size); n * size < to; n++) { const a = Math.max(from, n * size), b = Math.min(to, (n + 1) * size), at = skin.side(sign), m = a > skin.axle - 2 * size ? 2 : 1; (n % 2 ? out.white : out.green).push(lattice(m, 1, (i, j, s) => at(a + ((b - a) * i) / m, low + tall * j, s ? d1 : d0))); }
  }));
  return out;
}
