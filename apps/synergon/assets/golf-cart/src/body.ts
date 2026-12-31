// The body: nose and tail as two moulded skins with what guards and marks them, the floor, the roof on its posts, and the windscreen in two halves.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { lattice } from "../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { dense, frame, panel, ribbon, softRect, type Surface } from "../../../generator/panels.ts";
import { TAU, bends, rounded } from "../../../generator/skin.ts";
import { housed } from "./lamps.ts";
import { behind, curve, sheet, shell, type Shell } from "./lib/shell.ts";

const twice = (c: Ctx, ...m: Mesh[]) => m.flatMap((q) => [q, c.kit.mirrorY(q)]);
/** Stands an outline drawn aside and up along the cart, from x0 to x1. */
const along = (c: Ctx, outline: Vec2[], x0: number, x1: number, bevel = 0) => c.kit.translate(c.kit.rotate(c.kit.extrude(outline, x1 - x0, { bevel }), [1, 1, 1], TAU / 3), [x0, 0, 0]);

/** Columns of a skin's net on the left half: place and foot, closer round the wheel's opening. */
function columns(c: Ctx, k: Shell): Vec2[] {
  const arch = k.arch(c.p("fine.arch")), cell = c.p("fine.cell"), run = (a: number, b: number) => { const n = Math.ceil((b - a) / cell); return Array.from({ length: n + 1 }, (_, i): Vec2 => { const s = a + (b - a) * i / n; return [s, k.foot(s)]; }); };
  return [...run(0, arch[0]![0]).slice(0, -1), ...arch, ...run(arch.at(-1)![0], k.whole).slice(1)];
}
const heights = (c: Ctx) => { const n = c.p("fine.over"); return [...c.arr("fine.wall") as number[], ...Array.from({ length: n }, (_, i) => 1 + (i + 1) / n)]; };
/** The nose: one net from the left foot over the bonnet to the right foot, closed along the middle of the front. */
function nose(c: Ctx): Mesh {
  const k = shell(c, "nose"), line = columns(c, k), up = heights(c), m = up.length - 1;
  return sheet(line.length - 1, 2 * m, (i, j) => { const [s, foot] = line[i]!; return k.at(j > m ? -s : s, up[j > m ? 2 * m - j : j]!, 0, foot); }, c.p("skin.sheet"), c.p("fine.crease"));
}
/** The tail: one net round the seat box and the bags, over its rim and a little down inside. */
function tail(c: Ctx): Mesh {
  const k = shell(c, "tail"), line = columns(c, k), up = [...heights(c), 3], n = line.length - 1;
  return sheet(2 * n, up.length - 1, (i, j) => { const [s, foot] = line[Math.abs(i - n)]!; return k.at(i < n ? -s : s, up[j]!, 0, foot); }, c.p("skin.sheet"), c.p("fine.crease"));
}

/** A dark strip that stands out of the skin, from one wheel's opening round to the other's; it gets lower and flatter towards both ends. */
function bumper(c: Ctx, at: Surface, far: number): Mesh {
  const rows = c.arr("skin.bumper") as Vec2[], [short, runs, left] = c.arr("skin.bumper_ends") as Vec3, n = Math.ceil(2 * far / c.p("fine.line")), end = far - short, foot = rows[0]![0];
  return lattice(n, rows.length - 1, (i, j, s) => { const q = end * (2 * i / n - 1), [z, out] = rows[j]!, t = Math.min(1, (end - Math.abs(q)) / runs), full = Math.sqrt(1 - (1 - t) ** 2); return at(q, foot + (z - foot) * (left + (1 - left) * full), s ? out * Math.max(full, left / 4) : -c.p("skin.sheet") / 2); }, { crease: c.p("fine.crease") });
}
/** A band of colour along the left side, by its list of places, heights and widths. */
function flash(c: Ctx, k: Shell, key: string): Mesh {
  const list = c.arr(key) as number[][], [d0, d1] = c.arr("skin.flash_out") as Vec2, z = curve(list), wide = curve(list, 2), a = list[0]![0]!, b = list.at(-1)![0]!, n = Math.ceil((b - a) / c.p("fine.line"));
  return lattice(n, 6, (i, j, s) => { const x = a + (b - a) * i / n; return k.skin(k.ahead(x), z(x) + wide(x) * (j / 6 - 1 / 2), s ? d1 : d0); }, { crease: c.p("fine.crease") });
}
/** A field with round corners on the skin, from one side of the middle to the other. */
function field(c: Ctx, at: Surface, half: number, z0: number, z1: number, r: number, d0: number, d1: number): Mesh {
  const n = c.p("fine.turn"), m = Math.ceil((half - r) / c.p("fine.line")), end = Array.from({ length: n + 1 }, (_, i): Vec2 => { const t = (i / n) * TAU / 4; return [half - r * (1 - Math.sin(t)), r * (1 - Math.cos(t))]; }), right = [...Array.from({ length: m }, (_, i): Vec2 => [(half - r) * i / m, 0]), ...end], line = [...right.slice(1).reverse().map(([q, w]): Vec2 => [-q, w]), ...right];
  return lattice(line.length - 1, n, (i, j, s) => { const [q, w] = line[i]!; return at(q, z0 + w + (z1 - z0 - 2 * w) * j / n, s ? d1 : d0); }, { crease: c.p("fine.crease") });
}
/** The housings over the wheels, open below, as low as the skin beside them and as wide, so that no gap is left: a barrel and the wall at its inner end. */
function housings(c: Ctx): Mesh[] {
  const [r, t] = c.arr("skin.housing") as Vec2, n = c.p("fine.arch"), z = c.p("wheels.high"), sides = c.arr("skin.housing_y") as unknown as Vec2[];
  return [c.p("main.wheelbase"), 0].flatMap((x, q) => {
    const [y0, y1] = sides[q]!, k = shell(c, q ? "tail" : "nose"), { low } = k, a0 = Math.asin((low(x + r) - z) / r), a1 = TAU / 2 - Math.asin((low(x - r) - z) / r), barrel = lattice(n, 1, (i, j, s) => { const a = a0 + (a1 - a0) * i / n, R = r + (s ? t : 0); const h = z + R * Math.sin(a), at = x + R * Math.cos(a); return [at, j ? Math.min(y1, k.skin(k.ahead(at), h, c.p("skin.sheet") / 2)[1]) : y0, h]; });
    const wall = c.kit.translate(c.kit.rotate(c.kit.extrude(Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = a0 + (a1 - a0) * i / n; return [r * Math.cos(a), r * Math.sin(a)]; }), t), [1, 0, 0], TAU / 4), [x, y0 + t, z]); return twice(c, barrel, wall);
  });
}
/** The nose's rear edge on the left, turned in. */
function flange(c: Ctx, k: Shell): Mesh {
  const [x0, x1, wide, top] = c.arr("skin.flange") as [number, number, number, number], n = 2 * c.p("fine.turn"), d = c.p("skin.sheet") / 2;
  return lattice(n, 1, (i, j, s) => { const [, y, z] = k.at(k.whole, top * i / n, j ? -d : -wide); return [s ? x1 : x0, y, z]; }, { crease: c.p("fine.crease") });
}
/** The well for the bags: a tub with rounded corners whose sides are lower at the back. */
function tub(c: Ctx): Mesh {
  const [x0, x1, half, r, under, floor, t] = c.arr("tail.tub") as [number, number, number, number, number, number, number], top = curve(c.arr("tail.tub_top") as number[][]), n = c.p("fine.turn"), line = (by: number): Vec2[] => softRect(x0 + by, by - half, x1 - by, half - by, r - by, n);
  const outer = line(0), inner = line(t), foot = line(r / 2), low = line(r / 2 + t), ring = (o: Vec2[], z: (p: Vec2) => number) => o.map((p): Vec3 => [p[0], p[1], z(p)]);
  return c.kit.loft([ring(foot, () => under), ring(outer, () => under + r / 2), ring(outer, (p) => top(p[0])), ring(inner, (p) => top(p[0])), ring(inner, () => floor + r / 2), ring(low, () => floor)], { capStart: true, capEnd: true, crease: c.p("fine.crease") });
}
/** An outline seen from the side, ahead and up, as wide as twice `half`. */
const slab = (c: Ctx, outline: Vec2[], half: number) => c.kit.translate(c.kit.rotate(c.kit.extrude(outline, 2 * half), [1, 0, 0], TAU / 4), [0, half, 0]);
/** The mark on the nose: a tuft of grass in a ring. The skin leans back and draws in there: the mark is laid on it by lengths along the skin, so that its ring stays round. */
function badge(c: Ctx, on: Surface): Mesh[] {
  const [z, r, wide, out] = c.arr("nose.badge") as [number, number, number, number], n = 4 * c.p("fine.turn"), root = -r / 2, gap = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const steps = Array.from({ length: 2 * n + 1 }, (_, i) => z + 2 * r * (i / n - 1)), run = [0]; steps.forEach((h, i) => { if (i) run.push(run[i - 1]! + gap(on(0, h, 0), on(0, steps[i - 1]!, 0))); }); const up = curve(steps.map((h, i) => [run[i]! - run[n]!, h]));
  const at: Surface = (q, to, o) => { const h = up(to - z); return on(q * r / gap(on(0, h, 0), on(r, h, 0)), h, o); };
  return [ribbon(Array.from({ length: n }, (_, i): Vec2 => [r * Math.cos(i / n * TAU), z + r * Math.sin(i / n * TAU)]), wide, at, -out / 4, out, { closed: true }),
    ...(c.arr("nose.blades") as unknown as Vec3[]).map(([aside, up, half]) => { const m = aside / 4, h = z + (root + up) / 2; return panel([[-half / 2, z + root], [half / 2, z + root], [m + half, h], [aside, z + up], [m - half, h]], at, -out / 4, out, { middle: [m, h] }); })];
}

/** The roof, its middle highest, with a channel for the rain round it and an edge that rolls down. Its net is one rounded line within the other, from the edge to the middle. */
function roof(c: Ctx): Mesh {
  const [x0, x1, half, r] = c.arr("roof.plan") as [number, number, number, number], [side, end] = c.arr("roof.crown") as Vec2, [wide, down] = c.arr("roof.edge") as Vec2, [lies, cw, deep] = c.arr("roof.channel") as Vec3, rings = [...c.arr("roof.rings") as number[], half], [nx, ny] = c.arr("roof.sides") as Vec2, n = c.p("fine.turn"), least = c.p("roof.rounds"), top = c.p("main.height"), mid = (x0 + x1) / 2, far = (x1 - x0) / 2;
  // round a line: its four corners, each followed by the straight side that leads to the next
  const lines = rings.map((d) => { const a = far - d, b = half - d, q = Math.min(b, Math.max(least, r - d)), corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([g, h], k) => Array.from({ length: n + 1 }, (_, i): Vec2 => { const t = (k + i / n) * TAU / 4; return [g! * (a - q) + q * Math.cos(t), h! * (b - q) + q * Math.sin(t)]; }));
    return corners.flatMap((o, k) => { const p = o.at(-1)!, to = corners[(k + 1) % 4]![0]!, m = k % 2 ? ny : nx; return [...o, ...Array.from({ length: m - 1 }, (_, i): Vec2 => [p[0] + (to[0] - p[0]) * (i + 1) / m, p[1] + (to[1] - p[1]) * (i + 1) / m])]; }); }), round = lines[0]!.length;
  return sheet(rings.length - 1, round, (i, j) => { const d = rings[i]!, [x, y] = lines[i]![j % round]!, q = Math.max(0, 1 - d / wide), g = Math.max(0, 1 - ((d - lies) / cw) ** 2); return [mid + x, y, top - side * (y / half) ** 2 - end * (x / far) ** 2 - down * (1 - Math.sqrt(1 - q * q)) - deep * g * g]; }, c.p("roof.sheet"), c.p("fine.crease"));
}
/** Two posts and the rail between them as one bent tube on each side, their feet, the blocks that hold the roof, and the cross bars. */
function posts(c: Ctx): Mesh[] {
  const { kit } = c, [z, r, bend, into] = c.arr("roof.rail") as [number, number, number, number], [fx, fy, fz, gx, gy] = c.arr("roof.front_post") as number[], [rx, ry, rz, qx, qy] = c.arr("roof.rear_post") as number[], n = c.p("fine.round"), [far, thick] = c.arr("roof.flange") as Vec2, [l, w, h] = c.arr("roof.hanger") as Vec3;
  const down = (x: number, y: number, z0: number, tx: number, ty: number): Vec3 => { const q = into / (z - z0); return [x + (x - tx) * q, y + (y - ty) * q, z0 - into]; };
  const tube = kit.tubePath(bends([down(fx!, fy!, fz!, gx!, gy!), [gx!, gy!, z], [qx!, qy!, z], down(rx!, ry!, rz!, qx!, qy!)], bend, c.p("fine.turn")), r, { segments: n }), foot = (x: number, y: number, z0: number) => kit.translate(kit.cylinder(far, 2 * thick, { segments: 2 * n, bevel: thick / 2 }), [x, y, z0 - thick]);
  const aside = (x: number) => qy! + (gy! - qy!) * (x - qx!) / (gx! - qx!), across = ([x, y, up]: Vec3) => kit.translate(kit.rotate(kit.cylinder(c.p("roof.bar_radius"), 2 * y, { segments: n }), [1, 0, 0], TAU / 4), [x, y, up]);
  return [...twice(c, tube, foot(fx!, fy!, fz!), foot(rx!, ry!, rz!), ...(c.arr("roof.hangers") as number[]).map((x) => kit.translate(kit.box(l, w, h, { bevel: thick / 2 }), [x, aside(x), z]))), ...(c.arr("roof.bars") as unknown as Vec3[]).map(across)];
}

/** The plane of the windscreen told from its hinge: metres to the left, up along it, and ahead of the hinge. */
const plane = (c: Ctx, [x, z]: Vec2): Surface => { const q = c.p("screen.lean"); return (y, up, out) => [x - Math.sin(q) * up + Math.cos(q) * out, y, z + Math.cos(q) * up + Math.sin(q) * out]; };
/** One half of the windscreen, above the hinge (1) or below it (-1), drawn from a place of the hinge: its glass, and what is dark: edge, clips, its share of the hinges. The foot of the lower half follows the bonnet. */
function pane(c: Ctx, up: 1 | -1, hinge: Vec2): Part[] {
  const { kit } = c, at = plane(c, hinge), [half, a, b, back, t, r] = c.arr("screen.pane") as [number, number, number, number, number, number], [wide, thick] = c.arr("screen.gasket") as Vec2, n = c.p("fine.turn"), z0 = up > 0 ? a : -b, z1 = up > 0 ? b : -a, [high, deep, sd] = c.arr("screen.seal") as Vec3, nose = shell(c, "nose");
  // how far the bonnet lies below the hinge there, along the pane; an outline's points are moved down with it, the less the higher they lie
  const bonnet = (y: number) => { const foot = at(y, z0, -back); return z0 - (foot[2] - nose.over(foot[0], Math.abs(y))) / Math.cos(c.p("screen.lean")); }, whole = (by: number) => { const o = softRect(by - half, z0 + by, half - by, z1 - by, r - by, n); return up > 0 ? o : dense(o, c.p("fine.cell")).map(([y, z]): Vec2 => [y, z + (bonnet(y) + high - z0) * Math.max(0, 1 - (z - z0) / (z1 - z0) * 2)]); };
  const glass = panel(whole(wide / 2), at, -back - t / 2, -back + t / 2), edge = frame(whole(0), whole(wide), at, -back - thick / 2, -back + thick / 2, { crease: c.p("fine.crease") });
  const [radius, long] = c.arr("screen.knuckle") as Vec2, half1 = (y: number) => { const m = kit.rotate(kit.cylinder(radius, long, { segments: c.p("fine.round") }), [1, 0, 0], TAU / 4), q = at(up > 0 ? y + long : y, 0, 0); return kit.translate(m, up > 0 ? q : [q[0], q[1], q[2]]); };
  const leaf = (y: number) => { const m = up * (a + wide); return panel(softRect(Math.min(y, y + up * long), Math.min(0, m), Math.max(y, y + up * long), Math.max(0, m), 0), at, -back, thick / 2 - back + radius / 2); };
  const [ch, cw, cd] = c.arr("screen.clip") as Vec3, clips = (c.arr("screen.clips") as unknown as Vec2[]).filter(([z]) => z * up > 0).flatMap(([z, y]) => [1, -1].map((g) => panel(softRect(g * y - cw / 2, z - ch / 2, g * y + cw / 2, z + ch / 2, cw / 4, n), at, -back - cd, -back + t, { bevel: t / 2 })));
  const m = 4 * n, seal = up > 0 ? [] : [lattice(m, 1, (i, j, s) => { const y = (half - r) * (2 * i / m - 1); return at(y, bonnet(y) + (j ? high + wide / 2 : -deep), (s ? 1 : -1) * sd / 2 - back); })];
  return [kit.part("glass_clear", glass), kit.part("trim_dark", edge, ...clips, ...seal, ...(c.arr("screen.knuckles") as number[]).flatMap((y) => [half1(y), leaf(y)]))];
}

export const components: GroupModule["components"] = {
  C_body: (c) => {
    const { kit } = c, k = shell(c, "nose"), q = shell(c, "tail"), front: Surface = k.skin, back = behind(q), n = c.p("fine.arch"), [more, wide, out] = c.arr("skin.lip") as Vec3, step = c.p("fine.line"), t = c.p("skin.sheet"), turn = c.p("fine.turn"), lamps = housed(c);
    const lip = (s: Shell) => ribbon(s.arch(2 * n, more), wide, s.skin, -t, out, { crease: c.p("fine.crease") }), [half, z0, z1, r, stands] = c.arr("nose.band") as [number, number, number, number, number], [sl, sh, so] = c.arr("nose.slats") as Vec3;
    return [
      kit.part("paint", nose(c), tail(c), ...twice(c, flange(c, k))), kit.part("paint_light", ...twice(c, flash(c, k, "skin.flash_nose"), flash(c, q, "skin.flash_tail"))),
      kit.part("trim_dark", ...twice(c, lip(k), lip(q)), bumper(c, front, k.arch(2)[0]![0]), bumper(c, back, q.whole - q.arch(2).at(-1)![0]), ...housings(c), tub(c), slab(c, c.arr("tail.shelf") as Vec2[], c.p("tail.shelf_half")), field(c, front, half, z0, z1, r, -t / 2, stands), ...lamps.dark),
      kit.part("alloy", ...badge(c, front), ...(c.arr("nose.slats_at") as number[]).map((z) => ribbon(dense([[-sl, z], [sl, z]], step, true), sh, front, stands / 2, so)), ...lamps.bright), kit.part("glass_clear", ...lamps.covers),
    ];
  },
  C_floor: (c) => {
    const { kit } = c, outline = c.arr("deck.pan") as Vec2[], half = c.p("deck.pan_half"), [m0, m1, mh, t, high] = c.arr("deck.mat") as [number, number, number, number, number], [toe0, toe1] = c.arr("deck.mat_toe") as Vec2, n = c.p("deck.ribs"), [rw, ends] = c.arr("deck.rib") as Vec2, top = outline.at(-1)![1], a = outline[6]!, b = outline[5]!, slope = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const pan = slab(c, outline, half), mat = (from: number, to: number) => [kit.translate(kit.box(to - from, 2 * mh, t, { bevel: t / 3 }), [(from + to) / 2, 0, 0]), ...Array.from({ length: n }, (_, i) => kit.translate(kit.box(to - from - 2 * ends, rw, 2 * high, { bevel: high / 2 }), [(from + to) / 2, (2 * (i + 1 / 2) / n - 1) * (mh - ends), t - high]))];
    const [s0, s1] = c.arr("deck.sill_x") as Vec2, [t0, t1, ty0, ty1, th, count] = c.arr("deck.tread") as [number, number, number, number, number, number], sill = c.arr("deck.sill") as unknown as Vec3[], sillTop = sill.at(-1)![1], each = (ty1 - ty0) / count;
    return [kit.part("trim_dark", pan, ...twice(c, along(c, rounded(sill), s0, s1), ...Array.from({ length: count }, (_, i) => kit.translate(kit.box(t1 - t0, each / 2, 2 * th, { bevel: th / 2 }), [(t0 + t1) / 2, ty0 + (i + 1 / 2) * each, sillTop - th])))),
      kit.part("mat_dark", ...mat(m0, m1).map((q) => kit.translate(q, [0, 0, top])), ...mat(toe0, toe1).map((q) => kit.translate(kit.rotate(q, [0, 1, 0], -slope), [a[0], 0, a[1]])))];
  },
  C_roof: (c) => [c.kit.part("paint_light", roof(c)), c.kit.part("frame_dark", ...posts(c))],
  C_windscreen: (c) => pane(c, -1, c.arr("screen.hinge") as Vec2),
  C_windscreen_upper: (c) => pane(c, 1, [0, 0]),
};
