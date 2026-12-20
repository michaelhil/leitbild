// Shapes the body and the cover both use: the dished ends, the closure's forks, pins and ears, fillet welds, small ball valves, flanges, nuts. No sizes in here:
// every size comes from the parameters, through the callers.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import { type Vec2, type Vec3, add, cross, mul, norm } from "../../../../generator/math.ts";
import { type Corner, Skin, TAU, aim, eyePlate, hex, rounded, turned } from "../../../../generator/skin.ts";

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
/** Where the inlet points: every other direction round the body is stated from it (pipes.inlet). */
export const inlet = (c: Ctx) => c.p("pipes.inlet");
/** The swing bolts' angles. */
export const boltAngles = (c: Ctx) => Array.from({ length: c.p("bolts.count") }, (_, i) => inlet(c) + c.p("bolts.start") + (i / c.p("bolts.count")) * TAU);
/** Points of an arc round (x, y), from angle a0 to a1, n steps. */
export const arc = (x: number, y: number, r: number, a0: number, a1: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
/** A plate in the x-z plane, `t` thick across y and centred on it, from a mesh made in x-y and pushed up along z. */
const upright = (k: Kit, m: Mesh, t: number): Mesh => k.translate(k.rotate(m, [1, 0, 0], Math.PI / 2), [0, t / 2, 0]);
/** A fillet weld of leg `leg` along the line from `p` to `q`, in the corner between two faces whose outward directions are `u` and `v`. */
export function bead(k: Kit, p: Vec3, q: Vec3, u: Vec3, v: Vec3, leg: number): Mesh {
  const d = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), tri = (o: Vec3): Vec3[] => { const c = [o, add(o, mul(u, leg)), add(o, mul(v, leg))]; return Math.sign(dot(cross(sub(c[1]!, o), sub(c[2]!, o)), d)) > 0 ? c : [c[0]!, c[2]!, c[1]!]; };
  return k.prism(tri(q), tri(p));
}
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** The fork under the body's ring that a swing bolt hangs in, in the bolt's own frame (x out from the axis, y across, z up): two cast
 *  cheeks from the ring's underside down round the pin, each with the pin's hole in a round boss, tapering back to the shell below it; the
 *  web that joins them against the shell; fillet welds where the cheeks meet shell and ring. The pin itself is pin(). */
export function fork(c: Ctx, k: Kit): Mesh {
  const { R, e, w, zJ, flange: [fh, fo] } = shell(c), x0 = R - c.p("dome.gap"), xb = c.p("bolts.circle") / 2, zp = c.p("bolts.pin"), rb = c.p("blocks.boss"), zU = zJ - fh, xf = R + fo;
  const slot = c.p("blocks.slot") / 2, cheek = c.p("blocks.cheek"), z0 = zp - rb - c.p("blocks.lower"), hole = (c.arr("bolts.pin_size")[0]! + c.p("dome.gap")) / 2;
  const outline = rounded([[x0, z0], [xb, zp - rb, e * 4], ...arc(xb, zp, rb, -Math.PI / 2 + 0.2, Math.PI / 2 - 0.2, 10), [xb, zp + rb, e * 3], [xf, zU, e], [x0, zU]]);
  const plate = upright(k, eyePlate(k, outline, [xb, zp], hole, cheek, 20, e / 2), cheek), yc = slot + cheek;
  const cheeks = [-1, 1].map((s) => k.translate(plate, [0, s * (slot + cheek / 2), 0])), wb = c.p("blocks.web");
  const webPlate = k.translate(k.box(wb, 2 * slot, zU - z0 - rb, { bevel: e / 2 }), [x0 + wb / 2, 0, z0 + rb]);
  const welds = [-1, 1].flatMap((s) => [bead(k, [R - e, s * yc, z0 + e * 2], [R - e, s * yc, zU], [1, 0, 0], [0, s, 0], w * 0.6), bead(k, [R, s * yc, zU], [xf - e, s * yc, zU], [0, 0, -1], [0, s, 0], w * 0.6)]);
  return k.merge(...cheeks, webPlate, ...welds);
}

/** The pin a swing bolt turns on, across the fork: a head on one side, a washer and the end of the pin on the other. */
export function pin(c: Ctx, k: Kit): Mesh {
  const [pd, pl] = c.arr("bolts.pin_size") as Vec2, [hd, ht, wt] = c.arr("bolts.pin_ends") as Vec3, side = c.p("blocks.slot") / 2 + c.p("blocks.cheek") + c.p("dome.gap") / 4;
  const across = (m: Mesh, y: number) => k.translate(k.rotate(m, [1, 0, 0], -Math.PI / 2), [c.p("bolts.circle") / 2, y, c.p("bolts.pin")]);
  return k.merge(across(k.cylinder(pd / 2, pl, { segments: 16, bevel: pd / 10 }), -side - ht), across(k.cylinder(hd / 2, ht, { segments: 16, bevel: ht / 3 }), -side - ht), across(k.tube(hd / 2, pd / 2, wt, { segments: 16, bevel: wt / 4 }), side));
}

/** The ear on the cover's ring that a swing bolt swings into, in the bolt's frame: two cast cheeks standing on the ring and leaning out
 *  past its edge to the bolt, their tops the seat of the washer and nut; the web that joins them on the ring; fillet welds to the ring. */
export function ear(c: Ctx, k: Kit): Mesh {
  const { R, e, w, zJ, flange: [fh, fo] } = shell(c), x1 = c.p("blocks.reach"), zF = zJ + fh, xf = R + fo, hs = c.p("blocks.upper"), xb = c.p("bolts.circle") / 2;
  const [wd, wt] = c.arr("bolts.washer") as Vec2, seat = c.p("bolts.nut") - c.arr("bolts.nut_size")[1]! / 2 - wt, slot = c.p("blocks.slot") / 2, cheek = c.p("blocks.cheek"), yc = slot + cheek, x0 = xb - wd / 2 - e;
  const plate = upright(k, k.extrude(rounded([[R, zF], [xf - e, zF, e], [x1, seat - hs, hs / 2], [x1, seat, e * 2], [x0, seat, e * 2], [R, zF + hs, hs / 2]]), cheek, { bevel: e / 2 }), cheek);
  const cheeks = [-1, 1].map((s) => k.translate(plate, [0, s * (slot + cheek / 2), 0])), wb = c.p("blocks.web");
  const webPlate = k.translate(k.box(xf - R - e, 2 * slot, wb, { bevel: e / 2 }), [(R + xf - e) / 2, 0, zF]);
  const welds = [-1, 1].map((s) => bead(k, [R, s * yc, zF], [xf - e, s * yc, zF], [0, 0, 1], [0, s, 0], w * 0.6));
  return k.merge(...cheeks, webPlate, ...welds);
}

/** The welds of a shell: round where a dished end meets it, `zs`, and along it at seam_angle from z0 to z1; low beads of lens section. */
export function seams(c: Ctx, k: Kit, zs: number, z0: number, z1: number): Mesh {
  const { R } = shell(c), [, sw, sh] = c.arr("shell.seam") as Vec3, lens = (u: number): Vec2[] => [[R - sh, u - sw / 2], [R + sh / 2, u - sw / 4], [R + sh, u], [R + sh / 2, u + sw / 4], [R - sh, u + sw / 2]];
  const along = k.rotate(k.translate(k.extrude(lens(0).map(([x, y]): Vec2 => [x, -y]), z1 - z0), [0, 0, z0]), [0, 0, 1], inlet(c) + c.p("shell.seam_angle"));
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
