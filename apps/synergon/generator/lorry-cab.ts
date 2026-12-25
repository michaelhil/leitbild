// The cab of a lorry: its skin as one curved surface and what is cut from it, what the driver has round them, the maker's badge, and the plain solids all of it is put
// together from. No size and no count stands here. What takes many of them reads the asset's own records, which the caller hands over with its context: [skin], [inside],
// [screen], [badge] and [round] in its params/. Whoever draws two lorries with it draws the same cab twice in other sizes.
import type { Ctx } from "./assemble.ts";
import { shade, type Kit, type Mesh } from "./kit.ts";
import { lattice } from "./lattice.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { dial, faced, mirror, numberPlate, roundLamp } from "./road-fittings.ts";
import { Skin, bends, pierced, ringOf, rounded, type Corner } from "./skin.ts";

// ---- plain solids
export type Six = readonly [number, number, number, number, number, number];
const QUARTER = Math.PI / 2;
/** A block: [from, to] ahead, [from, to] to the left, [from, to] up. */
export const block = (k: Kit, [a, b, c, d, e, f]: Six, bevel = 0): Mesh => k.translate(k.box(b - a, d - c, f - e, { bevel }), [(a + b) / 2, (c + d) / 2, e]);
/** What stands on the left, and the same on the right. */
export const pair = (k: Kit, ...left: Mesh[]): Mesh[] => [...left, ...left.map((m) => k.mirrorY(m))];
/** A drawing [ahead, up] made solid between two places across the vehicle. */
export const wide = (k: Kit, outline: Vec2[], from: number, to: number, bevel = 0): Mesh => k.translate(k.rotate(k.extrude(outline, to - from, { bevel }), [1, 0, 0], QUARTER), [0, to, 0]);
/** A drawing [aside, up] made solid between two places ahead. */
export const facing = (k: Kit, outline: Vec2[], from: number, to: number, bevel = 0): Mesh => k.translate(k.rotate(k.rotate(k.extrude(outline, to - from, { bevel }), [0, 0, 1], QUARTER), [0, 1, 0], QUARTER), [from, 0, 0]);
/** What was built upward now points to the left. */
export const across = (k: Kit, m: Mesh): Mesh => k.rotate(m, [1, 0, 0], -QUARTER);
/** What was built upward now points ahead. */
export const ahead = (k: Kit, m: Mesh): Mesh => k.rotate(m, [0, 1, 0], QUARTER);
/** Everything as far back and down as its own origin stands ahead and up. */
export const from = (k: Kit, [x, y, z]: Vec3, meshes: Mesh[]): Mesh[] => meshes.map((m) => k.translate(m, [-x, -y, -z]));
/** A piece of a ring as a drawing: round a point, between two radii, from one angle to another. */
export const arc = ([x, z]: Vec2, r0: number, r1: number, from: number, to: number, steps: number): Vec2[] => [r0, r1].flatMap((r, side) => Array.from({ length: steps + 1 }, (_, i) => { const a = from + (to - from) * (side ? steps - i : i) / steps; return [x + r * Math.cos(a), z + r * Math.sin(a)] as Vec2; }));
export const six = (c: Ctx, key: string) => c.arr(key) as unknown as Six;
export const sixes = (c: Ctx, key: string) => c.arr(key) as unknown as Six[];
export const blocks = (c: Ctx, key: string, bevel = 0) => sixes(c, key).map((b) => block(c.kit, b, bevel));
/** Round bars, each a list: its radius and how its corners are bent, then the points it runs through. [round]: bar, bend. */
export const bars = (c: Ctx, key: string): Mesh[] => (c.arr(key) as unknown as [Vec2, ...Vec3[]][]).map(([[r, bend], ...points]) => c.kit.tubePath(points.length > 2 ? bends(points, bend, c.p("round.bend")) : points, r, { segments: c.p("round.bar") }));

// ---- the skin. A place on it is told by one number: 0 in the middle of the front, 1 where the corner begins, 2 where it ends, and from there back the metres ahead at
// which it lies; minus on the right. With it a height, and how far outward of the skin.
export type At = (v: number, z: number, d: number) => Vec3;
/** What a line of [height, value] says at a height. */
const upAt = (line: Vec2[], z: number) => { const i = Math.max(1, line.findIndex((p) => p[0] >= z)), j = line.at(-1)![0] < z ? line.length - 1 : i, [a, b] = [line[j - 1]!, line[j]!]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))); };
export function skin(c: Ctx): At {
  const front = c.arr("skin.front") as Vec2[], wide = c.arr("skin.wide") as Vec2[], r = c.p("skin.corner"), bow = c.p("skin.bow");
  return (v, z, d) => {
    const s = v < 0 ? -1 : 1, a = Math.abs(v), F = upAt(front, z), W = upAt(wide, z), w = W - r;
    if (a <= 1) { const n = 2 * bow * a / w, l = Math.hypot(1, n); return [F - bow * a * a + d / l, s * (w * a + d * n / l), z]; }
    if (a <= 2) { const q = (a - 1) * QUARTER; return [F - bow - r + (r + d) * Math.cos(q), s * (w + (r + d) * Math.sin(q)), z]; }
    return [a, s * (W + d), z];
  };
}
/** Which way the skin looks at a place, its lean with it, taken over a height of `over`. */
export function looks(at: At, v: number, z: number, over: number): Vec3 {
  const [a, b, low, high] = [at(v, z, 0), at(v, z, 1), at(v, z - over / 2, 0), at(v, z + over / 2, 0)], n: Vec2 = [b[0] - a[0], b[1] - a[1]];
  return [n[0], n[1], -((high[0] - low[0]) * n[0] + (high[1] - low[1]) * n[1]) / over];
}
/** The places given, and between them those that every piece of the skin shares: so many along half of the front and round a corner. Two pieces that meet therefore bend at the
 *  same places, and no light shows through between them. */
function places(c: Ctx, cols: Vec3[]): Vec3[] {
  const [bow, corner] = c.arr("skin.steps") as Vec2, half = [...Array.from({ length: bow }, (_, i) => i / bow), ...Array.from({ length: corner + 1 }, (_, i) => 1 + i / corner)], all = [...half.slice(1).map((v) => -v), ...half], curved = (v: number) => Math.abs(v) <= 2, near = 1 / 64;
  return cols.flatMap((p, i): Vec3[] => {
    const q = cols[i + 1]; if (!q || !curved(p[0]) || !curved(q[0])) return [p];
    const way = q[0] - p[0], between = all.filter((v) => (v - p[0]) * Math.sign(way) > near && (q[0] - v) * Math.sign(way) > near).sort((a, b) => (a - b) * way); return [p, ...between.map((v) => p.map((a, m) => a + (q[m]! - a) * (v - p[0]) / way) as unknown as Vec3)];
  });
}
/** A piece of the skin: first [inner side, outer side, rows], then at each place [place, lowest, highest]. */
export function piece(c: Ctx, at: At, [[inner, outer, rows], ...cols]: Vec3[]): Mesh { const p = places(c, cols); return lattice(p.length - 1, rows, (i, j, side) => { const [v, low, high] = p[i]!; return at(v, low + (high - low) * j / rows, side ? outer : inner); }); }
export const panels = (c: Ctx, at: At, key: string): Mesh[] => (c.arr(key) as unknown as Vec3[][]).map((list) => piece(c, at, list as Vec3[]));
/** Blades one above the other along the front, each leaning back as it rises, so that light and shade tell them apart. Each grille is a list: [from, to] as places,
 *  the lowest edge, from blade to blade, how many, [front, back] outward of the skin. `blade`: how high one is, and how thick. */
export function louvres(c: Ctx, at: At, key: string, [high, thick]: Vec2): Mesh[] {
  return (c.arr(key) as unknown as [number, number, number, number, number, number, number][]).flatMap(([a, b, low, pitch, count, out, back]) => Array.from({ length: count }, (_, n): Mesh => {
    const z = low + n * pitch, section: Vec2[] = [[z, out], [z + thick, out], [z + high, back], [z + high - thick, back]], cols = places(c, [[a, 0, 0], [0, 0, 0], [b, 0, 0]]).map((p) => p[0]), pts = cols.flatMap((v) => section.map(([h, d]) => at(v, h, d))), tris: number[] = [], e = 4 * (cols.length - 1);
    for (let i = 0; i + 1 < cols.length; i++) for (let j = 0; j < 4; j++) { const p = 4 * i + j, q = 4 * i + (j + 1) % 4; tris.push(p, q, q + 4, p, q + 4, p + 4); }
    tris.push(0, 2, 1, 0, 3, 2, e, e + 1, e + 2, e, e + 2, e + 3); return shade(pts, tris, { orient: true });
  }));
}
/** A flat piece of the left side with holes in it, outlines as [ahead, up, rounding], from one distance outward to another; bent where the side bends. */
export function plate(c: Ctx, at: At, outline: Corner[], holes: Corner[][], inner: number, outer: number): Mesh {
  const m = pierced(c.kit, rounded(outline), holes.map((h) => rounded(h)), outer - inner), p = m.positions.slice();
  for (let i = 0; i < p.length; i += 3) p.splice(i, 3, ...at(p[i]!, p[i + 1]!, inner + p[i + 2]!));
  // a drawing [ahead, up] laid on the left side is seen from behind: each triangle is turned round, so that its outside stays outside
  const turned = m.indices.slice(); for (let i = 0; i < turned.length; i += 3) [turned[i + 1], turned[i + 2]] = [turned[i + 2]!, turned[i + 1]!];
  return c.kit.recomputeNormals({ ...m, positions: p, indices: turned });
}
/** A frame on the left side between two outlines of equally many corners. */
export function frame(c: Ctx, at: At, outside: Corner[], within: Corner[], inner: number, outer: number): Mesh {
  const s = new Skin(), loops = ([[outside, inner], [outside, outer], [within, outer], [within, inner]] as const).map(([o, d]) => s.loop(rounded(o).map(([x, z]) => at(x, z, d))));
  loops.forEach((l, i) => s.strip(l, loops[(i + 1) % loops.length]!)); return s.solid(c.kit);
}
/** The roof: rings of the skin one above the other, each [height, how far outward], closed on top. */
export function roof(c: Ctx, at: At, key: string): Mesh {
  const rear = c.p("skin.rear"), half = places(c, [[0, 0, 0], [1, 0, 0], [2, 0, 0]]).map((p) => p[0]), way = [...half.slice(1).reverse().map((v) => -v), ...half];
  return c.kit.loft((c.arr(key) as Vec2[]).map(([z, d]) => [...[-rear, ...way, rear].map((v): Vec3 => Math.abs(v) === rear ? [rear - d, at(v, z, d)[1], z] : at(v, z, d))]));
}

// ---- what the driver has round them
type Slab = [Vec2, ...Corner[]];
/** Drawings [ahead, up, rounding], each made solid between the two places across given first. */
const slabs = (c: Ctx, key: string, edge: number): Mesh[] => (c.arr(key) as unknown as Slab[]).map(([[a, b], ...o]) => wide(c.kit, rounded(o), a, b, edge));
/** The same with sides that round off in a quarter circle, as cloth over foam does; moved by [ahead, to the left]. */
function cushions(c: Ctx, key: string, [x, y]: Vec2): Mesh[] {
  const soft = c.p("inside.soft"), n = c.p("inside.soft_steps"), turns = Array.from({ length: n + 1 }, (_, i) => i / n * QUARTER);
  return (c.arr(key) as unknown as Slab[]).map(([[a, b], ...o]) => {
    const line = rounded(o), ring = (turn: number, at: number) => { const by = soft * (1 - Math.sin(turn)); return (by > soft / 1000 ? c.kit.offsetOutline(line, by) : line).map(([p, z]): Vec3 => [p + x, at + y, z]); };
    return c.kit.loft([...turns.map((q) => ring(q, a + soft * (1 - Math.cos(q)))), ...turns.slice().reverse().map((q) => ring(q, b - soft * (1 - Math.cos(q))))], { capStart: true, capEnd: true });
  });
}
/** What closes the dashboard to the windscreen: from the skin's inside, a little within it, back to a line across the cab; lower toward the driver.
 *  [inside]: ledge [how far within the skin, thickness, height at the skin, height at that line, the line's place ahead, and its place where the corners end]. */
function ledge(c: Ctx, at: At): Mesh {
  const [within, thick, high, low, x, ends] = six(c, "inside.ledge"), cols = places(c, [-2, 0, 2].map((v): Vec3 => [v, 0, 0])).map((p) => p[0]);
  return lattice(cols.length - 1, 1, (i, j, side) => { const [a, b] = at(cols[i]!, high, -within), z = side ? 0 : -thick; return j ? [a, b, high + z] : [Math.min(x + (ends - x) * Math.max(0, Math.abs(cols[i]!) - 1), a - thick), b, low + z]; });
}
/** The steering wheel round its own axle, which points up: rim, three spokes that sink toward the hub, and the hub, a flat boss with a flat cap. */
export function steeringWheel(c: Ctx): Mesh[] {
  const k = c.kit, e = c.p("inside.edge"), n = c.p("inside.corners"), [r, t] = (c.arr("inside.wheel") as number[]).slice(3) as Vec2, [hub, high, cap, stands] = c.arr("inside.hub") as unknown as [number, number, number, number], [wideOut, wideIn, thick] = c.arr("inside.spoke") as Vec3;
  const spoke = k.loft([[0, wideIn, -high / 2], [r, wideOut, -thick / 2]].map(([x, w, z]): Vec3[] => [[x!, -w! / 2, z!], [x!, w! / 2, z!], [x!, w! / 2, z! + thick], [x!, -w! / 2, z! + thick]]), { capStart: true, capEnd: true });
  return [ringOf(k, r - t, r + t, -t, t, 2 * n, t / 2), ...[1, 2, 3].map((q) => k.rotate(spoke, [0, 0, 1], q * QUARTER)), k.translate(k.cylinder(hub, high, { segments: 2 * n, bevel: e / 4 }), [0, 0, -high / 2]), k.translate(k.cylinder(cap, 2 * stands, { segments: 2 * n, bevel: stands / 2 }), [0, 0, high / 2 - stands])];
}
/** Dashboard and what closes it to the windscreen, seats, column, screen's housing, dials and what else is given as blocks. The steering wheel is a part of its own. */
export function inside(c: Ctx, at: At): { dark: Mesh[]; light: Mesh[]; bright: Mesh[] } {
  const k = c.kit, e = c.p("inside.edge"), n = c.p("inside.corners"), [x, y, z] = c.arr("inside.wheel") as unknown as Vec3, high = (c.arr("inside.hub") as number[])[1]!, [thin, long] = c.arr("inside.column") as Vec2;
  const column = k.translate(k.rotate(k.translate(k.cylinder(thin, long, { segments: n }), [0, 0, -long - high / 2 - e]), [0, 1, 0], -c.p("inside.wheel_lean")), [x, y, z]);
  const [sx, sy, sz, tall, broad, deep] = six(c, "screen.main"), housing = k.translate(k.rotate(k.translate(k.box(deep, broad, tall, { bevel: e }), [deep / 2, 0, -tall / 2]), [0, 0, 1], -c.p("screen.turn")), [sx, sy, sz]);
  // the dials lie on a face that leans toward the eye: told from its lower edge, up along it
  const [fx, fz] = c.arr("inside.dials_foot") as Vec2, lean = c.p("inside.dials_lean"), [rim, raised, hand] = c.arr("inside.dial") as Vec3, [sweep, longest, slim] = c.arr("inside.scale") as Vec3, dials = (c.arr("inside.dials") as unknown as [number, number, number, number, number][]).map(([aside, up, radius, shows, marks]) => {
    const on = (m: Mesh) => k.translate(k.rotate(m, [0, 1, 0], -lean), [fx + up * Math.cos(lean), aside, fz + up * Math.sin(lean)]);
    const d = dial(k, { radius, rim, raised, hand, shows, marks, sweep, long: longest * radius, wide: slim, corners: 2 * n }); return { dark: on(d.face), bright: d.bright.map(on) };
  });
  return {
    dark: [...slabs(c, "inside.board", e), ledge(c, at), ...(c.arr("inside.seats") as unknown as Vec2[]).flatMap((at) => cushions(c, "inside.seat", at)), column, housing, ...dials.map((d) => d.dark), ...blocks(c, "inside.dark", e), ...pair(k, ...blocks(c, "inside.doors", e)), ...bars(c, "inside.levers"), block(k, six(c, "inside.floor"))],
    light: [...slabs(c, "inside.board_low", e), ...slabs(c, "inside.visors", e / 2), ...blocks(c, "inside.light", e), ...blocks(c, "inside.switches", e / 4)], bright: dials.flatMap((d) => d.bright),
  };
}

// ---- the badge: a metal rim, dark enamel in it, stones of bare metal standing out of the enamel, two eyes. It lies on z = 0, upright along y.
/** The outline round circles [x, y, radius]: a link with a boss at each. */
function round(circles: Vec3[], steps: number): Vec2[] {
  const all = circles.flatMap(([x, y, r]) => Array.from({ length: steps }, (_, i): Vec2 => { const a = i / steps * 4 * QUARTER; return [x + r * Math.cos(a), y + r * Math.sin(a)]; })).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (list: Vec2[]) => { const out: Vec2[] = []; for (const p of list) { while (out.length > 1 && (out.at(-1)![0] - out.at(-2)![0]) * (p[1] - out.at(-2)![1]) - (out.at(-1)![1] - out.at(-2)![1]) * (p[0] - out.at(-2)![0]) <= 0) out.pop(); out.push(p); } return out.slice(0, -1); };
  return [...half(all), ...half(all.slice().reverse())];
}
/** So many metres high and thick, its rims' corners with so many points. [badge]: stones, eye, grown, raised. */
export function badge(c: Ctx, high: number, thick: number, corners: number): { rim: Mesh[]; enamel: Mesh[]; stones: Mesh[]; eyes: Mesh[] } {
  const k = c.kit, half = c.arr("badge.stones") as Vec2[][], eye = c.arr("badge.eye") as Vec2[], [rim, plate] = c.arr("badge.grown") as Vec2, [low, mid, top] = c.arr("badge.raised") as Vec3, ys = half.flat().map((p) => p[1]);
  const s = high / (Math.max(...ys) - Math.min(...ys) + 2 * rim), still = (Math.max(...ys) + Math.min(...ys)) / 2, other = (o: Vec2[]): Vec2[] => o.map(([x, y]): Vec2 => [-x, y]).reverse();
  // a stone on the middle line is one stone, not two halves
  const both = (o: Vec2[]): Vec2[][] => o.filter((p) => !p[0]).length > 1 ? [[...o, ...other(o.filter((p) => p[0]))]] : [o, other(o)], sized = (o: Vec2[]): Vec2[] => o.map(([x, y]): Vec2 => [x * s, (y - still) * s]);
  const stones = half.flatMap(both).map(sized), eyes = both(eye).map(sized), all = [...stones, ...eyes], grown = (o: Vec2[], by: number) => round(o.map(([x, y]): Vec3 => [x, y, by * s]), corners), solid = (o: Vec2[], h: number, bevel = 0) => k.extrude(o, h * thick, { bevelTop: bevel });
  return { rim: all.map((o) => solid(grown(o, rim), low)), enamel: all.map((o) => solid(grown(o, plate), mid)), stones: stones.map((o) => solid(o, top, (top - mid) * thick / 2)), eyes: eyes.map((o) => solid(o, (mid + top) / 2)) };
}

// ---- what is fitted to it, drawn with road-fittings.ts
/** Round lamps in the front, on the left. [lamps]: head_rounds [place, height, radius], head_out (where they begin, outward of the skin), lens, lens_steps. */
export function headRounds(c: Ctx, at: At): { bowls: Mesh[]; glasses: Mesh[] } {
  const [high, rim, deep, dome, glass] = c.arr("lamps.lens") as unknown as [number, number, number, number, number], out = c.p("lamps.head_out");
  const all = (c.arr("lamps.head_rounds") as unknown as Vec3[]).map(([v, z, radius]) => { const on = faced(c.kit, at(v, z, out), looks(at, v, z, radius)), l = roundLamp(c.kit, { radius, high, rim, deep, dome, glass, steps: c.p("lamps.lens_steps"), corners: c.p("cab.corners") }); return [on(l.bowl), on(l.glass)] as const; });
  return { bowls: all.map((l) => l[0]), glasses: all.map((l) => l[1]) };
}
/** The mirrors on the left. [cab]: mirrors [middle of the glass ahead, aside, up, how wide, how high, how deep], mirror_shell. */
export function mirrors(c: Ctx): { shells: Mesh[]; glasses: Mesh[] } {
  const [corner, bulge, straight, rim, pane] = c.arr("cab.mirror_shell") as unknown as [number, number, number, number, number];
  const all = sixes(c, "cab.mirrors").map(([x, y, z, w, h, deep]) => mirror(c.kit, { at: [x, y, z], wide: w, high: h, deep, corner, bulge, straight, rim, pane, pieces: c.p("round.bend") })); return { shells: all.map((m) => m.shell), glasses: all.map((m) => m.glass) };
}
/** The number plates in front and behind, blank. [plates]: size, holder, pieces, front and rear [ahead, up, the holder's thickness], told from what they are fixed to. */
export function numberPlates(c: Ctx): { holders: Mesh[]; fields: Mesh[] } {
  const [w, h] = c.arr("plates.size") as Vec2, [border, corner, lift] = c.arr("plates.holder") as Vec3;
  const all = (["front", "rear"] as const).map((end) => { const [x, z, thick] = c.arr(`plates.${end}`) as Vec3, on = faced(c.kit, [x, 0, z], [end === "front" ? 1 : -1, 0, 0]), p = numberPlate(c.kit, { wide: w, high: h, border, thick, lift, corner, pieces: c.p("plates.pieces") }); return [on(p.holder), on(p.field)] as const; });
  return { holders: all.map((p) => p[0]), fields: all.map((p) => p[1]) };
}
