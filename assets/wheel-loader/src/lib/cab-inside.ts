// What is in the cab: dashboard with vents and column, consoles, switches on the right post, seat with its pads and belt, small levers.
// The dashboard is laid along the cab's skin, so it is told by the same places on the plan; the seat is drawn in its own frame.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { lattice } from "../../../../generator/lattice.ts";
import { ribbon, softBox, softRect } from "../../../../generator/panels.ts";
import { aim } from "../../../../generator/skin.ts";
import { ahead, bar, block, plate } from "./plain.ts";
import { level, type Shell } from "./cab-shell.ts";
import { facing } from "./cab-body.ts";

/** A line from above and behind, as the parts in the cab's side view are given. */
const side = (c: Ctx, key: string): Vec2[] => (c.arr(key) as Vec2[]).map((p) => [ahead(c, p[0]), level(c, p[1])]);
/** The wheel's frame: from its middle, `down` along the column. */
export const column = (c: Ctx) => { const t = c.p("wheel_column.tilt"); return (down: number): Vec3 => [Math.sin(t) * down, 0, -Math.cos(t) * down]; };

/** The dashboard's section at a place: the one in the middle and the one at its ends, mixed as the glass's edge rises. `k` may lie between two points. */
function section(c: Ctx, s: Shell): (u: number, k: number, out?: number) => Vec3 {
  const mid = c.arr("dash.middle") as Vec2[], end = c.arr("dash.side") as Vec2[], knots = c.arr("cab.sill") as Vec2[], low = Math.min(...knots.map((p) => p[1])), high = knots[0]![1];
  return (u, k, out = 0) => {
    const w = Math.max(0, Math.min(1, (s.sill(u) - low) / (high - low))), p = (i: number): Vec2 => { const j = Math.max(0, Math.min(mid.length - 1, i)); return [end[j]![0] + (mid[j]![0] - end[j]![0]) * w, end[j]![1] + (mid[j]![1] - end[j]![1]) * w]; };
    const i = Math.min(mid.length - 2, Math.floor(k)), t = k - i, a = p(i), b = p(i + 1), q = p(Math.round(k) === k ? k - 1 : i), r = p(Math.round(k) === k ? k + 1 : i + 1), l = Math.hypot(r[0] - q[0], r[1] - q[1]);
    return s.at(u, a[1] + (b[1] - a[1]) * t + ((r[0] - q[0]) / l) * out, -(a[0] + (b[0] - a[0]) * t - ((r[1] - q[1]) / l) * out));
  };
}
export function dash(c: Ctx, s: Shell): { shell: Mesh[]; black: Mesh[] } {
  const k = c.kit, at = section(c, s), [from, to] = c.arr("dash.span") as Vec2, n = (c.arr("dash.middle") as Vec2[]).length - 1, t = c.p("dash.thick"), [half, wall, on] = c.arr("dash.sunk") as Vec3, z = (c.arr("cab.sill") as Vec2[])[0]![1], open = s.placeAside(half, z);
  const us = [...s.places(to, -open).slice(0, -1), ...s.places(-open, open).slice(0, -1), ...s.places(open, from)], shell = lattice(us.length - 1, n, (i, j, d) => at(us[i]!, j, d ? 0 : -t), { open: (i, j) => j === 1 && Math.abs(us[i]! + us[i + 1]!) / 2 < open, crease: 60 });
  const cheeks = [1, -1].map((m) => plate(c, side(c, "dash.cheek"), m * half, m * (half + wall)));
  const [r, ri, h, deep, b] = c.arr("dash.vent") as number[], vents = (c.arr("dash.vents") as number[]).flatMap((u) => {
    const o = at(u, 3 / 2), e = 1 / 50, p = at(u + e, 3 / 2), q = at(u, 3 / 2 + e), a = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], x = [a[1]! * d[2]! - a[2]! * d[1]!, a[2]! * d[0]! - a[0]! * d[2]!, a[0]! * d[1]! - a[1]! * d[0]!], m = Math.sign(x[2]!), up: Vec3 = [x[0]! * m, x[1]! * m, x[2]! * m];
    const ring = k.revolve([[0, -h! / 2], [r!, -h! / 2], [r!, h! / 5], [r! - h! / 5, h!], [ri!, h!], [ri!, 0], [0, 0]], { segments: 24 });
    const blades = [-1, 0, 1].map((i) => { const y = i * ri! * 0.55, w = Math.sqrt(ri! ** 2 - y * y); return block(c, y - b! * 2, y + b! * 2, -w, w, -b! / 2, h! - deep!, b! / 2); }); return [ring, ...blades].map((g) => aim(k, g, o, up));
  });
  const [cr, long, Cr, Ch] = c.arr("dash.column") as number[], [wx, wz] = c.arr("wheel_column.centre") as Vec2, way = column(c), start = (c.arr("wheel_column.bellows") as number[])[3]!, on3 = (d: number): Vec3 => { const p = way(d); return [ahead(c, wx) + p[0], 0, level(c, wz) + p[2]]; }, gap = c.p("cab.joint");
  const cap = (u: number, v: number) => k.loft([u, v].map((p) => Array.from({ length: n + 1 }, (_, i) => at(p, i, i && i < n ? -t / 2 : 0))));   // closes the shell at both ends
  const [px, , pz, ph, pw, pt] = c.arr("screen.small") as number[], [edge, deep2, soft] = c.arr("dash.pod") as Vec3, pr = (c.arr("screen.frame") as number[])[0]! + edge, lean = c.p("screen.small_lean");
  const pod = k.translate(k.rotate(k.rotate(k.extrude(softRect(-ph! / 2 - edge, -pw! / 2 - edge, ph! / 2 + edge, pw! / 2 + edge, pr, 5), deep2, { bevelBottom: soft }), [0, 1, 0], Math.PI / 2), [0, 1, 0], lean), [ahead(c, px!) + (pt! + gap) * Math.cos(lean), 0, level(c, pz!) - (pt! + gap) * Math.sin(lean)]);
  return { shell: [shell, cap(from, from - t * 4), cap(to, to + t * 4)], black: [plate(c, side(c, "dash.tray"), -half - wall - on, half + wall + on), pod, ...cheeks, ...vents, bar(c, on3(start + Ch! / 2), on3(long!), cr!, 24), bar(c, on3(start + gap), on3(start + Ch!), Cr!, 32)] };
}

/** The switches on the right post with the key under them: black, and the small grey box. */
export function switches(c: Ctx, s: Shell): { black: Mesh[]; grey: Mesh[] } {
  const k = c.kit, on = facing(c, s), [w, h, t, soft] = c.arr("rocker.size") as number[], lean = c.p("rocker.rock"), put = (m: Mesh, a: number, z: number, out = 0) => { const p = on(a, z, out); return k.translate(k.rotate(m, [0, 0, 1], p.turn), p.at); };
  const prof: Vec2[] = [[-h! / 2, -t! / 4], [-h! / 2, t! * 0.7], [-h! / 2 + soft!, t!], [0, t! * 0.75], [h! / 2 - soft!, t!], [h! / 2, t! * 0.7], [h! / 2, -t! / 4]];   // from the side [up, out]
  const one = k.translate(k.rotate(k.rotate(k.extrude(prof.map((p): Vec2 => [p[0], p[1]]), w!, { bevel: soft! * 0.7 }), [0, 1, 0], -Math.PI / 2), [0, 0, 1], 0), [w! / 2, 0, 0]);
  const rockers = (c.arr("rocker.rows") as number[]).flatMap((z, i) => (c.arr("rocker.columns") as Vec2).map((a, j) => put(k.rotate(one, [1, 0, 0], (i + j) % 3 ? lean : -lean), a, z)));
  const [z0, z1, bw, bd, lr, lh, kw] = c.arr("rocker.key_box") as number[], [a0, a1] = c.arr("rocker.columns") as Vec2, mid = (a0 + a1) / 2, box = (W: number, H: number, D: number) => k.translate(k.box(W, D, H, { bevel: D / 6 }), [0, D / 2, -H / 2]), lock = k.translate(k.rotate(k.cylinder(lr!, lh! + t! / 4, { segments: 18 }), [1, 0, 0], -Math.PI / 2), [0, bd! - t! / 4, 0]);
  const key = k.translate(k.box(lh!, lr! * 2, kw!, { bevel: lh! / 4 }), [0, bd! + lr!, -kw! / 2]), [g0, g1, gw, gd] = c.arr("rocker.small_box") as number[];
  return { black: [...rockers, put(box(bw!, z1! - z0!, bd!), mid, (z0! + z1!) / 2), put(lock, mid, (z0! + z1!) / 2), put(key, mid, (z0! + z1!) / 2)], grey: [put(box(gw!, g1! - g0!, gd!), mid, (g0! + g1!) / 2)] };
}

/** The pale consoles on the right: the one that carries lever and switch, with its foot, and the one along the wall. */
export function consoles(c: Ctx): { pale: Mesh[]; black: Mesh[] } {
  const k = c.kit, x = ahead(c, (c.arr("seat.place") as Vec2)[0]), [, , , top, y] = c.arr("seat.armrest") as number[], [a, b, w, z0, r, soft] = c.arr("console.box") as number[], [lx, ly] = c.arr("lever.place") as Vec2, [cr, ch] = c.arr("console.collar") as Vec2, half = c.p("console.post_width") / 2, [y0, y1, e] = c.arr("console.shelf_width") as Vec3;
  const [sx, sy] = c.arr("switch.place") as Vec2, [sl, sw, sh] = c.arr("switch.socket") as Vec3;
  return { pale: [k.translate(k.extrude(softRect(a!, -w!, b!, w!, r!, 6), top! - z0!, { bevel: soft! }), [x, -y!, z0!]), plate(c, (c.arr("console.post") as Vec2[]).map((p): Vec2 => [x + p[0], level(c, p[1])]), -y! - half, -y! + half, half / 5), plate(c, side(c, "console.shelf"), -y1, -y0, e)],
    black: [k.translate(k.revolve([[cr * 0.8, -ch], [cr, -ch], [cr, ch * 0.6], [cr - ch * 0.4, ch], [cr * 0.8, ch], [cr * 0.8, -ch]], { segments: 28 }), [x + lx, -y! - ly, top!]), k.translate(k.box(sl, sw, sh * 2, { bevel: sh / 3 }), [x + sx, -y! + sy, top! - sh])] };
}
/** The belt's strap from its reel on the rear wall, in its colour. */
export function belt(c: Ctx): Mesh[] {
  const way = (c.arr("seat.belt") as Vec3[]).map(([x, y, z]): Vec3 => [ahead(c, x), y, level(c, z)]), [w, t, r, long] = c.arr("seat.belt_size") as number[], line: Vec2[] = way.map((p) => [p[0], p[2]]), across = (a: number, b: number, d: number): Vec3 => { const i = a > way[1]![0] ? 1 : 0, p = way[i]!, q = way[i + 1]!; return [a, p[1] + ((q[1] - p[1]) * (a - p[0])) / (q[0] - p[0]) + d, b]; };
  return [ribbon(line, w!, across, 0, t!), bar(c, [way[0]![0], way[0]![1] - long! / 2, way[0]![2]], [way[0]![0], way[0]![1] + long! / 2, way[0]![2]], r!, 20)];
}

/** A padded body: rows along it, each the same section [along, half width, underside, top, hollow]. */
const pad = (c: Ctx, rows: number[][], at: (s: number, y: number, h: number) => Vec3): Mesh => c.kit.loft(rows.map(([s, half, z0, z1, hollow]) => {
  const right = (c.arr("seat.section") as Vec3[]).map(([y, h, w]): Vec2 => [y * half!, z0! + (z1! - z0!) * h - hollow! * w]); return [...right, ...right.slice(1).reverse().map(([y, z]): Vec2 => [-y, z])].map(([y, z]) => at(s!, y, z));
}), { crease: 70 });
/** The seat in its own frame; its heights are above the model's ground. */
export function seat(c: Ctx): Mesh[] {
  const k = c.kit, lean = c.p("seat.back_lean"), [bx, bz] = c.arr("seat.back_foot") as Vec2, back = (s: number, y: number, h: number): Vec3 => [bx - s * Math.sin(lean) + h * Math.cos(lean), y, bz + s * Math.cos(lean) + h * Math.sin(lean)], cushion = c.arr("seat.cushion") as number[][], floor = level(c, (c.arr("cab.levels") as number[])[1]!) + c.p("cab.joint");
  const [hx, hy, r, t, n, deep, plateHalf] = c.arr("seat.foot") as number[], under = Math.min(...cushion.map((q) => q[2]!)), fold = Array.from({ length: 2 * n! + 1 }, (_, i) => { const d = i % 2 ? 0 : deep!, z = floor + t! + ((under + t! / 2 - floor - t!) * i) / (2 * n!); return softRect(-hx! + d, -hy! + d, hx! - d, hy! - d, r!, 3).map((p): Vec3 => [p[0], p[1], z]); });
  const [al, aw, at, az, ay] = c.arr("seat.armrest") as number[], [end, ar] = c.arr("seat.armrest_end") as Vec2, [st, sw, sx, sz] = c.arr("seat.bracket") as number[], half = cushion[3]![1]!;
  const arms = [1, -1].flatMap((m) => [k.translate(softBox(al!, aw!, at!, ar, 3), [end - al! / 2, m * ay!, az! - at!]), k.translate(k.box(sw!, st!, az! - at! - sz! + st!, { bevel: st! / 4 }), [sx!, m * ay!, sz!]), block(c, sx! - sw! / 2, sx! + sw! / 2, m * (half - st! * 2), m * (ay! + st! / 2), sz!, sz! + st!, st! / 4)]);
  const [px, pl, pw, ph] = c.arr("seat.palm") as number[], [p0, p1, pq, pt, pr] = c.arr("seat.palm_plate") as number[], dome = k.loft(Array.from({ length: 6 }, (_, i) => { const a = (i / 5) * (Math.PI / 2) * 0.94, q = Math.cos(a) ** 0.6; return k.circleOutline(1, 24).map((p): Vec3 => [px! + p[0] * pl! * q - pl! * (1 - q) * 0.25, ay! + p[1] * pw! * q, az! + ph! * Math.sin(a)]); }), { crease: 60 });
  return [pad(c, cushion, (x, y, h) => [x, y, h]), pad(c, c.arr("seat.back"), back), pad(c, c.arr("seat.headrest"), back), k.loft(fold, { crease: 30 }), block(c, -plateHalf!, plateHalf!, -hy!, hy!, floor, floor + t!, t! / 4), ...arms, dome, k.translate(k.extrude(softRect(p0!, -pq!, p1!, pq!, pr!, 4), pt!, { bevel: pt! / 5 }), [0, ay!, az! - pt!])];
}

/** A small lever on its pin: a boot with folds, a thin stick, a round head. */
export function lever(c: Ctx, key: string): Mesh[] {
  const k = c.kit, [r, h, head, boot, top, foot, n] = c.arr(key) as number[], fold: Vec2[] = [[0, foot!], ...Array.from({ length: 2 * n! + 1 }, (_, i): Vec2 => { const t = i / (2 * n!); return [boot! + (r! * 1.6 - boot!) * t ** 0.8 - (i % 2 ? r! * 0.5 : 0), foot! + (top! - foot!) * t]; }), [0, top!]];
  return [k.revolve(fold, { segments: 24, crease: 40 }), k.translate(k.cylinder(r!, h! - top!, { segments: 16 }), [0, 0, top!]), k.translate(k.scale(k.sphere(head!, { segments: 24 }), [1, 1, 1.12]), [0, 0, h!])];
}
