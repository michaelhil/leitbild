// The cells: one open, part by part; the other fifty-nine from outside, with what is seen of their plates through the jar. And what joins
// them. In a cell's own frame x runs along the row, y across it from its plus posts to its minus posts, z up from the underside of its jar.
// The pieces of the open cell are separate closed solids that only touch, so that it can be cut. Sizes: params/cell.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { carved, pierced } from "../../../generator/skin.ts";
import { bends, copies, cylinder, pipe, turned } from "../../../generator/lattice.ts";
import { BACK, FAR, FRONT, NEAR, along, alongX, alongY, atCells, block, cells, extrude, free, jointSide, merge, pitch, place, post, rotate, sheet, sixSided, spot, square, strip, stub, toModel, type C, type Cell } from "./place.ts";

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
/** The straps that join the tabs of one kind and carry the current up to its two posts, as limits in x, y and z: plus, then minus. */
function straps(c: C): number[][][] {
  const { a } = of(c), [w, top] = a("strap") as [number, number], low = a("lug")[1]!, y = a("posts")[1]!, thick = a("plate_thick");
  return plates(c).map((at, kind) => { const t = thick[kind]!, side = kind ? 1 : -1; return [[at[0]! - t / 2, at.at(-1)! + t / 2], [side * y - w / 2, side * y + w / 2], [low, top]]; });
}
/** The middles of the four posts: the two plus ones at -y, then the two minus ones. */
const posts = (c: C): [number, number][] => { const [x, y] = of(c).a("posts") as [number, number]; return [[-x, -y], [x, -y], [-x, y], [x, y]]; };
const plugs = (c: C): [number, number][] => { const [x, y] = of(c).a("plugs") as [number, number]; return [[x, y], [-x, -y]]; };
/** A post from a height up, with the hole for its bolt. */
function drilled(c: C, low: number): Mesh {
  const { a } = of(c), [, , side, b] = a("posts") as [number, number, number, number], H = a("size")[2]!, eye = c.kit.circleOutline(a("bar_bolt")[4]!, a("facets")[3]!).map(([x, z]): Vec2 => [x, z + a("bar")[3]!]);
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

/** The nut that seals a post, and the narrow ring of its colour on it, each round the post's square. */
const nut = (c: C, steps: number) => { const { a } = of(c), [r, h, b] = a("seal") as [number, number, number]; return pierced(c.kit, c.kit.circleOutline(r, steps), [square(0, 0, a("posts")[2]!)], h, b, 30); };
const ring = (c: C, steps: number) => { const { a } = of(c), [r, h] = a("ring") as [number, number]; return pierced(c.kit, c.kit.circleOutline(r, steps), [square(0, 0, a("posts")[2]!)], h, 0, 30); };

/** One of the fifty-nine: what is seen of it, with as few points as that takes. Its separators, tabs and the acid between its plates are left out. `near`: next to the open one. */
function closed(c: C, near: boolean): Record<string, Mesh> {
  const { a, n, l } = of(c), [L, W, H] = a("size") as [number, number, number], [z0, z1, b] = a("lid") as [number, number, number], [w, floor] = a("wall") as [number, number], [pw, ph] = a("plate") as [number, number], thick = a("plate_thick"), foot = n("plate_foot"), top = a("strap")[1]!;
  const [plus, minus] = plates(c), [, , side, broken] = a("posts") as [number, number, number, number], [rs, hs] = a("seal") as [number, number], [rr, hr] = a("ring") as [number, number], [round, seal, few] = a("facets_far") as [number, number, number], [, , rPlug, hPlug] = a("plugs") as [number, number, number, number], [lineLow, lineHigh, lw, out] = a("lines") as [number, number, number, number];
  const pack = (at: number[], t: number) => merge(at.map((x) => sheet([x - t / 2, x + t / 2], [-pw / 2, pw / 2], [foot, foot + ph]))), disc = (r: number, h: number, at: Vec3, sides = round, lit = true) => place(stub(c.kit.circleOutline(r, sides), h, { round: true, lit }), at), vent = l("vent_foot")[5]![1]!, stone = l("vent_stone"), cap = l("vent_cap");
  const rings = (from: number) => merge(posts(c).slice(from, from + 2).map(([x, y]) => disc(rr, hr, [x, y, z1 + hs], seal))), wide = W - 2 * w, acid = square(0, (floor + n("acid_top")) / 2, wide, n("acid_top") - floor), room = square(0, foot + ph / 2, a("separator")[1]!, ph);
  const line = strip(L - 2 * a("corner")[0]!, lw, out + w / 2), lineOn = (z: number, s: number) => place(rotate(line, [1, 0, 0], (-s * Math.PI) / 2), [0, s * (W - w) / 2, z]), up = z1 + hs + hr;
  return {
    clear_jar: jar(c, 2, false), lid: place(c.kit.roundedBox(L, W, z1 - z0, a("corner")[0]!, { segments: 2, bevelTop: b }), [0, 0, z0]), plate_plus: pack(plus, thick[0]!), plate_minus: pack(minus, thick[1]!),
    lead: merge([...straps(c).map(([x, y, z]) => post(x!, y!, [foot + ph, z![1]!], false)), ...posts(c).map(([x, y]) => post([x - side / 2, x + side / 2], [y - side / 2, y + side / 2], [top, z0], false))]),
    sign: signs(c), post: merge(posts(c).map(([x, y]) => near ? place(drilled(c, up), [x, y, 0]) : block(c, [x - side / 2, x + side / 2], [y - side / 2, y + side / 2], [up, H], broken))),
    seal: merge(posts(c).map(([x, y]) => disc(rs, hs, [x, y, z1], seal))), ring_plus: rings(0), ring_minus: rings(2),
    // the vent's cap reaches down over its porous ring, which is not drawn
    vent_foot: disc(l("vent_foot")[4]![0]!, vent - z1, [0, 0, z1]), vent_cap: c.kit.loft([[cap[1]![0]!, stone[1]![1]!], cap[3]!, cap[5]!].map(([r, z]) => c.kit.circleOutline(r!, round).map(([x, y]) => [x, y, z!] as Vec3))),
    plug: merge(plugs(c).map(([x, y]) => disc(rPlug, hPlug, [x, y, z1], few))), dark_plastic: merge([lineLow, lineHigh].flatMap((z) => both.map((s) => lineOn(z, s)))), acid: alongX(pierced(c.kit, acid, [room], L - 2 * w), -(L - 2 * w) / 2),
  };
}

/** The two bars of a joint with their four bolts, made across (x) and along (y) the racks: the four posts it joins, two of each cell, on the
 *  line x = 0, the middles of the two cells at y = -pitch / 2 and pitch / 2, z from their underside. `fine`: the open cell's, with washers. */
function joint(c: C, fine: boolean): Record<string, Mesh> {
  const { a } = of(c), [long, high, t, z, b] = a("bar") as [number, number, number, number, number], [flats, head, washer, wt] = a("bar_bolt") as [number, number, number, number], [px, , side] = a("posts") as [number, number, number], few = a("facets")[3]!, half = pitch(c) / 2;
  const bolt = (f: number) => rotate(fine && f > 0 ? merge(hexed(flats, head, wt), stub(c.kit.circleOutline(washer, 2 * few), wt, { round: true })) : hexed(flats, head, 0), [0, 1, 0], (f * Math.PI) / 2), faces = fine ? both : [1];
  return {
    // the others with few points, their long edges lit as if broken
    plated: merge(both.map((f) => { const x = f > 0 ? [side / 2, side / 2 + t] : [-side / 2 - t, -side / 2], y = [-long / 2, long / 2], zz = [z - high / 2, z + high / 2]; return fine ? block(c, x, y, zz, b) : post(x, y, zz, false); })),
    zinc: merge([-half - px, -half + px, half - px, half + px].flatMap((y) => faces.map((f) => place(bolt(f), [f * (side / 2 + t), y, z])))),
  };
}
const hexed = (flats: number, h: number, z: number) => place(stub(sixSided(flats), h), [0, 0, z]);
/** The joints of a row: after each cell but the last. */
const joints = (c: C) => cells(c).filter((q) => q.nth < c.p("cell.in_row") - 1), atCell = (c: C, q: Cell) => q.rack === FAR && q.row === BACK && [0, 1].includes(c.p("cell.changed") - 1 - q.nth);
/** A mesh made for a joint at each of these: on the line of its posts, or (`middle`) in the middle of the row. */
const atJoints = (c: C, m: Mesh, list: readonly Cell[], middle = false) => merge(list.map((q) => place(m, [q.at[0] + (middle ? 0 : jointSide(c, q.rack, q.row, q.nth) * c.arr("cell.posts")[1]), q.at[1] + pitch(c) / 2, q.at[2]])));
function connectors(c: C, mine: boolean) {
  const list = joints(c).filter((q) => atCell(c, q) === mine), k = joint(c, mine);
  return ["plated", "zinc"].map((m) => c.kit.part(m, atJoints(c, k[m]!, list)));
}
/** The sheet of foam between two jars, across the row. */
function foam(c: C, mine: boolean) { const [t, w, z0, z1] = of(c).a("foam") as [number, number, number, number]; return c.kit.part("foam", atJoints(c, block(c, [-w / 2, w / 2], [-t / 2, t / 2], [z0, z1]), joints(c).filter((q) => atCell(c, q) === mine), true)); }
/** The clear cover over one row. */
function cover(c: C, rack: number, row: number) {
  const [w, under, t, long] = of(c).a("cover") as [number, number, number, number], foot = of(c).a("lid")[1]!, o: Vec2[] = [[-w / 2, foot], [-w / 2 + t, foot], [-w / 2 + t, under], [w / 2 - t, under], [w / 2 - t, foot], [w / 2, foot], [w / 2, under + t], [-w / 2, under + t]];
  return c.kit.part("clear_cover", place(alongY(extrude(o, long), long / 2), spot(c, rack, c.arr("rack.rows")[row], 0, c.arr("rack.shelf")[row])));
}

/** Where the rails across the ends of the rows end, outward: the face that cleats and the cables' bends keep clear of, from the middle of the racks. */
const railEnd = (c: C) => along(c, c.p("cell.in_row") - 1) + of(c).a("size")[0]! / 2 + c.p("rack.end_gap") + c.arr("rack.liner")[0] + c.arr("rack.channel")[0];
/** The two bars on the free posts of a row's end cell, from its inner post to `reach` past the middle of that cell (outward, `end`), with a bolt in
 *  each post; in the racks' frame, at that cell. */
function endBars(c: C, end: number, reach: number): Record<string, Mesh> {
  const { a } = of(c), [, high, t, z, b] = a("bar") as [number, number, number, number, number], [flats, head] = a("bar_bolt") as [number, number], [px, , side] = a("posts") as [number, number, number], y0 = -end * (px + side / 2 + a("gaps")[0]!);
  return {
    plated: merge(both.map((f) => block(c, f > 0 ? [side / 2, side / 2 + t] : [-side / 2 - t, -side / 2], [Math.min(y0, end * reach), Math.max(y0, end * reach)], [z - high / 2, z + high / 2], b))),
    zinc: merge([-px, px].flatMap((y) => both.map((f) => place(rotate(hexed(flats, head, 0), [0, 1, 0], (f * Math.PI) / 2), [f * (side / 2 + t), y, z])))),
  };
}
/** A pair of cables between the ends (`end` -1 or 1 along the rows) of two rows: each from a lug on one face of the bars on the free posts of the
 *  one row to a lug on the other; held by cleats where they pass the rails across the end of a back row. `corners`: the points between, from
 *  where they have left the one row to where they come to the other. */
function cablePair(c: C, end: number, from: [number, number], to: [number, number], corners: (a: Vec3, b: Vec3) => Vec3[]): Record<string, Mesh[]> {
  const { a } = of(c), [r, rs, ls, bend] = a("cable") as [number, number, number, number], [h, t, palm] = a("lug_plate") as [number, number, number], [px, py, side] = a("posts") as [number, number, number], bar = a("bar"), out = a("cable_out"), [flats, head] = a("bar_bolt") as [number, number], seg = a("facets")[2]!;
  const [m, past, play] = a("cleat") as [number, number, number], [s] = c.arr("rack.channel") as [number], got: Record<string, Mesh[]> = { cable: [], dark_plastic: [], plated: [], zinc: [] };
  const ends = ([rack, row]: [number, number]) => { const f = free(c, rack, row, end), q = f.cell; return { row, x: q.at[0] + f.side * py, y: q.at[1] + end * (px + side / 2), z: q.at[2] + bar[3]!, bars: endBars(c, end, px + side / 2 + palm), at: [q.at[0] + f.side * py, q.at[1], q.at[2]] as Vec3 }; };
  const A = ends(from), B = ends(to), d = Math.sign(B.x - A.x), lug = (e: { x: number }, f: number) => e.x + f * (side / 2 + bar[2]! + t / 2), far = (x: number, z: number, pair: number): Vec3 => [x, c.p("rack.middle") + end * out[pair]!, z];
  // the cable that starts ahead (across, toward the other row) takes the nearer way round, and comes to the face behind: so they never cross
  const faces = [[d, -d], [-d, d]] as const;
  for (const pair of [0, 1]) {
    const [fa, fb] = faces[pair]!, sa: Vec3 = [lug(A, fa), A.y + end * palm, A.z], sb: Vec3 = [lug(B, fb), B.y + end * palm, B.z];
    got.cable!.push(pipe(bends([sa, far(sa[0], sa[2], pair), ...corners(far(sa[0], sa[2], pair), far(sb[0], sb[2], pair)), far(sb[0], sb[2], pair), sb], bend, 5), r, 0, seg));
    for (const [e, f, st] of [[A, fa, sa], [B, fb, sb]] as const) {
      const x = st[0], y0 = e.y, y1 = st[1];
      got.plated!.push(block(c, [x - t / 2, x + t / 2], [Math.min(y0, y1), Math.max(y0, y1)], [e.z - h / 2, e.z + h / 2]));
      got.dark_plastic!.push(place(pipe([[0, 0, 0], [0, end * ls, 0]], rs, r, seg), st));
      got.zinc!.push(place(rotate(hexed(flats, head, 0), [0, 1, 0], (f * Math.PI) / 2), [x + (f * t) / 2, (y0 + y1) / 2, e.z]));
    }
  }
  // the bars on the free posts, and a cleat on each rail across the end of a back row that the pair passes on its way up or down
  for (const e of [A, B]) {
    for (const k of ["plated", "zinc"]) got[k]!.push(place(e.bars[k]!, e.at));
    if (e.row !== BACK) continue;
    const xs = [faces[0]![e === A ? 0 : 1], faces[1]![e === A ? 0 : 1]].map((f) => lug(e, f)), y = c.p("rack.middle") + end * railEnd(c), y1 = c.p("rack.middle") + end * (out[1]! + r + past);
    const outline = square((Math.min(...xs) + Math.max(...xs)) / 2, (y + y1) / 2, Math.abs(xs[0]! - xs[1]!) + 2 * (r + m), Math.abs(y1 - y)), holes = xs.map((x, pair) => c.kit.circleOutline(r + play, seg).map(([u, v]): Vec2 => [u + x, v + c.p("rack.middle") + end * out[pair]!]));
    for (const v of c.arr("rack.side_up") as number[]) got.dark_plastic!.push(place(pierced(c.kit, outline, holes, s, a("gaps")[1]!), [0, 0, c.arr("rack.shelf")[BACK] + v - s / 2]));
  }
  return got;
}

const made: GroupModule["components"] = {
  C_jar: (c) => {
    const { a, n } = of(c), [x, t] = a("rests") as [number, number], half = a("size")[0]! / 2 - a("wall")[0]!;
    return [c.kit.part("clear_jar", jar(c, 5)), c.kit.part("clear_rest", merge(both.map((s) => block(c, [-half, half], [s * x - t / 2, s * x + t / 2], [a("wall")[1]!, n("plate_foot")])))), c.kit.part("dark_plastic", lines(c))];
  },
  C_cover: (c) => {
    const { a } = of(c), [L, W] = a("size") as [number, number], [z0, z1, b] = a("lid") as [number, number, number], [neck] = a("vent_neck") as [number], [, , side] = a("posts") as [number, number, number], [, , rp, hp] = a("plugs") as [number, number, number, number], [round, , , few] = a("facets") as [number, number, number, number];
    const holes = [c.kit.circleOutline(neck, 2 * round), ...posts(c).map(([x, y]) => square(x, y, side))];
    return [c.kit.part("lid", place(pierced(c.kit, c.kit.roundedRectOutline(L, W, a("corner")[0]!, 5), holes, z1 - z0, b, 30), [0, 0, z0])), c.kit.part("plug", copies(cylinder(rp, hp, { segments: 2 * few, bevel: hp / 8 }), plugs(c).map(([x, y]) => [x, y, z1] as Vec3))), c.kit.part("sign", signs(c))];
  },
  C_flame_arrester: (c) => { const { l, a } = of(c), seg = 2 * a("facets")[0]!; return (["vent_foot", "vent_stone", "vent_cap"] as const).map((m) => c.kit.part(m, turned(l(m) as Vec2[], seg))); },
  C_posts: (c) => {
    const { a } = of(c), z1 = a("lid")[1]!, hs = a("seal")[1]!, b = a("posts")[3]!, steps = 2 * a("facets")[1]!;
    const at = (m: Mesh, from: number, z: number) => copies(m, posts(c).slice(from, from + 2).map(([x, y]) => [x, y, z] as Vec3)), post = drilled(c, a("strap")[1]!), seal = nut(c, steps), band = ring(c, steps);
    return [c.kit.part("post", merge(at(post, 0, 0), at(post, 2, 0))), c.kit.part("lead", merge(straps(c).map(([x, y, z]) => block(c, x!, y!, z!, b)))), c.kit.part("seal", merge(at(seal, 0, z1), at(seal, 2, z1))), c.kit.part("ring_plus", at(band, 0, z1 + hs)), c.kit.part("ring_minus", at(band, 2, z1 + hs))];
  },
  C_positive_plates: (c) => c.kit.part("plate_plus", plateSet(c, 0)),
  C_negative_plates: (c) => [c.kit.part("plate_minus", plateSet(c, 1)), c.kit.part("lead", merge(both.map((s) => grid(c, s))))],
  C_separators: (c) => {
    const { a, n } = of(c), [t, w, top] = a("separator") as [number, number, number];
    return c.kit.part("separator", merge(separatorsAt(c).map((m) => block(c, [m - t / 2, m + t / 2], [-w / 2, w / 2], [n("plate_foot"), top]))));
  },
  // all the acid in the jar, between the plates too
  C_acid: (c) => {
    const { a, n } = of(c), [L, W] = a("size") as [number, number], [w, floor] = a("wall") as [number, number], [x, t] = a("rests") as [number, number], half = [L / 2 - w, W / 2 - w] as const, [st, sw, stop] = a("separator") as [number, number, number], [pw, ph] = a("plate") as [number, number], foot = n("plate_foot"), thick = a("plate_thick");
    const [lw, ltop] = a("lug") as [number, number], [px, py, side] = a("posts") as [number, number, number], [plus, minus] = plates(c), top = n("acid_top");
    const box = (p: readonly number[], q: readonly number[], r: readonly number[]): [Vec3, Vec3] => [[p[0]!, q[0]!, r[0]!], [p[1]!, q[1]!, r[1]!]];
    // round the stack: all but the room of the stack itself, the straps with the tabs under them, the posts and the ribs under the plates
    const lead = straps(c).map(([p, q]) => box(p!, q!, [stop, a("strap")[1]!])), up = posts(c).map(([p, q]) => box([p - side / 2, p + side / 2], [q - side / 2, q + side / 2], [a("strap")[1]!, 1]));
    const round = carved(c.kit, [-half[0], -half[1], floor], [half[0], half[1], top], [box([-L, L], [-sw / 2, sw / 2], [foot, stop]), ...lead, ...up, ...both.map((s) => box([-L, L], [s * x - t / 2, s * x + t / 2], [0, foot]))]);
    // between the plates: from each face of a plate to the separator beside it, as wide as the separators
    const faces = [plus, minus].flatMap((at, kind) => at.flatMap((m) => both.map((s) => m + s * thick[kind]! / 2))).sort((p, q) => p - q), seps = separatorsAt(c);
    const between = seps.flatMap((m, i) => [[faces[2 * i + 1]!, m - st / 2], [m + st / 2, faces[2 * i + 2]!]]).map(([p, q]) => block(c, [p!, q!], [-sw / 2, sw / 2], [foot, stop]));
    void lw; void ltop; void pw; void ph; void px;
    return c.kit.part("acid", merge(round, ...between));
  },
  C_other_cells: (c) => {
    const list = cells(c).filter((q) => !q.changed), beside = (q: Cell) => q.rack === FAR && q.row === BACK && Math.abs(q.nth + 1 - c.p("cell.changed")) === 1, [far, near] = [false, true].map((b) => closed(c, b)) as [Record<string, Mesh>, Record<string, Mesh>];
    return Object.keys(far).map((m) => c.kit.part(m, merge(atCells(far[m]!, list.filter((q) => !beside(q))), atCells(near[m]!, list.filter(beside)))));
  },
  C_cell_connectors: (c) => connectors(c, true),
  C_other_connectors: (c) => connectors(c, false),
  C_foam_at_cell: (c) => foam(c, true),
  C_foam_spacers: (c) => foam(c, false),
  C_cover_at_cell: (c) => cover(c, FAR, BACK),
  C_cover_before_cell: (c) => cover(c, FAR, FRONT),
  C_covers_near: (c) => [cover(c, NEAR, FRONT), cover(c, NEAR, BACK)].reduce((p, q) => c.kit.part(p.material, c.kit.merge(p.mesh, q.mesh))),
  C_row_cables: (c) => {
    const { a, n } = of(c), floor = n("cable_floor"), up = (p: Vec3, q: Vec3): Vec3[] => [[q[0], p[1], p[2]]], under = (p: Vec3, q: Vec3): Vec3[] => [[p[0], p[1], floor], [q[0], q[1], floor]];
    const sets = [cablePair(c, 1, [FAR, FRONT], [FAR, BACK], up), cablePair(c, 1, [NEAR, FRONT], [NEAR, BACK], up), cablePair(c, -1, [FAR, BACK], [NEAR, BACK], under)];
    // the rubber cover over the cables on the floor: from where one pair has come down at a rack to where it goes up at the other
    const [foot, top, high, t] = a("ramp") as [number, number, number, number], out = a("cable_out"), y = c.p("rack.middle") - (out[0]! + out[1]!) / 2, [, py, side] = a("posts") as [number, number, number];
    const inner = Math.min(...[FAR, NEAR].map((rack) => { const f = free(c, rack, BACK, -1); return Math.abs(f.cell.at[0] + f.side * py) - side / 2 - a("bar")[2]! - a("lug_plate")[1]!; })) - a("cable")[3]! - a("cable")[0]!, long = 2 * inner;
    const o: Vec2[] = [[-foot / 2, 0], [t * 2 - foot / 2, 0], [t - top / 2, high - t], [top / 2 - t, high - t], [foot / 2 - t * 2, 0], [foot / 2, 0], [top / 2, high], [-top / 2, high]];
    return [...Object.keys(sets[0]!).map((m) => c.kit.part(m, merge(sets.flatMap((q) => q[m]!)))), c.kit.part("ramp", place(alongX(extrude(o, long), -long / 2), [0, y, 0]))];
  },
  C_terminal_plates: (c) => {
    const { a, l } = of(c), [w, h, t, out, b] = a("end_plate") as [number, number, number, number, number], [flats, head] = a("end_bolt") as [number, number], [rw, re, apart, rim] = a("insulator") as [number, number, number, number], [bw, bt] = a("bracket") as [number, number], [px, py, side] = a("posts") as [number, number, number], bar = a("bar"), seg = a("facets")[1]!, [cs] = c.arr("rack.channel") as [number], [lt] = c.arr("rack.liner") as [number];
    const [lx, lw, ls, turn, lb] = a("main_lead") as [number, number, number, number, number], [r, rs] = a("cable") as [number, number], lugT = a("lug_plate")[1]!, [bxw, bxd, bxh, bxy, bxb] = a("floor_box") as [number, number, number, number, number], cseg = a("facets")[2]!;
    const z = c.arr("rack.shelf")[FRONT] + bar[3]!, zp = z + (bar[1]! - h) / 2 + b * 2, rail = along(c, 0) - a("size")[0]! / 2 - c.p("rack.end_gap") - lt - cs, zr = c.arr("rack.shelf")[FRONT] + c.arr("rack.side_up")[1] - cs / 2, mid = c.arr("rack.rows")[FRONT] as number, middle = c.p("rack.middle");
    const wide = rail - bt + out, face = (m: Mesh) => rotate(m, [1, 0, 0], Math.PI / 2), insulator = turned([[0, 0], [re, 0], [re, rim], [rw, 2 * rim], [rw, wide - 2 * rim], [re, wide - rim], [re, wide], [0, wide]], seg);
    const bolts = l("end_bolts"), low = Math.min(...bolts.map(([, q]) => q!)) - flats / 2 - a("gaps")[2]!, high = Math.max(...bolts.map(([, q]) => q!)) + flats / 2 + a("gaps")[0]!, outer = -out - t - lugT;
    const mine = [FAR, NEAR].map((rack) => {
      // made from the middle of the front row, x across in the racks' frame, y along from the middle of the racks
      const f = free(c, rack, FRONT, -1), x0 = spot(c, rack, mid, 0, 0)[0], at = (m: Mesh) => place(m, [x0, middle, 0]), bars = endBars(c, -1, out + f.cell.at[1] - middle), here = (m: Mesh) => place(m, [f.cell.at[0] + f.side * py - x0, f.cell.at[1] - middle, f.cell.at[2]]);
      const leads = both.map((s) => { const zb = zp + low - rs, from: Vec3 = [s * lx, outer, zb]; return { from, path: bends([from, [s * lx, -turn, zb], [s * lx, -turn, bxh]], lb, 5) }; });
      return { plated: at(merge(place(face(c.kit.box(w, h, t, { bevel: b })), [0, -out, zp]), here(bars.plated!), ...both.map((s) => block(c, [s * lx - lw / 2, s * lx + lw / 2], [outer, -out - t], [zp + low, zp + high], lugT / 3)))),
        insulator: at(merge(both.map((s) => place(face(insulator), [s * apart, rail - bt, zp])))),
        rack_paint: at(merge(...both.map((s) => block(c, [s * apart - bw / 2, s * apart + bw / 2], [rail - bt, rail], [zr, zp + re])), block(c, [-bxw / 2, bxw / 2], [-bxy - bxd / 2, -bxy + bxd / 2], [0, bxh], bxb))),
        zinc: at(merge(here(bars.zinc!), ...bolts.map(([x, q]) => place(face(hexed(flats, head, 0)), [x!, outer, zp + q!])))),
        cable: at(merge(leads.map((q) => pipe(q.path, r, 0, cseg)))),
        dark_plastic: at(merge(leads.map((q) => place(pipe([[0, 0, 0], [0, -ls, 0]], rs, r, cseg), q.from)))) };
    });
    return (["plated", "insulator", "rack_paint", "zinc", "cable", "dark_plastic"] as const).map((m) => c.kit.part(m, merge(mine.map((q) => q[m]))));
  },
};/** The parts of the opened cell are made in its own frame; everything else across and along the racks, and used in the model's frame. */
const IN_CELL = new Set(["C_jar", "C_cover", "C_flame_arrester", "C_posts", "C_positive_plates", "C_negative_plates", "C_separators", "C_acid"]);
export const components: GroupModule["components"] = Object.fromEntries(Object.entries(made).map(([id, f]) => [id, IN_CELL.has(id) ? f : (c: C) => toModel(c, f(c) as Part | Part[])]));

/** All plates of one kind with their tabs: plus ones with the tab at -y, minus ones at +y. */
function plateSet(c: C, kind: 0 | 1): Mesh {
  const { a, n } = of(c), [w, h] = a("plate") as [number, number], t = a("plate_thick")[kind]!, [lw, top] = a("lug") as [number, number], y = (kind ? 1 : -1) * a("posts")[1]!, z0 = n("plate_foot"), z1 = z0 + h;
  const outline: Vec2[] = [[-w / 2, z0], [w / 2, z0], [w / 2, z1], [y + lw / 2, z1], [y + lw / 2, top], [y - lw / 2, top], [y - lw / 2, z1], [-w / 2, z1]];
  return merge(plates(c)[kind].map((x) => alongX(extrude(outline, t), x - t / 2)));
}

/** Where the separators stand: each half-way between the faces of its two plates. */
function separatorsAt(c: C): number[] {
  const { a } = of(c), [plus] = plates(c), at = plates(c).flat().sort((p, q) => p - q), thick = a("plate_thick");
  return at.slice(1).map((x, i) => { const here = plus.includes(x), d = (thick[here ? 1 : 0]! - thick[here ? 0 : 1]!) / 4; return (x + at[i]!) / 2 + d; });
}
