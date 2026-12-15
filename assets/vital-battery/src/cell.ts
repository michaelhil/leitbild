// The cells: one open, part by part; the other fifty-nine from outside, with what is seen of their plates through the jar. And what joins
// them. In a cell's own frame x points along the row toward its plus posts, y across the row, z up from the underside of its jar.
// The pieces of the open cell are separate closed solids that only touch, so that it can be cut. Sizes: params/cell.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { carved, pierced } from "../../../generator/skin.ts";
import { bends, copies, cylinder, pipe, turned } from "../../../generator/lattice.ts";
import { BACK, FAR, FRONT, NEAR, along, alongX, alongY, atCells, block, cells, extrude, merge, pitch, place, post, rotate, sheet, sixSided, spot, square, strip, stub, toModel, way, type C, type Cell } from "./place.ts";

const range = (n: number) => [...Array(n).keys()], both = [-1, 1];
const of = (c: C) => ({ n: (k: string) => c.p(`cell.${k}`), a: (k: string) => c.arr(`cell.${k}`) as number[], l: (k: string) => c.arr(`cell.${k}`) as number[][] });
/** The jar: rounded upright edges, one thickness, open at the top. */
function jar(c: C, steps: number, broken = true): Mesh {
  const { a } = of(c), [L, W] = a("size") as [number, number], [w, floor] = a("wall") as [number, number], [ro, ri] = a("corner") as [number, number], top = a("lid")[0]!, b = ro / 4;
  const loop = (cut: number, r: number, z: number) => c.kit.roundedRectOutline(L - 2 * cut, W - 2 * cut, r, steps).map(([x, y]) => [x, y, z] as Vec3);
  return c.kit.loft([...(broken ? [loop(b, ro - b, 0), loop(0, ro, b)] : [loop(0, ro, 0)]), loop(0, ro, top), loop(w, ri, top), loop(w, ri, floor)]);
}
/** Where the plates stand along the row: the plus ones and the minus ones, one of these more. */
function plates(c: C): [number[], number[]] {
  const { a, n } = of(c), [, minus] = a("plates") as [number, number], step = (a("size")[0]! - 2 * a("wall")[0]! - 2 * n("pack") - a("plate_thick")[1]!) / (minus - 1);
  return [range(minus - 1).map((i) => (i - minus / 2 + 1) * step), range(minus).map((i) => (i - (minus - 1) / 2) * step)];
}
/** The bars that join the tabs and carry the current to the posts. `down`: how low the bars along the row reach. */
function leads(c: C, down: number) {
  const { a } = of(c), [yPlus, yMinus, w, top] = a("lug_bars") as [number, number, number, number], [x, z0, z1, d] = a("cross_bars") as [number, number, number, number], thick = a("plate_thick"), [plus, minus] = plates(c);
  return ([[1, yPlus, plus, thick[0]!, Math.max(yPlus, c.arr("cell.posts")[0])], [-1, yMinus, minus, thick[1]!, c.arr("cell.posts")[0] as number]] as const).map(([sign, y, at, t, reach]) => ({
    along: both.map((s) => [[at[0]! - t / 2, at.at(-1)! + t / 2], [s * y - w / 2, s * y + w / 2], [down, top]]),
    risers: both.map((s) => [[sign * x - d / 2, sign * x + d / 2], [s * y - w / 2, s * y + w / 2], [top, z0]]),
    across: [[sign * x - d / 2, sign * x + d / 2], [-(reach + d / 2), reach + d / 2], [z0, z1]], x: sign * x }));
}
/** The middles of the four posts, plus ones first. */
const posts = (c: C): [number, number][] => { const [x] = of(c).a("cross_bars") as [number], [y] = of(c).a("posts") as [number]; return [[x, -y], [x, y], [-x, -y], [-x, y]]; };
const plugs = (c: C): [number, number][] => { const [x, y] = of(c).a("plugs") as [number, number]; return [[x, y], [-x, -y]]; };
/** A post from a height up, with the hole for its bolt. */
function drilled(c: C, low: number): Mesh {
  const { a } = of(c), [, side, b] = a("posts") as [number, number, number], H = a("size")[2]!, eye = c.kit.circleOutline(a("bar_bolt")[4]!, a("facets")[3]!).map(([x, z]): Vec2 => [x, z + a("bar")[3]!]);
  return alongY(pierced(c.kit, [[-side / 2, low], [side / 2, low], [side / 2, H], [-side / 2, H]], [eye], side, b), side / 2);
}
/** The two lines for the acid on the four faces of the jar. */
function lines(c: C): Mesh {
  const { a } = of(c), [L, W] = a("size") as [number, number], [low, high, w, out] = a("lines") as [number, number, number, number], r = a("corner")[0]!, set = a("wall")[0]! / 2;
  return merge([low, high].flatMap((z) => both.flatMap((s) => [block(c, [-L / 2 + r, L / 2 - r], s > 0 ? [W / 2 - set, W / 2 + out] : [-W / 2 - out, set - W / 2], [z - w / 2, z + w / 2]),
    block(c, s > 0 ? [L / 2 - set, L / 2 + out] : [-L / 2 - out, set - L / 2], [-W / 2 + r, W / 2 - r], [z - w / 2, z + w / 2])])));
}

/** The lead grid of a minus plate, a little proud of its paste, on the outer face of the last plate at `s` of the row of plates. */
function grid(c: C, s: number): Mesh {
  const { a, n } = of(c), [w, h] = a("plate") as [number, number], [across, up, bar, frame, proud] = a("grid") as [number, number, number, number, number], x = s * (plates(c)[1].at(-1)! + a("plate_thick")[1]! / 2), z0 = n("plate_foot");
  const line = (y: number, z: number, dy: number, dz: number) => place(rotate(strip(dz, dy, proud), [0, 1, 0], (s * Math.PI) / 2), [x, y, z]), evenly = (count: number, size: number, of: number) => range(count + 2).map((i) => ({ at: i === 0 ? size / 2 : i > count ? of - size / 2 : (i * of) / (count + 1), wide: i % (count + 1) ? bar : size }));
  return merge([...evenly(across, frame, w).map((q) => line(q.at - w / 2, z0 + h / 2, q.wide, h)), ...evenly(up, frame, h).map((q) => line(0, z0 + q.at, w, q.wide))]);
}
/** Plus and minus on the cover, raised, beside each post. */
function signs(c: C): Mesh {
  const { a } = of(c), [long, wide, high, off] = a("signs") as [number, number, number, number], z = a("lid")[1]!, bar = (x: number, y: number, turned: boolean) => place(turned ? strip(wide, long, high) : strip(long, wide, high), [x, y, z]);
  return merge(posts(c).flatMap(([x, y], i) => { const at = Math.sign(y) * (Math.abs(y) + off); return [bar(x, at, false), ...(i < 2 ? [bar(x, at, true)] : [])]; }));
}

/** One of the fifty-nine: what is seen of it, with as few points as that takes. Its separators, tabs and the acid between its plates are left out. `near`: next to the open one. */
function closed(c: C, near: boolean): Record<string, Mesh> {
  const { a, n, l } = of(c), [L, W, H] = a("size") as [number, number, number], [z0, z1, b] = a("lid") as [number, number, number], [w, floor] = a("wall") as [number, number], [pw, ph] = a("plate") as [number, number], thick = a("plate_thick"), foot = n("plate_foot"), [x0, low, high, d] = a("cross_bars") as [number, number, number, number];
  const [plus, minus] = plates(c), [, side, broken] = a("posts") as [number, number, number], [rs, hs] = a("seal") as [number, number], [round, seal, few] = a("facets_far") as [number, number, number], [, , rPlug, hPlug] = a("plugs") as [number, number, number, number], [lineLow, lineHigh, lw, out] = a("lines") as [number, number, number, number];
  const pack = (at: number[], t: number) => merge(at.map((x) => sheet([x - t / 2, x + t / 2], [-pw / 2, pw / 2], [foot, foot + ph]))), disc = (r: number, h: number, at: Vec3, sides = round, lit = true) => place(stub(c.kit.circleOutline(r, sides), h, { round: true, lit }), at), top = l("vent_foot")[5]![1]!, stone = l("vent_stone"), cap = l("vent_cap");
  const nuts = (from: number) => merge(posts(c).slice(from, from + 2).map(([x, y]) => disc(rs, hs, [x, y, z1], seal))), wide = W - 2 * w, acid = square(0, (floor + n("acid_top")) / 2, wide, n("acid_top") - floor), room = square(0, foot + ph / 2, a("separator")[1]!, ph);
  const line = strip(L - 2 * a("corner")[0]!, lw, out + w / 2), lineOn = (z: number, s: number) => place(rotate(line, [1, 0, 0], (-s * Math.PI) / 2), [0, s * (W - w) / 2, z]);
  return {
    clear_jar: jar(c, 2, false), lid: place(c.kit.roundedBox(L, W, z1 - z0, a("corner")[0]!, { segments: 2, bevelTop: b }), [0, 0, z0]), plate_plus: pack(plus, thick[0]!), plate_minus: pack(minus, thick[1]!),
    lead: merge([...leads(c, foot + ph).flatMap((q) => [...q.along.map(([x, y, z]) => post(x!, y!, [z![0]!, low], false)), post(q.across[0]!, q.across[1]!, q.across[2]!, false)]), ...posts(c).map(([x, y]) => post([x - d / 2, x + d / 2], [y - side / 2, y + side / 2], [high, z0], false))]),
    sign: signs(c), post: merge(posts(c).map(([x, y]) => near ? place(drilled(c, z1 + hs), [x, y, 0]) : block(c, [x - side / 2, x + side / 2], [y - side / 2, y + side / 2], [z1 + hs, H], broken))), seal_plus: nuts(0), seal_minus: nuts(2),
    vent_foot: disc(l("vent_foot")[4]![0]!, top - z1, [0, 0, z1]), vent_stone: disc(stone[1]![0]!, stone[2]![1]! - stone[1]![1]!, [0, 0, stone[1]![1]!], round, false), vent_cap: c.kit.loft([cap[1]!, cap[3]!, cap[5]!].map(([r, z]) => c.kit.circleOutline(r!, round).map(([x, y]) => [x, y, z!] as Vec3))),
    plug: merge(plugs(c).map(([x, y]) => disc(rPlug, hPlug, [x, y, z1], few))), dark_plastic: merge([lineLow, lineHigh].flatMap((z) => both.map((s) => lineOn(z, s)))), acid: alongX(pierced(c.kit, acid, [room], L - 2 * w), -(L - 2 * w) / 2),
  };
}

/** A connector with its bolts, lying along x across the gap between two cells, on that side of the posts (`s`) that looks away from the cells' middle. */
function connector(c: C, s: number, fine: boolean): Record<string, Mesh> {
  const { a } = of(c), [long, high, t, z, b] = a("bar") as [number, number, number, number, number], [flats, head, washer, wt] = a("bar_bolt") as [number, number, number, number], [y, side] = a("posts") as [number, number], few = a("facets")[3]!;
  const step = pitch(c) / 2 - a("cross_bars")[0]!, face = y + side / 2, toPost = (m: Mesh, from: number) => place(rotate(m, [1, 0, 0], (-s * Math.PI) / 2), [0, s * from, z]);
  const plate = c.kit.box(long, high, t, { bevel: b }), bolt = fine ? merge(hexed(flats, head, wt), stub(c.kit.circleOutline(washer, 2 * few), wt, { round: true })) : hexed(flats, head + wt, 0);
  return { plated: toPost(fine ? plate : stub(square(0, 0, long, high), t), face), zinc: merge(both.map((q) => place(toPost(bolt, face + t), [q * step, 0, 0]))) };
}
const hexed = (flats: number, h: number, z: number) => place(stub(sixSided(flats), h), [0, 0, z]);
/** The joints of a row with bars: after each cell but the last. */
const joints = (c: C) => cells(c).filter((q) => q.nth < c.p("cell.in_row") - 1), atCell = (c: C, q: Cell) => q.rack === FAR && q.row === BACK && [0, 1].includes(c.p("cell.changed") - 1 - q.nth);
/** Meshes made for a joint (x along the row, its middle on the gap) at each of these. */
const atJoints = (c: C, m: Mesh, list: readonly Cell[]) => merge(list.map((q) => place(rotate(m, [0, 0, 1], Math.PI / 2), [q.at[0], q.at[1] + pitch(c) / 2, q.at[2]])));
function connectors(c: C, mine: boolean) {
  const list = joints(c).filter((q) => atCell(c, q) === mine), k = both.map((s) => connector(c, s, mine));
  return ["plated", "zinc"].map((m) => c.kit.part(m, atJoints(c, merge(k.map((q) => q[m]!)), list)));
}
/** The sheet of foam between two jars, across the row. */
function foam(c: C, mine: boolean) { const [t, w, z0, z1] = of(c).a("foam") as [number, number, number, number]; return c.kit.part("foam", atJoints(c, block(c, [-t / 2, t / 2], [-w / 2, w / 2], [z0, z1]), joints(c).filter((q) => atCell(c, q) === mine))); }
/** The clear cover over one row. */
function cover(c: C, rack: number, row: number) {
  const [w, under, t, long] = of(c).a("cover") as [number, number, number, number], foot = of(c).a("lid")[1]!, o: Vec2[] = [[-w / 2, foot], [-w / 2 + t, foot], [-w / 2 + t, under], [w / 2 - t, under], [w / 2 - t, foot], [w / 2, foot], [w / 2, under + t], [-w / 2, under + t]];
  return c.kit.part("clear_cover", place(alongY(extrude(o, long), long / 2), spot(c, rack, c.arr("rack.rows")[row], 0, c.arr("rack.shelf")[row])));
}

/** A pair of cables from the posts at the end of one row to those of another; `end` is -1 or 1 along the row, `corners` the ones between. */
function cablePair(c: C, end: number, from: [number, number], to: [number, number], corners: (pair: number, a: Vec3, b: Vec3) => Vec3[]): Record<string, Mesh[]> {
  const { a, n } = of(c), [r, rs, ls, bend] = a("cable") as [number, number, number, number], [h, t, past] = a("lug_plate") as [number, number, number], [y, side] = a("posts") as [number, number], z = a("bar")[3]!, out = a("cable_out"), [flats, head, , wt] = a("bar_bolt") as [number, number, number, number], seg = a("facets")[2]!;
  const last = along(c, c.p("cell.in_row") - 1) + a("cross_bars")[0]!, off = y + side / 2 + t / 2, got: Record<string, Mesh[]> = { cable: [], dark_plastic: [], plated: [], zinc: [] };
  // the post of a row that cable `pair` starts from: the two posts that look at each other make the inner cable
  const place2 = ([rack, row]: [number, number], s: number) => ({ s, rack, at: spot(c, rack, c.arr("rack.rows")[row] + s * off, end * last, c.arr("rack.shelf")[row] + z) });
  for (const pair of [0, 1]) {
    const sides = from[0] === to[0] ? (pair ? [-1, 1] : [1, -1]) : pair ? [1, 1] : [-1, -1], A = place2(from, sides[0]!), B = place2(to, sides[1]!), far = (p: Vec3): Vec3 => [p[0], c.p("rack.middle") + end * out[pair]!, p[2]], start = (p: Vec3): Vec3 => [p[0], p[1] + end * past, p[2]];
    got.cable!.push(pipe(bends([start(A.at), far(A.at), ...corners(pair, far(A.at), far(B.at)), far(B.at), start(B.at)], bend, 5), r, 0, seg));
    for (const q of [A, B]) {
      const dir = (q.rack === FAR ? -1 : 1) * q.s, flat = (m: Mesh) => rotate(m, [0, 1, 0], (dir * Math.PI) / 2), x0 = q.at[0], y0 = q.at[1];
      got.plated!.push(block(c, [x0 - t / 2, x0 + t / 2], [Math.min(y0 - end * side / 2, y0 + end * past), Math.max(y0 - end * side / 2, y0 + end * past)], [q.at[2] - h / 2, q.at[2] + h / 2]));
      got.dark_plastic!.push(place(pipe([[0, 0, 0], [0, end * ls, 0]], rs, r, seg), start(q.at)));
      const bolt = hexed(flats, head + wt, 0);
      got.zinc!.push(place(flat(bolt), [x0 + (dir * t) / 2, y0, q.at[2]]));
    }
  }
  return got;
}

const made: GroupModule["components"] = {
  C_jar: (c) => {
    const { a, n } = of(c), [x, t] = a("rests") as [number, number], half = a("size")[0]! / 2 - a("wall")[0]!;
    return [c.kit.part("clear_jar", jar(c, 5)), c.kit.part("clear_rest", merge(both.map((s) => block(c, [-half, half], [s * x - t / 2, s * x + t / 2], [a("wall")[1]!, n("plate_foot")])))), c.kit.part("dark_plastic", lines(c))];
  },
  C_cover: (c) => {
    const { a } = of(c), [L, W] = a("size") as [number, number], [z0, z1, b] = a("lid") as [number, number, number], [neck] = a("vent_neck") as [number], [, side] = a("posts") as [number, number], [, , rp, hp] = a("plugs") as [number, number, number, number], [round, , , few] = a("facets") as [number, number, number, number];
    const holes = [c.kit.circleOutline(neck, 2 * round), ...posts(c).map(([x, y]) => square(x, y, side))];
    return [c.kit.part("lid", place(pierced(c.kit, c.kit.roundedRectOutline(L, W, a("corner")[0]!, 5), holes, z1 - z0, b, 30), [0, 0, z0])), c.kit.part("plug", copies(cylinder(rp, hp, { segments: 2 * few, bevel: hp / 8 }), plugs(c).map(([x, y]) => [x, y, z1] as Vec3))), c.kit.part("sign", signs(c))];
  },
  C_flame_arrester: (c) => { const { l, a } = of(c), seg = 2 * a("facets")[0]!; return (["vent_foot", "vent_stone", "vent_cap"] as const).map((m) => c.kit.part(m, turned(l(m) as Vec2[], seg))); },
  C_posts: (c) => {
    const { a } = of(c), [, side, b] = a("posts") as [number, number, number], [rs, hs, bs] = a("seal") as [number, number, number], z1 = a("lid")[1]!, low = a("cross_bars")[2]!, bars = leads(c, a("lug")[1]!);
    const post = drilled(c, low), nut = pierced(c.kit, c.kit.circleOutline(rs, 2 * a("facets")[1]!), [square(0, 0, side)], hs, bs, 30), at = (m: Mesh, from: number, z: number) => copies(m, posts(c).slice(from, from + 2).map(([x, y]) => [x, y, z] as Vec3));
    return [c.kit.part("post", merge(at(post, 0, 0), at(post, 2, 0))), c.kit.part("lead", merge(bars.flatMap((q) => [...q.along, ...q.risers, q.across].map(([x, y, z]) => block(c, x!, y!, z!, b))))), c.kit.part("seal_plus", at(nut, 0, z1)), c.kit.part("seal_minus", at(nut, 2, z1))];
  },
  C_positive_plates: (c) => c.kit.part("plate_plus", plateSet(c, 0)),
  C_negative_plates: (c) => [c.kit.part("plate_minus", plateSet(c, 1)), c.kit.part("lead", merge(both.map((s) => grid(c, s))))],
  C_separators: (c) => {
    const { a, n } = of(c), [t, w, top] = a("separator") as [number, number, number], at = plates(c).flat().sort((p, q) => p - q), thick = a("plate_thick");
    // each stands half-way between the faces of its two plates
    return c.kit.part("separator", merge(at.slice(1).map((x, i) => { const here = plates(c)[0].includes(x), d = (thick[here ? 1 : 0]! - thick[here ? 0 : 1]!) / 4, m = (x + at[i]!) / 2 + d; return block(c, [m - t / 2, m + t / 2], [-w / 2, w / 2], [n("plate_foot"), top]); })));
  },
  // all the acid round the plates and what is above them; that between the plates is left out
  C_acid: (c) => {
    const { a, n } = of(c), [L, W] = a("size") as [number, number], [w, floor] = a("wall") as [number, number], [x, t] = a("rests") as [number, number], half = [L / 2 - w, W / 2 - w] as const, [, sw, st] = a("separator") as [number, number, number], foot = n("plate_foot"), [, low] = a("cross_bars") as [number, number], [y] = a("posts") as [number];
    const box = (p: number[], q: number[], r: number[]): [Vec3, Vec3] => [[p[0]!, q[0]!, r[0]!], [p[1]!, q[1]!, r[1]!]], bars = leads(c, st).flatMap((q) => [...q.along.map(([p, r]) => { const m = (r![0]! + r![1]!) / 2, e = a("lug")[0]! / 2; return box(p!, [m - e, m + e], [st, low]); }), box(q.across[0]!, q.across[1]!, [low, q.across[2]![1]!]), ...both.map((s) => box(q.across[0]!, [s * y - (q.across[0]![1]! - q.across[0]![0]!) / 2, s * y + (q.across[0]![1]! - q.across[0]![0]!) / 2], [low, 1]))]);
    return c.kit.part("acid", carved(c.kit, [-half[0], -half[1], floor], [half[0], half[1], n("acid_top")], [box([-L, L], [-sw / 2, sw / 2], [foot, st]), ...both.map((s) => box([-L, L], [s * x - t / 2, s * x + t / 2], [0, foot])), ...bars]));
  },
  C_other_cells: (c) => {
    const list = cells(c).filter((q) => !q.changed), beside = (q: Cell) => q.rack === FAR && q.row === BACK && Math.abs(q.nth + 1 - c.p("cell.changed")) === 1, [far, near] = [false, true].map((b) => closed(c, b)) as [Record<string, Mesh>, Record<string, Mesh>];
    const ends = [0, c.p("cell.in_row") - 1].flatMap((nth, i) => list.filter((q) => q.nth === nth).map((q) => atCells(grid(c, (i ? 1 : -1) * way(q.rack, q.row)), [q])));      // the last plate of a row is seen whole
    return Object.keys(far).map((m) => c.kit.part(m, merge(atCells(far[m]!, list.filter((q) => !beside(q))), atCells(near[m]!, list.filter(beside)), ...(m === "lead" ? ends : []))));
  },
  C_cell_connectors: (c) => connectors(c, true),
  C_other_connectors: (c) => connectors(c, false),
  C_foam_at_cell: (c) => foam(c, true),
  C_foam_spacers: (c) => foam(c, false),
  C_cover_at_cell: (c) => cover(c, FAR, BACK),
  C_cover_before_cell: (c) => cover(c, FAR, FRONT),
  C_covers_near: (c) => [cover(c, NEAR, FRONT), cover(c, NEAR, BACK)].reduce((p, q) => c.kit.part(p.material, c.kit.merge(p.mesh, q.mesh))),
  C_row_cables: (c) => {
    const floor = of(c).n("cable_floor"), up = (_: number, a: Vec3, b: Vec3): Vec3[] => [[b[0], a[1], a[2]]], under = (_: number, a: Vec3, b: Vec3): Vec3[] => [[a[0], a[1], floor], [b[0], b[1], floor]];
    const sets = [cablePair(c, 1, [FAR, FRONT], [FAR, BACK], up), cablePair(c, 1, [NEAR, FRONT], [NEAR, BACK], up), cablePair(c, -1, [FAR, BACK], [NEAR, BACK], under)];
    const [foot, top, high, t, long] = of(c).a("ramp") as [number, number, number, number, number], y = c.p("rack.middle") - (of(c).a("cable_out")[0]! + of(c).a("cable_out")[1]!) / 2, o: Vec2[] = [[-foot / 2, 0], [t * 2 - foot / 2, 0], [t - top / 2, high - t], [top / 2 - t, high - t], [foot / 2 - t * 2, 0], [foot / 2, 0], [top / 2, high], [-top / 2, high]];
    return [...Object.keys(sets[0]!).map((m) => c.kit.part(m, merge(sets.flatMap((q) => q[m]!)))), c.kit.part("ramp", place(alongX(extrude(o, long), -long / 2), [0, y, 0]))];
  },
  C_terminal_plates: (c) => {
    const { a, l } = of(c), [w, h, t, out, b] = a("end_plate") as [number, number, number, number, number], [flats, head] = a("end_bolt") as [number, number], [rw, re, apart, rim] = a("insulator") as [number, number, number, number], [bw, bt] = a("bracket") as [number, number], [y, side] = a("posts") as [number, number], bar = a("bar"), seg = a("facets")[1]!, [cs] = c.arr("rack.channel") as [number], [lt] = c.arr("rack.liner") as [number];
    const post = along(c, 0) - a("cross_bars")[0]!, z = c.arr("rack.shelf")[FRONT] + bar[3]!, zp = z + (bar[1]! - h) / 2 + b * 2, rail = along(c, 0) - a("size")[0]! / 2 - c.p("rack.end_gap") - lt - cs, zr = c.arr("rack.shelf")[FRONT] + c.arr("rack.side_up")[1] - cs / 2, mid = c.arr("rack.rows")[FRONT] as number;
    const wide = rail - bt + out, mine = [FAR, NEAR].map((rack) => {
      const at = (m: Mesh) => place(m, spot(c, rack, mid, 0, 0)), face = (m: Mesh) => rotate(m, [1, 0, 0], Math.PI / 2);      // up becomes outward (-y)
      const insulator = turned([[0, 0], [re, 0], [re, rim], [rw, 2 * rim], [rw, wide - 2 * rim], [re, wide - rim], [re, wide], [0, wide]], seg);
      return { plated: at(merge(place(face(c.kit.box(w, h, t, { bevel: b })), [0, -out, zp]), both.map((s) => block(c, s > 0 ? [y + side / 2, y + side / 2 + bar[2]!] : [-y - side / 2 - bar[2]!, -y - side / 2], [-out, post + side / 2], [z - bar[1]! / 2, z + bar[1]! / 2])))),
        insulator: at(merge(both.map((s) => place(face(insulator), [s * apart, rail - bt, zp])))),
        rack_paint: at(merge(both.map((s) => block(c, [s * apart - bw / 2, s * apart + bw / 2], [rail - bt, rail], [zr, zp + re])))),
        zinc: at(merge(l("end_bolts").map(([x, q]) => place(face(hexed(flats, head, 0)), [x!, -out - t, zp + q!])), both.map((s) => place(rotate(hexed(a("bar_bolt")[0]!, a("bar_bolt")[1]! + a("bar_bolt")[3]!, 0), [0, 1, 0], (s * Math.PI) / 2), [s * (y + side / 2 + bar[2]!), post, z])))) };
    });
    return (["plated", "insulator", "rack_paint", "zinc"] as const).map((m) => c.kit.part(m, merge(mine.map((q) => q[m]))));
  },
};/** The parts of the opened cell are made in its own frame; everything else across and along the racks, and used in the model's frame. */
const IN_CELL = new Set(["C_jar", "C_cover", "C_flame_arrester", "C_posts", "C_positive_plates", "C_negative_plates", "C_separators", "C_acid"]);
export const components: GroupModule["components"] = Object.fromEntries(Object.entries(made).map(([id, f]) => [id, IN_CELL.has(id) ? f : (c: C) => toModel(c, f(c) as Part | Part[])]));

/** All plates of one kind with their tabs. */
function plateSet(c: C, kind: 0 | 1): Mesh {
  const { a, n } = of(c), [w, h] = a("plate") as [number, number], t = a("plate_thick")[kind]!, [lw, top] = a("lug") as [number, number], y = a("lug_bars")[kind]!, z0 = n("plate_foot"), z1 = z0 + h;
  const outline: Vec2[] = [[-w / 2, z0], [w / 2, z0], [w / 2, z1], ...[y, -y].flatMap((m): Vec2[] => [[m + lw / 2, z1], [m + lw / 2, top], [m - lw / 2, top], [m - lw / 2, z1]]), [-w / 2, z1]];
  return merge(plates(c)[kind].map((x) => alongX(extrude(outline, t), x - t / 2)));
}
