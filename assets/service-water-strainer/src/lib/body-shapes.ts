// Shapes the body and the cover both use: the dished ends, the swing bolts' blocks, small ball valves, flanges, nuts. No sizes in here:
// every size comes from the parameters, through the callers.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import { type Vec2, type Vec3, add, cross, mul, norm } from "../../../../generator/math.ts";
import { type Corner, Skin, TAU, aim, hex, rounded, turned } from "../../../../generator/skin.ts";
import { web } from "../../../../generator/lattice.ts";

/** The shell: outer radius, wall, depth of a dished end outside, the joint, and where the body's straight wall ends below. */
export function shell(c: Ctx) {
  const R = c.p("shell.diameter") / 2, t = c.p("shell.wall"), D = R * c.p("shell.dish"), zB = c.p("stack.bottom"), zJ = c.p("stack.joint");
  return { R, t, Ri: R - t, D, zB, zK: zB + D, zJ, zKd: zJ + c.p("dome.wall"), e: c.p("shell.edge"), w: c.p("shell.weld"), flange: c.arr("shell.flange") as Vec2 };
}
/** Height of a dished end at radius r: its outside (inner = false) or inside, below (sign -1) or above (+1) the knuckle at zk. */
export function dished(c: Ctx, zk: number, sign: 1 | -1, inner = false) {
  const s = shell(c), a = inner ? s.Ri : s.R, b = inner ? s.D - s.t : s.D;
  return (r: number) => zk + sign * b * Math.sqrt(Math.max(0, 1 - (r / a) * (r / a)));
}
/** The swing bolts' angles. */
export const boltAngles = (c: Ctx) => Array.from({ length: c.p("bolts.count") }, (_, i) => c.p("bolts.start") + (i / c.p("bolts.count")) * TAU);
/** Points of a half circle round (x, y), from angle a0 to a1, n steps. */
const arc = (x: number, y: number, r: number, a0: number, a1: number, n: number): Corner[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });

/** Plates welded to the shell for a swing bolt, in its own frame (x out from the axis, y across, z up), from z0 up by h, a slot for the
 *  bolt between them. `fork`: each with a notch for the pin at height zp, open outwards, and a web that joins them against the shell;
 *  else a pair of lugs whose tops the nut bears on, narrower below. */
export function boltBlock(c: Ctx, k: Kit, z0: number, h: number, fork: boolean, zp = 0): Mesh {
  const { R, e } = shell(c), x0 = R - c.p("dome.gap"), x1 = c.p("blocks.reach"), slot = c.p("blocks.slot") / 2, xb = c.p("bolts.circle") / 2, cheek = c.p("blocks.cheek");
  const pair = (outline: Corner[]) => { const side = (y: number) => k.translate(web(rounded(outline), cheek), [0, y, 0]); return [side(slot + cheek / 2), side(-slot - cheek / 2)]; };
  if (!fork) return k.merge(...pair([[x0, z0], [x1, z0 + h / 3, e], [x1, z0 + h, e], [x0, z0 + h]]));
  // two cheeks, each with a notch for the pin, and the web that joins them against the shell
  const pin = (c.arr("bolts.pin_size")[0]! + c.p("dome.gap")) / 2, wb = c.p("blocks.web");
  return k.merge(...pair([[x0, z0], [x1, z0, e], [x1, zp - pin, e / 2], ...arc(xb, zp, pin, -Math.PI / 2, -3 * Math.PI / 2, 8), [x1, zp + pin, e / 2], [x1, z0 + h, e], [x0, z0 + h]]), k.translate(k.box(wb, 2 * slot, h, { bevel: e / 2 }), [x0 + wb / 2, 0, z0]));
}

/** The welds of a shell: round where a dished end meets it, `zs`, and along it at seam_angle from z0 to z1; low beads of lens section. */
export function seams(c: Ctx, k: Kit, zs: number, z0: number, z1: number): Mesh {
  const { R } = shell(c), [, sw, sh] = c.arr("shell.seam") as Vec3, lens = (u: number): Vec2[] => [[R - sh, u - sw / 2], [R + sh / 2, u - sw / 4], [R + sh, u], [R + sh / 2, u + sw / 4], [R - sh, u + sw / 2]];
  const along = k.rotate(k.translate(k.extrude(lens(0).map(([x, y]): Vec2 => [x, -y]), z1 - z0), [0, 0, z0]), [0, 0, 1], c.p("shell.seam_angle"));
  return k.merge(turned(k, lens(zs).map(([r, z]): Vec2 => [r, z]).reverse(), 96), along);
}

/** A small ball valve on a pipe of outside diameter d, its middle at p, along `dir`; the lever lies along `lever`. Body with its two
 *  ends, and the handle: stem, nut and lever. Its proportions are small.valve and small.valve_shape, over d. */
export function ballValve(c: Ctx, k: Kit, p: Vec3, dir: Vec3, lever: Vec3, d: number): { body: Mesh; handle: Mesh } {
  const [long, wide, arm] = (c.arr("small.valve") as number[]).map((v) => v * d) as Vec3, [end, endL, stemD, lw, lt] = (c.arr("small.valve_shape") as number[]).map((v) => v * d), L = long / 2, B = wide / 2;
  const prof = rounded([[0, -L], [end / 2, -L, lt / 2], [end / 2, -L + endL], [B, -L + endL + lt, endL], [B, L - endL - lt, endL], [end / 2, L - endL], [end / 2, L, lt / 2], [0, L]], false);
  const body = aim(k, k.revolve(prof, { segments: 20, crease: 40 }), p, dir);
  const up = norm(cross(dir, norm(lever))), x = norm(lever), y = cross(up, x);
  // the stem stands out of the body square to the pipe; the flat lever lies along `lever`
  const top = add(p, mul(up, B + endL)), stem = aim(k, k.cylinder(stemD / 2, B + endL, { segments: 10 }), p, up), nut = aim(k, hex(k, stemD * 2, lt * 2), add(p, mul(up, B + endL - lt * 2)), up);
  const bar = k.box(arm, lw, lt, { bevel: lt / 3 }), toWorld = (m: Mesh): Mesh => {
    const P: number[] = [], N: number[] = [];
    for (let i = 0; i < m.positions.length; i += 3) for (let j = 0; j < 3; j++) {
      P.push(top[j]! + x[j]! * m.positions[i]! + y[j]! * m.positions[i + 1]! + up[j]! * m.positions[i + 2]!);
      N.push(x[j]! * m.normals[i]! + y[j]! * m.normals[i + 1]! + up[j]! * m.normals[i + 2]!);
    }
    return { positions: P, normals: N, indices: m.indices.slice() };
  };
  return { body, handle: k.merge(toWorld(k.translate(bar, [arm / 2 - lw / 2, 0, 0])), stem, nut) };
}

/** A slip-on flange on the end of a pipe: hub, ring with bolt holes, raised face; its back at p, looking along `dir`. */
export function flange(k: Kit, p: Vec3, dir: Vec3, bore: number, hub: Vec2, ring: number[], holes: { count: number; pitch: number; radius: number }, e: number, seg: number): Mesh {
  const [out, thick, face, rise] = ring as [number, number, number, number], [hubD, hubL] = hub, Rf = out / 2, rh = hubD / 2, rf = face / 2, z1 = hubL + thick;
  // the flange with its holes, and the raised face on it as a ring of its own (the face round each hole must be seen whole from the hole)
  const m = turned(k, rounded([[bore, 0], [rh, 0, e / 2], [rh, hubL, e / 2], [Rf, hubL, e], [Rf, z1, e], [bore, z1]]), seg, { holes: { ...holes, sides: 12 } });
  const raised = turned(k, rounded([[bore, z1 - e / 3], [rf, z1 - e / 3], [rf, z1 + rise, e / 3], [bore, z1 + rise]]), seg);
  return aim(k, k.rotate(k.merge(m, raised), [0, 0, 1], Math.PI / holes.count), p, dir);
}

/** A nut and the thread standing out of it, on a bolt along +z, from z. */
export const nutOn = (k: Kit, z: number, flats: number, h: number, bolt: number, thread: number): Mesh =>
  k.merge(k.translate(hex(k, flats, h), [0, 0, z]), k.translate(k.cylinder(bolt / 2, h + thread, { segments: 16, bevel: bolt / 10 }), [0, 0, z]));

/** An L-shaped angle standing upright, its inner corner at `heel` (x, y), its legs opening outwards at 45 degrees on each side of the
 *  direction `along`; from z0 up to the surface `top(x, y)`. */
export function angleLeg(k: Kit, heel: Vec2, along: number, leg: number, t: number, z0: number, top: (x: number, y: number) => number): Mesh {
  const a: Vec2 = [Math.cos(along + Math.PI / 4), Math.sin(along + Math.PI / 4)], b: Vec2 = [Math.cos(along - Math.PI / 4), Math.sin(along - Math.PI / 4)];
  const at = (u: number, v: number): Vec2 => [heel[0] + a[0] * u + b[0] * v, heel[1] + a[1] * u + b[1] * v];
  const plan = [at(0, 0), at(leg, 0), at(leg, t), at(t, t), at(t, leg), at(0, leg)];
  const s = new Skin(), lo = s.loop(plan.map(([x, y]) => [x, y, z0])), hi = s.loop(plan.map(([x, y]) => [x, y, top(x, y)]));
  s.strip(lo, hi);
  for (let i = 1; i + 1 < plan.length; i++) { s.tri(lo[0]!, lo[i + 1]!, lo[i]!); s.tri(hi[0]!, hi[i]!, hi[i + 1]!); }
  return s.solid(k);
}
