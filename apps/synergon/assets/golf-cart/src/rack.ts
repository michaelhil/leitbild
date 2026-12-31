// What stands at the back: the rack with its tray, straps and basket, and two golf bags with their clubs. One builder makes both bags, each from numbers of its own.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh, Part } from "../../../generator/kit.ts";
import { bar, lattice } from "../../../generator/lattice.ts";
import { cross, deg, dot, matMul, norm, rotationAxis, rotationRpy, sub, translation, xformPoint, type Mat4, type Vec2, type Vec3 } from "../../../generator/math.ts";
import { dense, frame, ribbon, softRect, type Surface } from "../../../generator/panels.ts";
import { aim, bends, polar, TAU, turned } from "../../../generator/skin.ts";

/** A closed section carried round a closed line: `at` says where point j of the section lies at place i. */
const sweep = (k: Kit, n: number, m: number, at: (i: number, j: number) => Vec3, crease?: number): Mesh => {
  const tris: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const [a, b, c, d] = [i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + ((j + 1) % m), i * m + ((j + 1) % m)]; tris.push(a, b, c, a, c, d); }
  return k.shade(Array.from({ length: n * m }, (_, q) => at(Math.floor(q / m), q % m)), tris, { orient: true, crease });
};
/** A smooth line through points, `n` pieces from one to the next. */
const smooth = (p: Vec3[], n: number): Vec3[] => [...p.slice(0, -1).flatMap((b, i) => { const a = p[Math.max(0, i - 1)]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!; return Array.from({ length: n }, (_, q) => { const t = q / n; return [0, 1, 2].map((v) => b[v]! + ((c[v]! - a[v]!) * t + (2 * a[v]! - 5 * b[v]! + 4 * c[v]! - d[v]!) * t * t + (3 * b[v]! - a[v]! - 3 * c[v]! + d[v]!) * t * t * t) / 2) as Vec3; }); }), p.at(-1)!];

/** The bag's form: `at` finds a place on its cloth by the angle round it, the height and how far out; `stand` puts what was made about its foot into the well. */
function form(c: Ctx, side: 1 | -1) {
  const which = side > 0 ? 0 : 1, high = (c.arr("bags.high") as Vec2)[which], rings = c.arr("bag.rings") as Vec3[], soft = c.arr("bag.soft") as [number, number, number, number][], creases = c.arr("bag.creases") as [number, number, number, number, number][], long = c.p("bag.crease_long"), rises = c.p("bag.rises");
  const [x, y, z] = c.arr("bags.at") as Vec3, floor = z + (c.arr("rack.tray") as number[])[4]! + c.p("rack.wedge"), lean = c.p("bags.lean"), turn = (c.arr("bags.turn") as Vec2)[which];
  const half = (h: number): Vec2 => { const t = Math.max(0, Math.min(1, h / high)), i = Math.max(1, rings.findIndex((r) => r[0] >= t)), [p, q] = [rings[i - 1]!, rings[i]!], s = (t - p[0]) / (q[0] - p[0]), w = s * s * (3 - 2 * s); return [p[1] + (q[1] - p[1]) * w, p[2] + (q[2] - p[2]) * w]; };
  const cloth = (a: number, h: number) => { const t = h / high, still = Math.min(1, Math.max(0, t * 8), Math.max(0, (1 - t) * 8)); return still * (soft.reduce((s, [r, n, wind, from]) => s + r * Math.sin(n * a + wind * h + from + which * 2), 0)
    - creases.reduce((s, [d, at, slope, deep, wide]) => { const q = (((a - deg(d) - which) % TAU) + TAU * 3 / 2) % TAU - TAU / 2, along = q * half(h)[1], off = h - at - slope * along; return s + deep * Math.exp(-((off / wide) ** 2) - (along / long) ** 2); }, 0)); };
  const lift = (px: number, h: number) => h + rises * px * Math.max(0, h / high) ** 4;
  const at = (a: number, h: number, d: number, plain = false): Vec3 => { const [p, q] = half(h), e = d + (plain ? 0 : cloth(a, h)), px = (p + e) * Math.cos(a); return [px, side * (q + e) * Math.sin(a), lift(px, h)]; };
  /** A flat drawing laid on the bag about the angle `a0`: metres round it, height. */
  const on = (a0: number): Surface => (q, h, d) => at(a0 + (2 * q) / (half(h)[0] + half(h)[1]), h, d);
  const stand: Mat4 = matMul(translation([x, side * y, floor]), rotationRpy([0, -lean, turn]));
  return { high, half, at, on, lift, stand, which, side, foot: [x, side * y, floor] as Vec3, lean, held: ((c.arr("rack.rail") as Vec2)[1] - floor) / Math.cos(lean) };
}
type Form = ReturnType<typeof form>;

/** Webbing along a line that is told on the bag by `S`: it turns by `twist` on its way; the answer draws it from one place to another with a section [across, out]. */
function webbing(k: Kit, line: Vec3[], S: Surface, side: number, twist: (i: number) => number) {
  const at = line.map(([q, h, d]) => S(q, h, d)), m = line.length - 1, axes = line.map(([q, h, d], i): [Vec3, Vec3] => {
    const along = norm(sub(at[Math.min(m, i + 1)]!, at[Math.max(0, i - 1)]!)), by = 1 / 99, raw = sub(S(q + by, h, d), S(q - by, h, d)), over = dot(raw, along), across = norm([0, 1, 2].map((v) => raw[v]! - along[v]! * over) as Vec3), out = cross(along, across).map((v) => v * side) as Vec3, [s, o] = [Math.sin(twist(i)), Math.cos(twist(i))];
    return [across.map((v, j) => v * o + out[j]! * s) as Vec3, out.map((v, j) => v * o - across[j]! * s) as Vec3]; });
  return (from: number, to: number, cut: (i: number) => Vec2[]) => k.loft(Array.from({ length: to - from + 1 }, (_, j) => { const i = from + j, [a, o] = axes[i]!; return cut(i).map(([u, w]) => [0, 1, 2].map((v) => at[i]![v]! + a[v]! * u + o[v]! * w) as Vec3); }), { crease: 40 });
}

/** A full pocket on the bag, its zip and the zip's puller. */
function pocket(c: Ctx, f: Form, [a, half, h0, h1, deep, round]: number[]): { cloth: Mesh; zip: Mesh[] } {
  const { kit } = c, S = f.on(deg(a!)), outline = dense(softRect(-half!, h0!, half!, h1!, round!, 4), half! / 3), mid = (h0! + h1!) / 2, swell = c.arr("bag.swell") as Vec2[], n = outline.length;
  const drawn = (s: number) => outline.map(([q, h]): Vec2 => [q * s, mid + (h - mid) * (1 - ((1 - s) * half! * 2) / (h1! - h0!))]);
  const pts: Vec3[] = [], tris: number[] = []; for (const [s, d] of swell) for (const [q, h] of drawn(s)) pts.push(S(q, h, d * deep!));
  for (let j = 0; j + 1 < swell.length; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, [p, q] = [j * n, (j + 1) * n]; tris.push(p + i, p + k, q + k, p + i, q + k, q + i); }
  const last = (swell.length - 1) * n, top = pts.push(S(0, mid, swell.at(-1)![1] * deep!)) - 1, under = pts.push(S(0, mid, swell[0]![1] * deep!)) - 1; for (let i = 0; i < n; i++) { const k = (i + 1) % n; tris.push(last + i, last + k, top, k, i, under); }
  const [w, out, from] = c.arr("bag.zip") as Vec3, [ring, d] = swell[3]!, line = drawn(ring).filter(([, h]) => h > h0! + (h1! - h0!) * from), [pw, pl, pt] = c.arr("bag.puller") as Vec3, end = line[0]!, lie = d * deep!;
  return { cloth: kit.shade(pts, tris, { orient: true, crease: 80 }), zip: [ribbon(line, w, S, lie - out, lie + out), ribbon([[end[0], end[1] + pt], [end[0], end[1] - pl]], pw, S, lie + out - pt / 2, lie + out + pt / 2)] };
}

/** A club, its shaft along Z and its head above nought, the toe toward X; `up`: how much of the shaft to draw. */
function club(c: Ctx, kind: number, size: number, up: number, bright: boolean): { steel: Mesh[]; dark: Mesh[]; knit: Mesh[]; light: Mesh[] } {
  const { kit } = c, [sn, hn] = c.arr("clubs.faces") as Vec2, [sr, deep] = c.arr("clubs.shaft") as Vec2, [hr, hl, fr, fl] = c.arr("clubs.hosel") as [number, number, number, number], sink = hr, shaft = (to: number) => kit.translate(bar(sr, up + deep + to, sn), [0, 0, -up - deep]);
  if (!kind) {
    const rings = c.arr("clubs.cover") as Vec3[], bands = c.arr("clubs.cover_bands") as number[], [ribs, high, z0, z1] = c.arr("clubs.cover_ribs") as [number, number, number, number], [br, bz, bn] = c.arr("clubs.bobble") as Vec3, n = ribs * 2;
    const ring = ([z, r, x]: Vec3): Vec3[] => Array.from({ length: n }, (_, i) => { const p = polar((r + (i % 2 ? high * Math.max(0, Math.min(1, (z1 - z) / (z1 - z0))) : 0)) * size, (i / n) * TAU, z * size); return [p[0] + x * size, p[1], p[2]]; });
    const band = bands.slice(1).map((b, i) => kit.loft(rings.slice(bands[i]!, b + 1).map(ring), { crease: 40 }));
    return { steel: [], dark: [shaft(rings[1]![0] * size)], knit: band.filter((_, i) => i % 2), light: [...band.filter((_, i) => i % 2 === 0), kit.translate(kit.sphere(br * size, { segments: bn }), [rings.at(-1)![2] * size, 0, bz * size])] };
  }
  const lie = (c.arr("clubs.lie") as Vec3)[kind - 1]!, [s, o] = [Math.sin(lie), Math.cos(lie)], put = (u: number, v: number, w: number): Vec3 => [(u * s + v * o) * size, w * size, (u * o - v * s) * size];
  const neck = [kit.translate(bar(hr, hl - sink, hn), [0, 0, -hl])], sleeve = kit.translate(bar(fr, fl, hn), [0, 0, -hl - fl + sr / 4]), base = shaft(-hl - sr);
  if (kind === 1) return { steel: neck, dark: [base, kit.loft((c.arr("clubs.hybrid_up") as Vec2[]).map(([v, g]) => { const line = c.arr("clubs.hybrid") as Vec2[], m = line.reduce((t, p): Vec2 => [t[0] + p[0] / line.length, t[1] + p[1] / line.length], [0, 0] as Vec2); return line.map(([u, w]) => put(m[0] + (u - m[0]) * g, v, m[1] + (w - m[1]) * g)); }), { crease: 60 })], knit: [], light: [sleeve] };
  if (kind === 3) {
    const [high, e] = c.arr("clubs.putter_high") as Vec2, line = c.arr(bright ? "clubs.putter" : "clubs.mallet") as Vec2[], inn = kit.offsetOutline(line, e), head = kit.loft(([[inn, 0], [line, e], [line, high - e], [inn, high]] as [Vec2[], number][]).map(([l, v]) => l.map(([u, w]) => put(u, v, w - (hr * 3) / 2))));
    return { steel: [base, ...neck, ...(bright ? [head] : [])], dark: [sleeve, ...(bright ? [] : [head])], knit: [], light: [] };
  }
  // an iron, cut across from heel to toe: a flat face, a straight leading edge, a heavy sole and a thin blade above it
  const slope = Math.tan(c.p("clubs.loft")), [b0, b1, m0, m1, edge] = c.arr("clubs.iron_back") as [number, number, number, number, number], lay = (u: number, v: number, w: number) => put(u, v, v * slope + w - hr);
  const cut = ([u, v0, v1, t]: number[]) => { const g = Math.min(1, (v1! - v0!) / (m1 * 2)); return ([[v0! + edge, 0], [v0!, edge], [v0! + edge / 4, t! - edge], [v0! + edge, t!], [v0! + m0 * g, t! - edge / 2], [v0! + m1 * g, b1], [v1! - edge / 2, b0], [v1!, b0 - edge], [v1! - edge / 4, 0]] as Vec2[]).map(([v, w]) => lay(u!, v, w)); };
  const [u0, u1, low, pitch, wide, out] = c.arr("clubs.lines") as [number, number, number, number, number, number], groove = (v: number) => kit.loft([u0, u1].map((u) => ([[v, -out], [v + wide, -out], [v + wide, out], [v, out]] as Vec2[]).map(([h, w]) => lay(u, h, w))));
  return { steel: [base, ...neck, kit.loft((c.arr("clubs.iron") as number[][]).map(cut), { crease: 28 })], dark: [sleeve, ...Array.from({ length: c.p("clubs.line_count") }, (_, i) => groove(low + i * pitch))], knit: [], light: [] };
}

function bag(c: Ctx, side: 1 | -1): Part[] {
  const { kit } = c, f = form(c, side), left = side > 0, H = f.high, [n, rows] = c.arr("bag.faces") as Vec2, collar = c.arr("bag.collar") as Vec2[], top = H + collar[1]![1], around = (section: Vec2[], base: number, plain: boolean) => sweep(kit, n, section.length, (i, j) => f.at((i / n) * TAU, base + section[j]![1], section[j]![0], plain), 40);
  const body = kit.loft(Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: n }, (_, i) => f.at((i / n) * TAU, (top * r) / rows, 0))), { crease: 80 });
  // ---- the collar, what lies in it, and the bars that keep the clubs apart
  const lid = H - c.p("bag.lid"), inner = collar[0]![0] / 2, [dr, dz] = c.arr("bag.divider") as Vec2, [p, q] = f.half(H), bars = c.arr("bag.dividers") as number[], few = (c.arr("clubs.faces") as Vec2)[0];
  const dark = [around(c.arr("bag.foot") as Vec2[], 0, true), around(collar, H, true), kit.loft([lid - dr, lid].map((h) => Array.from({ length: n }, (_, i) => f.at((i / n) * TAU, h, inner, true)))),
    ...bars.map((x) => { const y = q * Math.sqrt(1 - (x / p) ** 2); return kit.tubePath([[x, -y, f.lift(x, H) - dz - dr], [x, y, f.lift(x, H) - dz - dr]], dr, { segments: few }); }), kit.tubePath([[-p, 0, f.lift(-p, H) - dz - dr], [p, 0, f.lift(p, H) - dz - dr]], dr - dz / 2, { segments: few })];
  const light = [around(c.arr("bag.piping") as Vec2[], H, true)], cloth = [body], steel: Mesh[] = [], knit: Mesh[] = [];
  for (const one of c.arr(left ? "bag.left" : "bag.right") as number[][]) { const { cloth: m, zip } = pocket(c, f, one); cloth.push(m); light.push(...zip); }
  // ---- handle behind, shoulder strap at the side
  const behind = f.on(TAU / 2); dark.push(kit.tubePath(smooth((c.arr("bag.handle") as Vec3[]).map(([a, h, d]) => behind(a, h, d)), 3), c.p("bag.handle_radius"), { segments: few + 1 }));
  const slung = deg((c.arr("bag.sling_at") as Vec2)[f.which]!), S = (q: number, h: number, d: number) => f.at(slung + (2 * q) / (f.half(h)[0] + f.half(h)[1]), h, d, true), hang = c.arr("bag.sling") as Vec3[], line = smooth(hang, 5), m = line.length - 1;
  const [ww, wt, pw, pt, pe] = c.arr("bag.sling_size") as [number, number, number, number, number], [p0, p1] = (c.arr("bag.sling_pad") as Vec2).map((t) => Math.round(t * m)) as Vec2, [turns, often] = c.arr("bag.sling_twist") as Vec2, strip = webbing(kit, line, S, side, (i) => deg(turns) * Math.sin((i / m) * often * TAU) * Math.sin((i / m) * TAU / 2));
  const run = line.map((_, i) => line.slice(1, i + 1).reduce((t, b, j) => t + Math.hypot(b[0] - line[j]![0], b[1] - line[j]![1], b[2] - line[j]![2]), 0)), full = (i: number) => { const t = Math.min(1, Math.min(run[i]! - run[p0]!, run[p1]! - run[i]!) / pe); return pw / 2 - (pe / 2) * (1 - Math.sqrt(t * (2 - t))); };
  dark.push(strip(0, m, () => [[-ww / 2, 0], [ww / 2, 0], [ww / 2, wt], [-ww / 2, wt]]), strip(p0, p1, (i) => { const w = full(i), t = pt * (1 / 2 + (w / pw)), lie = (wt - t) / 2; return [[-w + t / 4, lie], [w - t / 4, lie], [w, lie + t / 4], [w, lie + (t * 3) / 4], [w - t / 4, lie + t], [-w + t / 4, lie + t], [-w, lie + (t * 3) / 4], [-w, lie + t / 4]]; }));
  const [lw, lh, lr, l0, l1] = c.arr("bag.sling_loop") as [number, number, number, number, number], [tw, tl, ti] = c.arr("bag.sling_tab") as Vec3;
  for (const [end, way] of [[hang[0]!, 1], [hang.at(-1)!, -1]] as [Vec3, number][]) { const [q, h] = end; steel.push(frame(softRect(q - lw / 2, h - lh / 2, q + lw / 2, h + lh / 2, lr, 2), softRect(q - lw / 2 + lr, h - lh / 2 + lr, q + lw / 2 - lr, h + lh / 2 - lr, lr / 4, 2), S, l0, l1)); dark.push(ribbon([[q, h - way * lh / 4], [q, h + way * tl]], tw, S, -ti, l0 + lr / 4)); }
  // ---- a towel on the left one
  if (left) {
    const [ta, tw, h0, h1] = c.arr("towel.at") as [number, number, number, number], [off, fold, waves, thick] = c.arr("towel.folds") as [number, number, number, number], [nu, nv] = c.arr("towel.net") as Vec2, gather = c.p("towel.gather"), [rr, rw, ro] = c.arr("towel.ring") as Vec3, S = f.on(deg(ta)), here = S(0, h1, ro);
    light.push(lattice(nu, nv, (i, j, s) => { const v = j / nv, u = i / nu - 1 / 2, open = Math.min(1, v * 2), w = tw * (gather + (1 - gather) * open * (2 - open)); return S(u * w, h1 - (h1 - h0) * v * (1 - u * u / 9), off + (fold * (1 + Math.sin(u * waves * TAU + v + 1))) / 2 * ((1 + open) / 2) + (s ? thick : 0)); }, { crease: 70 }));
    steel.push(aim(kit, turned(kit, Array.from({ length: 5 }, (_, i): Vec2 => [rr + rw * Math.cos((i / 5) * TAU), rw * Math.sin((i / 5) * TAU)]), few * 2), [here[0], here[1], here[2] + rr / 2], [here[1], -here[0], 0]));
  }
  // ---- the clubs
  for (const [kind, x, y, up, tx, ty, toe, size] of c.arr(left ? "clubs.left" : "clubs.right") as [number, number, number, number, number, number, number, number][]) {
    const to = matMul(translation([x, y, f.lift(x, H)]), matMul(rotationRpy([-deg(ty), deg(tx), 0]), matMul(rotationAxis([0, 0, 1], deg(toe)), translation([0, 0, up])))), one = club(c, kind, size, up, left), set = (l: Mesh[]) => l.map((e) => kit.transform(e, to));
    steel.push(...set(one.steel)); dark.push(...set(one.dark)); knit.push(...set(one.knit)); light.push(...set(one.light));
  }
  const own = left ? "bag_navy" : "bag_red", stand = (l: Mesh[]) => kit.transform(kit.merge(l), f.stand);
  return [kit.part(own, stand(cloth)), kit.part("trim_dark", stand([...dark, ...(left ? [] : knit)])), kit.part("seat_piping", stand(light)), kit.part("club_steel", stand(steel)), ...(left ? [kit.part("bag_red", stand(knit))] : [])];
}

export const components: GroupModule["components"] = {
  C_golf_bag_left: (c) => bag(c, 1),
  C_golf_bag_right: (c) => bag(c, -1),

  C_bag_rack: (c) => {
    const { kit } = c, [round, few] = c.arr("rack.faces") as Vec2, [foot, head] = c.arr("rack.posts") as [Vec3, Vec3], [rx, rz, rr, bend] = c.arr("rack.rail") as [number, number, number, number], [ci, co, ch] = c.arr("rack.clamp") as Vec3, sunk = c.p("rack.sunk"), t = (rz - foot[2]) / (head[2] - foot[2]), post: Vec3 = [foot[0] + (head[0] - foot[0]) * t, foot[1] + (head[1] - foot[1]) * t, rz], up: Vec3 = [head[0] - foot[0], head[1] - foot[1], head[2] - foot[2]];
    // ---- the rail across the posts, its clamps, and what holds the two rests
    const corner: Vec3 = [rx, post[1] - bend, rz], start = [0, 1, 2].map((i) => post[i]! + ((corner[i]! - post[i]!) * ci) / Math.hypot(corner[0] - post[0], bend)) as Vec3, flip = ([x, y, z]: Vec3): Vec3 => [x, -y, z];
    const rail = kit.tubePath(bends([start, corner, flip(corner), flip(start)], bend, 4), rr, { segments: round }), clamp = aim(kit, kit.translate(turned(kit, [[ci, 0], [co, 0], [co, ch], [ci, ch]], round), [0, 0, -ch / 2]), post, up);
    const [x0, x1, half, r, thick] = c.arr("rack.tray") as [number, number, number, number, number], floor = (c.arr("bags.at") as Vec3)[2], [count, rw, rh, pitch] = c.arr("rack.ribs") as [number, number, number, number], edge = c.arr("rack.seat") as Vec2[], n = (c.arr("bag.faces") as Vec2)[0];
    const rubber = [kit.translate(kit.extrude(softRect(x0, -half, x1, half, r, 5), thick + sunk, { bevelTop: rh }), [0, 0, floor - sunk]), ...Array.from({ length: count }, (_, i) => kit.translate(kit.box(x1 - x0 - r, rw, rh + sunk, { bevel: sunk }), [(x0 + x1) / 2, (i - (count - 1) / 2) * pitch, floor + thick - sunk]))], bright: Mesh[] = [], dark = [rail, clamp, kit.mirrorY(clamp)];
    const [r0, r1, high, reach] = c.arr("rack.cradle") as [number, number, number, number], [aw, ah] = c.arr("rack.arm") as Vec2, [s0, s1, sw, from] = c.arr("rack.strap") as [number, number, number, number], [bl, bw, bf, bt, ba] = c.arr("rack.buckle") as [number, number, number, number, number], [tl, to] = c.arr("rack.tail") as Vec2;
    for (const side of [1, -1] as const) {
      const f = form(c, side), stand = (m: Mesh) => kit.transform(m, f.stand), h = f.held, arc = (a0: number, a1: number, m: number, w: number, d0: number, d1: number) => lattice(m, 1, (i, j, s) => f.at(deg(a0 + ((a1 - a0) * i) / m), h + (j - 1 / 2) * w, s ? d1 : d0));
      const foot0 = f.foot, near = foot0[0] - h * Math.sin(f.lean) + f.half(h)[0] + r1 / 2;
      // the seat for its foot: a wedge on the tray, as the bag leans, with a raised edge
      const wedge = [true, false].map((low) => Array.from({ length: n }, (_, i): Vec3 => { const q = xformPoint(f.stand, f.at((i / n) * TAU, 0, edge[1]![0] - sunk, true)); return low ? [q[0], q[1], floor + thick - sunk] : q; }));
      rubber.push(kit.loft(wedge), stand(sweep(kit, n, edge.length, (i, j) => f.at((i / n) * TAU, edge[j]![1], edge[j]![0], true), 40)));
      rubber.push(stand(arc(-reach, reach, round * 2, high, r0, r1)), stand(arc(from, TAU / deg(1) - from, n, sw, s0, s1)));
      dark.push(kit.translate(kit.box(rx - near, aw, ah, { bevel: sunk * 2 }), [(rx + near) / 2, foot0[1], rz - ah / 2]));
      const S = f.on(deg(ba)), hole = bf * 2;
      bright.push(stand(frame(softRect(-bl / 2, h - bw / 2, bl / 2, h + bw / 2, bf / 2, 2), softRect(hole / 2 - bl / 2, h - bw / 2 + hole / 2, bl / 2 - hole / 2, h + bw / 2 - hole / 2, bf / 4, 2), S, s0, bt)), stand(ribbon([[0, h - bw / 2 + bf / 2], [0, h + bw / 2 - bf / 2]], bf / 2, S, s1, bt + sunk)));
      rubber.push(stand(ribbon([[-bl / 4, h], [bl / 2, h], [bl / 2 + tl / 2, h - sunk * 2], [bl / 2 + tl, h - tl / 9]], sw - hole / 4, S, s1 + to / 4, s1 + to)));
    }
    // ---- the basket
    const [b0, b1, by, z0, z1, wr] = c.arr("rack.basket") as [number, number, number, number, number, number], [levels, across, along, hook] = c.arr("rack.wires") as [number, number, number, number], line = softRect(b0, -by, b1, by, (b1 - b0) / 4, 2);
    const loop = (z: number, r: number) => sweep(kit, line.length, few, (i, j) => { const a = line[(i + line.length - 1) % line.length]!, b = line[(i + 1) % line.length]!, p = line[i]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = (j / few) * TAU, o = r * Math.cos(w); return [p[0] + ((b[1] - a[1]) / l) * o, p[1] - ((b[0] - a[0]) / l) * o, z + r * Math.sin(w)]; }, 80), wire = (p: Vec3[]) => kit.tubePath(p, wr / 2 + wr / 5, { segments: few });
    dark.push(...Array.from({ length: levels + 2 }, (_, i) => loop(z0 + ((z1 - z0) * i) / (levels + 1), i > levels ? wr : wr / 2 + wr / 5)), ...Array.from({ length: across }, (_, i) => { const y = ((i + 1) / (across + 1) - 1 / 2) * 2 * by; return wire([[b0, y, z1], [b0, y, z0], [b1, y, z0], [b1, y, z1]]); }), ...Array.from({ length: along }, (_, i) => { const x = b0 + ((b1 - b0) * (i + 1)) / (along + 1); return wire([[x, -by, z1], [x, -by, z0], [x, by, z0], [x, by, z1]]); }),
      ...[hook, -hook].flatMap((y) => [b0, b1].map((x) => kit.tubePath([[x, y, z1 - wr], [rx + Math.sign(x - rx) * rr, y, rz]], wr, { segments: few }))));
    return [kit.part("frame_dark", ...dark), kit.part("mat_dark", ...rubber), kit.part("alloy", ...bright)];
  },
};
