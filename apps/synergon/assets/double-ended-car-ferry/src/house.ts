// What stands over the cars: the roof with its two oval openings and the sun deck on it, the saloon with its band of windows, the crew house, the
// technical house that widens into the pedestal of the wheelhouse, two funnels on the funnel side, the end masts, rails, stairs and a few things
// that make it a ferry. A house is a ring of wall with real openings, a pane or a door's leaf standing in each, and a deck inside the ring on top.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { bar, lattice, web } from "../../../generator/lattice.ts";
import { section, type Vec2 } from "./lib/form.ts";
import { block, ends, formOf, post, sides, turned, type Six, type Vec3 } from "./lib/plain.ts";

type Four = [number, number, number, number];
const flip = (p: Vec2[], sx: number, sy: number) => p.map(([x, y]): Vec2 => [sx * x, sy * y]);
const lift = (p: Vec2[], z: number) => p.map(([x, y]): Vec3 => [x, y, z]);
/** The same lines at the other end. */
const back = (lines: Vec3[][]) => lines.map((l) => l.map(([x, y, z]): Vec3 => [-x, -y, z]));
/** An outline without the points that lie on a straight line between their neighbours. */
const clean = (o: Vec2[]) => o.filter((p, i) => { const a = o[(i + o.length - 1) % o.length]!, b = o[(i + 1) % o.length]!; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-9; });
/** The hull's inner face beside the decks, as the hull draws it: straight between its lines across. */
function innerOf(c: Ctx): (x: number) => number {
  const f = formOf(c), cols = c.arr("form.columns") as number[], at = (x: number) => section(f, x).half - c.p("shell.thick");
  return (x) => { const a = Math.abs(x), i = Math.max(1, cols.findIndex((q) => q >= a)), p = cols[i - 1]!, q = cols[i]!; return at(p) + (at(q) - at(p)) * (a - p) / (q - p); };
}

/** Rails along lines of points on a deck: posts about a pitch apart, a bar on top and one half way up. Posts and bars have few sides and are shaded as round ones. */
function rails(c: Ctx, lines: Vec3[][]): Mesh[] {
  const k = c.kit, [high, thick, pitch] = c.arr("rail.size") as Vec3, n = c.p("rail.sides"), soft = c.p("rail.soft");
  return lines.flatMap((line) => {
    const lens = line.slice(1).map((q, i) => Math.hypot(q[0] - line[i]![0], q[1] - line[i]![1], q[2] - line[i]![2]));
    const total = lens.reduce((a, b) => a + b, 0), count = Math.max(1, Math.round(total / pitch));
    const at = (s: number): Vec3 => {
      let i = 0; while (i < lens.length - 1 && s > lens[i]!) s -= lens[i++]!;
      const p = line[i]!, q = line[i + 1]!, u = s / lens[i]!; return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];
    };
    return [...Array.from({ length: count + 1 }, (_, j) => k.translate(bar(thick, high, n, soft), at(total * j / count))),
      ...[1, 2].map((h) => k.tubePath(line.map(([x, y, z]): Vec3 => [x, y, z + high / h]), thick, { segments: n, crease: soft }))];
  });
}

/** The roof over the cars: full width amidships, then an arm along each side; between the arms an opening that closes inboard in half an oval. Its lower
 *  part is white; the sun deck's covering lies on it; a white rim stands round each opening, proud of the roof's edge, and carries a rail. */
function roof(c: Ctx) {
  const k = c.kit, inner = innerOf(c), [low, high] = c.arr("roof.high") as Vec2, at = c.p("roof.inner"), [tip, arm] = c.arr("roof.arm") as Vec2;
  const long = c.p("roof.oval"), n = c.p("roof.curve"), plate = c.p("roof.plate"), [proud, thick, down, up] = c.arr("roof.rim") as Four, b = inner(at) - arm, e = c.p("rail.in");
  /** An opening's edge at end 1 on the boat side, `d` further into the deck: from its inner point on the middle line round to the arm, and along the arm to `far`. */
  const edge = (d: number, far: number): Vec2[] => [...Array.from({ length: n + 1 }, (_, i): Vec2 => [at + long - (long + d) * Math.cos(i / n * Math.PI / 2), (b + d) * Math.sin(i / n * Math.PI / 2)]), [far, b + d]];
  const round = (d: number, far: number) => [...edge(d, far).reverse(), ...flip(edge(d, far), 1, -1).slice(1)];
  const q: Vec2[] = [...edge(0, tip), [tip, inner(tip)], ...(c.arr("form.columns") as number[]).filter((x) => x > 0 && x < tip).reverse().map((x): Vec2 => [x, inner(x)])];
  const outline = clean([...q, ...flip(q, -1, 1).reverse(), ...flip(q, -1, -1).slice(1), ...flip(q, 1, -1).reverse().slice(0, -1)]);
  const slab = (z0: number, z1: number) => k.translate(k.extrude(outline, z1 - z0), [0, 0, z0]);
  const inn = round(-proud, tip + proud), out = round(thick, tip + proud), rim = lattice(inn.length - 1, 1, (i, j, s): Vec3 => [...(j ? out : inn)[i]!, s ? high + up : low - down]);
  const line = lift(round((thick - proud) / 2, tip - e), high + up);
  return { white: [slab(low, high - plate), ...ends(k, rim)], grey: slab(high - plate, high), lines: [line, ...back([line])], beside: b + thick + e };
}

/** A house: its walls as one ring with openings, seen from above against the clock from the funnel-side corner at end 1; what stands in the openings; and
 *  the deck on top, inside the ring. A bay holds 0 wall, 1 a window, 2 a white door, 3 a blue door; a door reaches down to the deck. */
function house(c: Ctx, key: string) {
  const k = c.kit, [hx, hy, z0, z1] = c.arr(`${key}.box`) as Four, t = c.p("saloon.wall"), [pitch, wide, sill, head] = c.arr(`${key}.window`) as Four;
  const sag = c.p(`${key}.sag`), bays = c.arr(`${key}.bays`) as unknown as number[][];
  const bow = (y: number) => hx - sag * (y / hy) ** 2, marks = (n: number) => Array.from({ length: n }, (_, q) => (q - (n - 1) / 2) * pitch).flatMap((m) => [m - wide / 2, m + wide / 2]);
  const plan = (d: number) => bays.flatMap((bay, w) => (w % 2 ? [[hx - sag - d, hy - d], ...marks(bay.length).map((m) => [-m, hy - d])] : [[hx - sag - d, d - hy], ...marks(bay.length).map((m) => [bow(m) - d, m])])
    .map(([x, y]): Vec2 => w < 2 ? [x!, y!] : [-x!, -y!]));
  const P = plan(0), Q = plan(t), rows = [z0, sill, head, z1], kind = new Map<number, number>();
  bays.reduce((cell, bay) => { bay.forEach((v, q) => kind.set(cell + 1 + 2 * q, v)); return cell + 1 + 2 * bay.length; }, 0);
  const wall = lattice(P.length, rows.length - 1, (i, j, s): Vec3 => [...(s ? P : Q)[i]!, rows[j]!], { wrap: true, open: (i, j) => (kind.get(i) ?? 0) > [1, 0, 9][j]! });
  /** A plate that stands in opening `i` from `a` up to `b`, between two parts of the wall's thickness and two parts of the opening's width. */
  const leaf = (i: number, a: number, b: number, [d0, d1]: number[], [f0, f1]: number[] = [0, 1]) => lattice(1, 1, (u, v, s): Vec3 => {
    const on = (R: Vec2[]): Vec2 => { const p = R[i]!, q = R[(i + 1) % R.length]!, g = u ? f1! : f0!; return [p[0] + (q[0] - p[0]) * g, p[1] + (q[1] - p[1]) * g]; }, p = on(P), q = on(Q), d = s ? d1! : d0!;
    return [p[0] + (q[0] - p[0]) * d, p[1] + (q[1] - p[1]) * d, v ? b : a];
  });
  const of = (v: number) => [...kind].filter(([, x]) => x === v).map(([i]) => i), pane = c.arr("house.pane") as number[], door = c.arr("house.door") as number[];
  const panes = c.p(`${key}.panes`), [bw, b0, b1] = c.arr("house.bar") as Vec3;
  const bars = of(1).flatMap((i) => Array.from({ length: panes - 1 }, (_, q) => leaf(i, sill, head, [b0, b1], [(q + 1) / panes - bw / wide, (q + 1) / panes + bw / wide])));
  return { wall, glass: of(1).map((i) => leaf(i, sill, head, pane)), white: [...of(2).map((i) => leaf(i, z0, head, door)), ...bars],
    blue: of(3).map((i) => leaf(i, z0, head, door)), top: k.translate(k.extrude(clean(Q), t), [0, 0, z1 - t]) };
}
/** The lines of the rail round a house's roof, a quarter at a time: along a side from amidships to a place before the corner, or to the corner, and from the corner round
 *  the end to a gap on the middle line. */
function around(c: Ctx, key: string, [end1, end2]: number[], stop?: number): Vec3[][] {
  const [hx, hy, , z] = c.arr(`${key}.box`) as Four, sag = c.p(`${key}.sag`), d = c.p("saloon.wall") / 2, n = sag > 0 ? c.p("roof.curve") : 1, y0 = hy - d;
  return [1, -1].flatMap((sx) => [1, -1].flatMap((sy): Vec3[][] => [[[0, sy * y0, z], [sx * (stop ?? hx - sag - d), sy * y0, z]],
    Array.from({ length: n + 1 }, (_, j): Vec3 => { const y = y0 + ((sx > 0 ? end1! : end2!) - y0) * j / n; return [sx * (hx - sag * (y / hy) ** 2 - d), sy * y, z]; })]));
}

/** The technical house and, over it, the pedestal that widens to the platform the wheelhouse stands on: one hollow ring, the platform's deck,
 *  and the line of its rail, which is open at end 1 where the stair comes up. */
function pedestal(c: Ctx) {
  const k = c.kit, [hx, hy, z0, z1] = c.arr("technical.box") as Four, [ex, ey, from, deck] = c.arr("technical.flare") as Four;
  const t = c.p("saloon.wall"), r = c.p("technical.round"), n = c.p("technical.corners"), e = c.p("rail.in"), gap = (c.arr("rail.gaps") as Vec2)[1];
  const plan = (x: number, y: number, d: number) => k.roundedRectOutline(2 * (x - d), 2 * (y - d), r - d, n), rows: Vec3[] = [[hx, hy, z0], [hx, hy, from], [ex, ey, z1 - deck]];
  const out = rows.map(([x, y]) => plan(x, y, 0)), inn = rows.map(([x, y]) => plan(x, y, t)), o = plan(ex, ey, e);
  return { wall: lattice(o.length, rows.length - 1, (i, j, s): Vec3 => [...(s ? out : inn)[j]![i]!, rows[j]![2]], { wrap: true }), top: k.translate(k.extrude(out[2]!, deck), [0, 0, z1 - deck]),
    line: lift([[ex - e, gap], ...o.slice(n + 1), ...o.slice(0, n + 1), [ex - e, -gap]], z1) };
}

/** The dark screens of lamp set 1: behind a lamp an upright wall round the part of the horizon it must not shine to; a side lamp's wall runs on ahead on its
 *  inboard side and a little way across the lamp. Those on a mast stand on a plate. */
function screens(c: Ctx): Mesh[] {
  const k = c.kit, [r, t, ahead, across, over] = c.arr("lamps.screen") as number[], cut = c.p("lamps.cut"), size = c.p("lamps.size"), n = c.p("lamps.sides"), whole = 2 * Math.PI;
  const arc = (from: number, to: number, r: number) => Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = from + (to - from) * i / n; return [r * Math.cos(a), r * Math.sin(a)]; });
  const put = (outline: Vec2[], at: Vec3, z: number, high: number) => k.translate(k.extrude(outline, high), [at[0], at[1], z]);
  const onMast = (at: Vec3, from: number, to: number) => { const low = at[2] - size - over!; return [put([...arc(from, to, r!), ...arc(from, to, r! - t!).reverse()], at, low, size + 2 * over!), put([[0, 0], ...arc(from, to, r! - t!)], at, low, over!)]; };
  const side = c.arr("lamps.side") as Vec3, turn = whole * 3 / 4, s = r! - t!;
  const red = put([...arc(cut, turn, r!), [ahead!, -r!], [ahead!, across!], [ahead! - t!, across!], [ahead! - t!, -s], ...arc(cut, turn, s).reverse()], side, side[2] - size, size + over!);
  return [...(c.arr("lamps.mast") as unknown as Vec3[]).flatMap((at) => onMast(at, cut, whole - cut)), ...onMast(c.arr("lamps.stern") as Vec3, -cut, cut), ...sides(k, red)];
}

/** The funnel at end 1: it leans towards amidships and narrows upward; blue, with a dark top and two pipes. */
function funnel(c: Ctx) {
  const k = c.kit, [x0, x1, y0, y1, z0, z1] = c.arr("funnel.box") as unknown as Six, [lean, band, r, pipe, apart, stub] = c.arr("funnel.shape") as unknown as Six;
  const taper = c.p("funnel.taper"), n = c.p("funnel.corners"), long = x1 - x0 - lean, top = z1 - stub - band, xt = x0 + long * taper / 2, my = (y0 + y1) / 2;
  const ring = (z: number, s: number, x: number) => k.ring(k.roundedRectOutline(long * s, (y1 - y0) * s, r * s, n), [x, my, z]);
  return { blue: k.loft([ring(z0, 1, x1 - long / 2), ring(top, taper, xt)]),
    dark: [k.loft([ring(top, taper, xt), ring(top + band, taper, xt)]), ...[-1, 1].map((s) => post(k, pipe, top + band, z1, 2 * n, [xt + s * apart, my]))] };
}

/** A flight of steps as one solid, from a deck up to the edge of the next, where its head is; it comes down towards end 1. And the lines of its two rails. */
function stair(c: Ctx, [x, y, z0, z1]: number[]) {
  const k = c.kit, [rise, going, deep, wide] = c.arr("stair.step") as Four, n = Math.round((z1! - z0!) / rise), r = (z1! - z0!) / n;
  const foot = (n - 1) * going, aside = wide / 2 - (c.arr("rail.size") as Vec3)[1];
  const outline: Vec2[] = [[0, z1! - r], ...Array.from({ length: n - 1 }, (_, i): Vec2[] => [[(i + 1) * going, z1! - (i + 1) * r], [(i + 1) * going, z1! - (i + 2) * r]]).flat(),
    [foot - deep * going / r, z0!], [0, z1! - r - deep]];
  return { steps: k.translate(web(outline, wide), [x!, y!, 0]),
    lines: [1, -1].map((s): Vec3[] => [[x! + going / 2, y! + s * aside, z1! - 3 * r / 2], [x! + foot - going / 2, y! + s * aside, z0! + r / 2]]) };
}

export const components: GroupModule["components"] = {
  C_superstructure: (c) => {
    const k = c.kit, w = innerOf(c)(0), [low, high] = c.arr("roof.high") as Vec2, tip = (c.arr("roof.arm") as Vec2)[0], e = c.p("rail.in");
    const [clear, head] = c.arr("rail.gaps") as Vec2, mirror = (m: Mesh) => k.mirrorY(turned(k, m));
    const over = roof(c), saloon = house(c, "saloon"), crew = house(c, "crew"), ped = pedestal(c), fun = funnel(c);
    const white: Mesh[] = [...over.white, saloon.wall, ...saloon.white, crew.wall, ...crew.white, ped.wall];
    const dark: Mesh[] = [...fun.dark, ...fun.dark.map(mirror), ...ends(k, ...screens(c))], light: Mesh[] = [], lines: Vec3[][] = [...over.lines, ped.line];

    // under the roof: deep beams across, a girder along on each side of the middle line, and the trunk that carries the stair casing up to the roof
    const [bt, bz] = c.arr("beam.size") as Vec2, [gy, gx, gt, gz] = c.arr("beam.along") as Four, [cx0, cx1, cy0, cy1, , cz1] = c.arr("casing.box") as unknown as Six;
    white.push(...(c.arr("beam.across") as number[]).flatMap((x) => ends(k, block(k, [x - bt / 2, x + bt / 2, -w, w, bz, low]))), ...sides(k, block(k, [-gx, gx, gy - gt / 2, gy + gt / 2, gz, low])));
    white.push(k.translate(k.extrude(k.roundedRectOutline(cx1 - cx0, cy1 - cy0, c.p("casing.round"), c.p("casing.corners")), low - cz1), [(cx0 + cx1) / 2, (cy0 + cy1) / 2, cz1]));

    // rails: along the sun deck's sides from the saloon to the arms' tips, but not where the rescue boat swings out; across the tips; round the roofs of
    // the saloon and the crew house
    const [sx0, sy0] = c.arr("saloon.box") as Four, from = sx0 - c.p("saloon.sag") * ((w - e) / sy0) ** 2, boat = -(c.arr("rail.boat") as Vec2)[0];
    for (const sx of [1, -1]) for (const sy of [1, -1])
      lines.push([[sx * (sx < 0 && sy > 0 ? boat : from), sy * (w - e), high], [sx * (tip - e), sy * (w - e), high]], [[sx * (tip - e), sy * (w - e), high], [sx * (tip - e), sy * over.beside, high]]);
    lines.push(...around(c, "saloon", [head, head], (c.arr("lamps.side") as Vec3)[0] - clear), ...around(c, "crew", [head, 0]));

    // stairs between the decks, on the middle line
    for (const s of c.arr("stair.at") as unknown as number[][]) {
      const flight = stair(c, s), both = s[4]! > 0;
      white.push(flight.steps, ...(both ? [turned(k, flight.steps)] : [])); lines.push(...flight.lines, ...(both ? back(flight.lines) : []));
    }

    // the end masts: a slim pole that ends flat, a small platform with a scanner on it, a yard
    const [m0, m1] = c.arr("mast.high") as Vec2, mx = c.p("mast.at"), mr = c.p("mast.round"), ms = c.p("mast.sides");
    const [pz, pt, reach, pw] = c.arr("mast.platform") as Four, [yz, yl, yr] = c.arr("mast.yard") as Vec3, [sh, sr, sl, sw] = c.arr("mast.scanner") as Four;
    const px = mx + reach / 2, top = pz + pt, bx = mx + reach - e, by = pw - e;
    const basket: Vec3[][] = [[[mx - by, by, top], [bx, by, top]], [[bx, by, top], [bx, -by, top]], [[bx, -by, top], [mx - by, -by, top]]];
    white.push(...ends(k, post(k, mr, m0, m1, ms, [mx, 0]), block(k, [mx - pw, mx + reach, -pw, pw, pz, top]), block(k, [mx - yr, mx + yr, -yl, yl, yz, yz + 2 * yr])));
    dark.push(...ends(k, post(k, sr, top, top + sh, ms, [px, 0]), block(k, [px - sw / 2, px + sw / 2, -sl / 2, sl / 2, top + sh, top + sh + sw])));
    lines.push(...basket, ...back(basket));

    // a few things of a ferry: raft drums on cradles, benches, ventilators, a winch at each end, and two chocks under the rescue boat
    const [dr, dl, du] = c.arr("raft.drum") as Vec3, round = c.p("raft.sides"), [vr, vh, cr, ch] = c.arr("vent.size") as Four, [bl, bw, bh, bs] = c.arr("bench.size") as Four;
    for (const [x, y, z] of c.arr("raft.at") as unknown as Vec3[]) {
      white.push(...ends(k, k.translate(k.rotate(k.cylinder(dr, dl, { segments: round }), [0, 1, 0], Math.PI / 2), [x - dl / 2, y, z + du + dr])));
      light.push(...ends(k, block(k, [x - dl / 4, x + dl / 4, y - dr / 2, y + dr / 2, z, z + du + dr / 2])));
    }
    for (const [x, y, z] of c.arr("vent.at") as unknown as Vec3[]) white.push(post(k, vr, z, z + vh, round, [x, y]), post(k, cr, z + vh, z + vh + ch, round, [x, y]));
    const seat = k.rotate(web([[-bl / 2, 0], [bs - bl / 2, 0], [bs - bl / 2, bh - bs], [bl / 2 - bs, bh - bs], [bl / 2 - bs, 0], [bl / 2, 0], [bl / 2, bh], [-bl / 2, bh]], bw), [0, 0, 1], Math.PI / 2);
    for (const [x, y] of c.arr("bench.at") as unknown as Vec2[]) light.push(...ends(k, k.translate(seat, [x, y, high])));
    dark.push(...ends(k, block(k, c.arr("winch.box") as unknown as Six)), ...(c.arr("chock.box") as unknown as Six[]).map((b) => block(k, b)));

    return [k.part("hull_white", ...white), k.part("deck_grey", over.grey, saloon.top, crew.top, ped.top), k.part("glass_dark", ...saloon.glass, ...crew.glass),
      k.part("rail_grey", ...rails(c, lines), ...light), k.part("hull_blue", fun.blue, mirror(fun.blue), ...saloon.blue, ...crew.blue), k.part("steel_dark", ...dark)];
  },
};
