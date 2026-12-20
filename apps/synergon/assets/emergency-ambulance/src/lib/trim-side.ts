// On the sides, the windscreen and the roof: wheel arch lips, the side step, mirrors, mains inlet, wipers, aerials, white work lights.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { panel, ribbon, softRect } from "../../../../generator/panels.ts";
import { TAU } from "../../../../generator/skin.ts";
import type { BodySkin } from "./body-skin.ts";
import { block, both, of, range, soft, stand, steps, tile } from "./trim-fit.ts";

export function flanks(c: Ctx, skin: BodySkin): Part[] {
  const k = c.kit, { n, a, l } = of(c, "trim"), small = n("small_trim") > 0, left = skin.side(1), b = n("edge"), turn = n("turn_step"), lift = n("lift"), dark: Mesh[] = [], clear: Mesh[] = [], pair: Mesh[] = [], pairClear: Mesh[] = [];
  const onGlass = (c.arr("body.glass_depth") as number[])[2]! + lift / 2;   // what stands on a window or its rim starts here
  // lips round the wheel arches, down to the sill; they reach in over the edge of the body's sheet, whose arch has coarser facets
  (c.arr("body.arch") as [number, number][]).forEach(([R, z], i) => {
    const x = i ? 0 : skin.axle, low = Math.asin((c.p("body.sill") - z) / R); pair.push(k.loft(steps(low, Math.PI - low, n("arch_steps")).map((q) => l("arch_lip").map(([dr, d]) => left(x + (R + dr!) * Math.cos(q), z + (R + dr!) * Math.sin(q), d!)))));
  });
  // side step: a bar under the sill with ribs on the part that stands out, where people tread, on brackets from the frame; only under the
  // side door (on the right, -y): the driver's side has no door for it to serve. Drawn on the left and turned over.
  const [x0, x1, y0, y1, z0, z1] = a("side_step") as [number, number, number, number, number, number], [t0, t1, ribs, rw, rh, r0, r1] = a("side_tread") as [number, number, number, number, number, number, number], [ba, bw, bt] = a("side_step_brackets") as [number, number, number];
  dark.push(k.mirrorY(k.merge(k.place(k.roundedBox(x1 - x0, y1 - y0, z1 - z0, (y1 - y0) / 4, { bevel: b, segments: 2 }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]), ...(small ? steps(r0, r1, ribs - 1).map((y) => block(k, [t0, t1], [y - rw / 2, y + rw / 2], [z1 - rh, z1 + rh])) : []), ...a("side_step_brackets_at").map((x) => block(k, [x - bw / 2, x + bw / 2], [ba, y0 + b], [z0 + b, bt])))));
  // mirrors: a shell that narrows to the front, a pane and a wide-angle pane looking back (bright: the part has no glass), a short arm on a foot
  const [my0, my1, mz0, mz1, mr] = a("mirror") as [number, number, number, number, number], outline = k.roundedRectOutline(my1 - my0, mz1 - mz0, mr, n("mirror_round")), at: Vec3 = [0, (my0 + my1) / 2, (mz0 + mz1) / 2], rpy: Vec3 = [Math.PI / 2, 0, Math.PI / 2];
  pair.push(k.loft(l("mirror_shell").map(([x, s, in_]) => k.ring(outline, [x!, at[1] - in_!, at[2]], { scale: s!, rpy })), { crease: n("mirror_crease") }));
  const back = l("mirror_shell")[0]![0]!, [pm, split, pt] = a("mirror_panes") as [number, number, number]; for (const [lo, hi] of [[mz0 + pm, mz0 + split - pm / 4], [mz0 + split + pm / 4, mz1 - pm]] as const) pairClear.push(panel(softRect(my0 + pm, lo, my1 - pm, hi, mr - pm / 2, 3), (y, z, d) => [back - d, y, z], -pt, pt));
  const arm = l("mirror_arm"), foot = soft(l("mirror_foot"), turn); pair.push(panel(foot, left, onGlass, n("mirror_foot_out")), k.loft(arm.map(([x, z, w, h], i) => k.ring(k.roundedRectOutline(w!, h!, h! / 3, 2), [x!, i ? my0 + mr / 2 : skin.half(x!, z!) + n("mirror_foot_out") / 2, z!], { rpy: [Math.PI / 2, 0, 0] })), { crease: n("mirror_crease") }));
  // white work lights high on the sides
  const [ww, wh, wr, w0, w1, tiles] = a("work_light") as [number, number, number, number, number, number], lit = (x: number, z: number) => { pair.push(tile(left, [x - ww / 2, x + ww / 2], [z - wh / 2, z + wh / 2], lift, w0, b / 2)); range(tiles).forEach((i) => { const p = ww - wr, w = p / tiles, s = x - p / 2 + w * (i + 1 / 2); pairClear.push(tile(left, [s - (w - b) / 2, s + (w - b) / 2], [z - (wh - wr) / 2, z + (wh - wr) / 2], w0 / 2, w1)); }); };
  l("work_lights_at").forEach(([x, z]) => lit(x!, z!));
  // mains inlet: a flap with its hinge, left side only
  const [ix, iy, iz] = a("shore_power") as Vec3, [is, ir, i0, i1] = a("inlet") as [number, number, number, number];
  if (Math.abs(left(ix, iz, i1)[1] - iy) > b / 2) throw new Error(`trim.shore_power: the flap's face is ${left(ix, iz, i1)[1].toFixed(4)} from the middle there, not ${iy}`);
  if (small) dark.push(panel(softRect(ix - is / 2, iz - is / 2, ix + is / 2, iz + is / 2, ir, 2), left, lift, i0), panel(softRect(ix - is / 2 + ir / 2, iz - is / 2 + ir / 2, ix + is / 2 - ir / 2, iz + is / 2 - ir / 2, ir / 2, 2), left, lift, i1, { bevel: b / 2 }), k.place(k.cylinder(ir / 3, is - 2 * ir, { segments: 8 }), [ix - is / 2 + ir, left(ix, iz + is / 2 - ir / 3, i1)[1], iz + is / 2 - ir / 3], [0, TAU / 4, 0]));
  // wipers, parked along the foot of the windscreen, on the glass
  const glassAt = (q: number[]): Vec2 => [skin.over(q[0]!), q[1]!], [ww0, aw, bh, aOut] = a("wiper") as [number, number, number, number];
  for (const [p, tip, b0, b1] of small ? (a("wipers") as unknown as number[][][]) : []) {
    const A = glassAt(p!), T = glassAt(tip!), M: Vec2 = [(A[0] + T[0]) / 2, (A[1] + T[1]) / 2], B0 = glassAt(b0!), B1 = glassAt(b1!);
    dark.push(stand(k, k.cylinder(aw, aOut + b, { segments: 8, bevel: b }), skin.wrap, A[0], A[1], onGlass), ribbon([A, M, T], aw, skin.wrap, bh, aOut), ribbon(steps(0, 1, 4).map((t): Vec2 => [B0[0] + (B1[0] - B0[0]) * t, B0[1] + (B1[1] - B0[1]) * t]), ww0, skin.wrap, onGlass, bh + b / 3));
  }
  // aerials: a short rod that leans back, and a flat one
  const [ax, ay, ar, ah] = a("aerial_foot") as [number, number, number, number], rod = l("aerial") as [number, number, number][]; const [footFaces, rodFaces, flatFaces] = a("aerial_faces") as [number, number, number];
  dark.push(stand(k, k.cylinder(ar, ah, { segments: footFaces, radiusTop: ar / 2 }), skin.wrap, skin.over(ax), ay, lift), k.tubePath(rod.map(([x, z]): Vec3 => [ax + x, ay, skin.wrap(skin.over(ax), ay, 0)[2] + z]), rod.map((q) => q[2]), { segments: rodFaces }));
  const [px, py, pr, ph] = a("aerial_flat") as [number, number, number, number]; dark.push(stand(k, k.cylinder(pr, ph, { segments: flatFaces, radiusTop: pr * (1 - ph), bevel: b }), skin.wrap, skin.over(px), py, lift));
  dark.push(both(k, ...pair)); clear.push(both(k, ...pairClear));
  return [k.part("trim_dark", ...dark), k.part("lamp_clear", ...clear)];
}
