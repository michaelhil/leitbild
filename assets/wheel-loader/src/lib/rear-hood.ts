// The hood of the wheel loader: yellow flanks with a waist and one crease, a dark lid, the tail in its layers, the exhaust stack, the rear half of the mudguards.
// Everything in the drawing's measures (see rear-form.ts).
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { pierced } from "../../../../generator/skin.ts";
import { add, cross, mul, norm, type Vec2, type Vec3 } from "../../../../generator/math.ts";
import { badge, faced } from "./badge.ts";
import { at, box, field as fan, flat, hollowRib, pair, rect, rib, round, sheet, side, table, tube, type Station } from "./rear-form.ts";

const BODY = "body_yellow", GREY = "panel_grey", MESH = "tyre_black", RED = "signal_red", METAL = "edge_steel";
const mix = (a: number, b: number, f: number) => a + (b - a) * f;

/** How far aside the flank lies at a place along it and a height: over the crease it leans in to the seam, under it out to its widest. */
export function flankAt(c: Ctx): (x: number, z: number) => number {
  const t = table(c, "hood.section"), low = c.p("hood.flank_level");
  return (x, z) => { const [ys, zs, yc, zc, yf] = at(t, x) as [number, number, number, number, number]; return z > zc ? mix(yc, ys, (z - zc) / (zs - zc)) : mix(yf, yc, Math.max(0, (z - low) / (zc - low))); };
}
/** A flat plate seen from the side, laid on a surface: `depth` behind it. */
const laidOn = (c: Ctx, o: Vec2[], holes: Vec2[][], t: number, y: (x: number, z: number) => number, depth: number): Mesh => {
  const m = holes.length ? pierced(c.kit, o, holes, t) : c.kit.extrude(o, t), P: Vec3[] = []; for (let i = 0; i < m.positions.length; i += 3) { const [x, z, w] = [m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!]; P.push([x, y(x, z) - depth - w, z]); }
  return c.kit.shade(P, m.indices, { orient: true });
};
/** From where to where a polygon reaches at one height. */
const span = (o: Vec2[], z: number): Vec2 | undefined => { const x = o.flatMap((a, i) => { const b = o[(i + 1) % o.length]!; return (a[1] > z) === (b[1] > z) ? [] : [mix(a[0], b[0], (z - a[1]) / (b[1] - a[1]))]; }); return x.length > 1 ? [Math.min(...x), Math.max(...x)] : undefined; };
/** A flat bar of a mesh through points, `up` high and `proud` of them along `out`. */
const slat = (c: Ctx, line: Vec3[], up: Vec3, out: Vec3): Mesh => c.kit.loft(line.map((p) => [p, add(p, up), add(add(p, up), out), add(p, out)]));

function flank(c: Ctx): Part[] {
  const k = c.kit, y = flankAt(c), sec = table(c, "hood.section"), t = c.p("hood.sheet"), half = c.p("hood.crease"), rear = table(c, "hood.flank_rear") as unknown as Vec2[][], dish = table(c, "hood.door_dish") as unknown as Vec2[][], door = table(c, "hood.door") as unknown as Vec2[][], foot = c.arr("hood.door_foot") as Vec2[], ahead = c.arr("hood.forward") as Vec2[];
  const top = (x: number): Vec2[] => { const s = at(sec, x); return [[x, s[3]! - half], [x, s[3]! + half], [x, s[1]!]]; }, columns: Vec2[][] = [...rear.map((r) => [...r, ...top(r[0]![0])]), ...foot.map((f, i) => [f, dish[0]![i]!, dish[1]![i]!, ...top(dish[1]![i]![0])]), ...ahead.map(([x, z]) => { const u = top(x), d = (u[0]![1] - z) / 3; return [[x, z], [x, z + d], [x, z + 2 * d], ...u] as Vec2[]; })].reverse();
  const n = columns.length, first = n - rear.length - foot.length, lines = columns[0]!.map((_, j) => columns.map((q): Vec3 => [q[j]![0], y(...q[j]!), q[j]![1]]));
  const [sink, frame, net] = c.arr("hood.door_in") as Vec3, loop = (o: Vec2[][]) => [...o[0]!, ...o[1]!.slice().reverse()].reverse(), ring = (o: Vec2[][], d: number) => loop(o).map(([x, z]): Vec3 => [x, y(x, z) - d, z]), panes = [c.arr("hood.pane_low") as Vec2[], c.arr("hood.pane_high") as Vec2[]], [pitch, high, proud] = c.arr("hood.bars") as Vec3;
  const bars = panes.flatMap((o) => { const z = o.map((p) => p[1]), out: Mesh[] = []; for (let h = Math.min(...z) + pitch / 2; h < Math.max(...z) - high; h += pitch) { const s = span(o, h); if (s) out.push(slat(c, s.map((x): Vec3 => [x, y(x, h) - net, h]), [0, 0, high], [0, proud, 0])); } return out; });
  const [lx, lz, lr, lh, sides] = c.arr("hood.latch") as number[], [hx, hz, hp, sr, sd, ss] = c.arr("hood.hinge_size") as number[], on = (x: number, z: number) => y(x, z) - frame;
  const small = [round(c, [lx!, on(lx!, lz!), lz!], [lx!, on(lx!, lz!) + lh!, lz!], lr!, sides!), ...(c.arr("hood.hinges") as Vec2[]).flatMap(([x, z]) => [box(c, [x - hx! / 2, x + hx! / 2, on(x, z), on(x, z) + hp!, z - hz! / 2, z + hz! / 2], sr! / 2), ...[-sd!, sd!].map((d) => round(c, [x, on(x, z) + hp!, z + d], [x, on(x, z) + hp! + sr! / 2, z + d], sr!, ss!))])];
  return [k.part(BODY, ...pair(c, sheet(lines, t, { open: (i, j) => j === 1 && i >= first && i < first + foot.length - 1, crease: 30 }), sheet([ring(dish, 0), ring(door, sink)], t, { wrap: true }))),
    k.part(GREY, ...pair(c, laidOn(c, loop(door), panes, c.p("hood.door_frame"), y, frame), ...small)), k.part(MESH, ...pair(c, laidOn(c, loop(door), [], t, y, net), ...bars))];
}

function lid(c: Ctx): Part[] {
  const k = c.kit, sec = table(c, "hood.section"), t = table(c, "hood.lid"), beside = c.p("hood.lid_band"), [a, b, d, e, ha, hb] = c.arr("hood.lid_mesh") as number[], xs = [...t.map((r) => r[0]!), a!, b!, d!, e!].sort((p, q) => p - q), [deep, thick, pitch, under] = c.arr("hood.lid_mesh_in") as number[], [step, high, proud] = c.arr("hood.bars") as Vec3;
  const half = xs.map((x): Vec2[] => { const [crest, foot, z, band] = at(t, x) as [number, number, number, number], s = at(sec, x), m = x === a || x === e ? ha! : x >= b! && x <= d! ? hb! : crest * beside; return [[s[0]!, s[1]!], [foot, s[1]! + band], [crest, z], [m, z]]; });
  const lines = [...[0, 1, 2, 3].map((j) => half.map((h, i): Vec3 => [xs[i]!, -h[j]![0], h[j]![1]])), ...[3, 2, 1, 0].map((j) => half.map((h, i): Vec3 => [xs[i]!, h[j]![0], h[j]![1]]))], i0 = xs.indexOf(a!), i1 = xs.indexOf(e!), z = (x: number) => at(t, x)[2]! - deep!;
  const rim: Vec2[] = [[a!, ha!], [b!, hb!], [d!, hb!], [e!, ha!], [e!, -ha!], [d!, -hb!], [b!, -hb!], [a!, -ha!]], wall = sheet([0, deep!].map((s) => rim.map(([x, y]): Vec3 => [x, y, at(t, x)[2]! - s])), thick!, { wrap: true });
  const net = [a! - under!, ...xs.slice(i0, i1 + 1), e! + under!], bars: Mesh[] = []; for (let x = a! + step; x < e! - high; x += step) { const h = hb! - Math.max(0, b! - x, x - d!); bars.push(slat(c, [[x, -h, z(x)], [x, h, z(x)]], [high, 0, z(x + high) - z(x)], [0, 0, proud])); }
  const long: Mesh[] = []; for (let y = -pitch! * 2; y < hb!; y += pitch!) long.push(slat(c, [a!, ...t.map((r) => r[0]!).filter((x) => x > a! && x < e!), e!].map((x): Vec3 => [x, y, z(x)]), [0, high, 0], [0, 0, proud]));
  return [k.part(GREY, sheet(lines, c.p("hood.sheet"), { open: (i, j) => j === 3 && i >= i0 && i < i1, crease: 28 }), wall), k.part(MESH, sheet([-hb! - under!, hb! + under!].map((y) => net.map((x): Vec3 => [x, y, z(x)])), thick!), ...bars, ...long)];
}

function tail(c: Ctx): Part[] {
  const k = c.kit, half = table(c, "hood.face") as Vec3[], [x0, z0, lean] = c.arr("hood.face_at") as Vec3, levels = c.arr("hood.face_levels") as Vec2[], t = c.p("hood.face_sheet"), [under, turn] = c.arr("hood.face_top") as Vec2, plan: Vec3[] = [...half.slice().reverse(), ...half.slice(1).map(([x, y, z]): Vec3 => [x, -y, z])], m = plan.length;
  const out = plan.map((_, i): Vec2 => { const a = plan[Math.max(0, i - 1)]!, b = plan[Math.min(m - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), on = (i: number, z: number, back: number): Vec3 => [x0 + plan[i]![0] + (z - z0) * lean - out[i]![0] * back, plan[i]![1] - out[i]![1] * back, z];
  const last = levels.length - 1, lines = levels.map(([z, back], j) => plan.map((p, i) => on(i, j === last ? p[2] : Math.min(z, p[2] - under), back))), [deep, hw, low, high, thin] = c.arr("hood.grille_mesh") as number[], wide = levels.length - 3;
  lines.push(plan.map((p, i) => on(i, p[2], turn)));
  const open = (i: number, j: number) => j === wide && Math.abs(plan[i]![1]) < hw! && Math.abs(plan[i + 1]![1]) < hw!, mid = [hw!, hw! / 2, 0, -hw! / 2, -hw!], face = (y: number) => at(half.filter((p) => p[0] < deep! * 2).map((p) => [p[1], p[0]]), Math.abs(y))[0]!, P = (y: number, z: number, back: number): Vec3 => [x0 + face(y) + (z - z0) * lean + back, y, z];
  const [pitch, bh, proud] = c.arr("hood.bars") as Vec3, bars: Mesh[] = []; for (let z = levels[wide]![0] + pitch / 2; z < levels[wide + 1]![0] - bh; z += pitch) bars.push(slat(c, [hw!, 0, -hw!].map((y) => P(y, z, deep!)), [bh * lean, 0, bh], [-proud, 0, 0]));
  // the badge stands on the bars of the mesh
  const [tall, thick, middle] = c.arr("hood.badge") as Vec3, onto = faced(c, P(0, middle, deep! - proud), [-1, 0, lean]), mark = badge(c, tall, thick);
  const edge = plan.map((_, i) => on(i, levels[last]![0], t)).filter((_, i) => plan[i]![0] <= c.arr("hood.strip_end")[0]!), ledge = flat(c, edge.map((p): Vec2 => [p[0], p[1]]), levels[last]![0] - t, levels[last]![0]);
  const [fore, rim, up] = c.arr("hood.corner_panel") as Vec3, cp = half.slice(-4).map((p, i, l) => [...p, i === 0 ? fore : i === l.length - 1 ? -fore : 0]), field = [levels[0]![0] + rim, 0].map((z, j) => cp.map(([dx, y, zt, d]): Vec3 => { const h = j ? zt! - rim : z; return [x0 + dx! + d! + (h - z0) * lean, y! + up, h]; }).reverse());
  const strip = c.arr("hood.strip") as number[], se = c.arr("hood.strip_end") as Vec2, sp = [...half.filter((p) => p[1] < se[1] * beside(half, se)).map((p): Vec2 => [p[0], p[1]]), se], cols = [...sp.slice().reverse(), ...sp.slice(1).map(([x, y]): Vec2 => [x, -y])], band = (zs: number[], back: number, t: number) => sheet(zs.map((z) => cols.map(([x, y]): Vec3 => [x0 + x + (z - z0) * lean + strip[2]! + back, y, z])), t), red = band([strip[0]!, strip[1]!], 0, strip[3]!), [sb, sl, sh] = c.arr("hood.strip_back") as Vec3, behind = band([sl, sh], sb, t);
  const [ly, lz, lr, lp, ls] = c.arr("hood.sill_lamp") as number[], lamps = pair(c, round(c, P(ly!, lz!, t), add(P(ly!, lz!, 0), [-lp!, 0, 0]), lr!, ls!));
  // the visor over it, and the yellow corners beside it
  const v = c.arr("hood.visor") as Vec3[], vh = c.arr("hood.visor_half") as number[], bow = c.p("hood.visor_bow"), vy = [...vh.slice().reverse(), ...vh.slice(1).map((y) => -y)], V = (p: Vec3, y: number, d = 0): Vec3 => [p[0] + bow * (y / vh.at(-1)!) ** 2 + d, y, p[2] || p[1]], [sd, post] = c.arr("hood.slot_in") as Vec2, slot = vh.at(-2)!;
  const vl = v.map((p) => vy.map((y) => V(p, y))), hood = sheet(vl, c.p("hood.sheet"), { open: (i, j) => j === 1 && Math.abs(vy[i]!) <= slot && Math.abs(vy[i + 1]!) <= slot, crease: 35 }), inside = vy, dark = sheet([v[0]!, v[3]!].map((p) => inside.map((y) => V(p, y, sd))), thin!), net: Mesh[] = [];
  for (let z = v[1]![1] + pitch / 2; z < v[2]![1]; z += pitch) { const x = mix(v[1]![0], v[2]![0], (z - v[1]![1]) / (v[2]![1] - v[1]![1])); net.push(slat(c, [vh[2]!, 0, -vh[2]!].map((y) => V([x, z, 0], y, sd)), [0, 0, bh], [-proud, 0, 0])); }
  const [tip, beyond] = c.arr("hood.cheek_top") as [Vec3, Vec3], posts = pair(c, slat(c, [v[1]!, v[2]!].map((p) => V(p, vh[2]!)), [0, post, 0], [sd, 0, 0])), end = (c.arr("hood.flank_rear") as unknown as Vec2[][])[0]![0]![0], y = flankAt(c), ends = c.arr("hood.cheek_end") as number[], cheek = (table(c, "hood.cheek") as unknown as Vec3[][]).map((l, i): Vec3[] => [...l, [end, y(end, ends[i]!), ends[i]!]]);
  return [k.part(GREY, sheet(lines, t, { open, crease: 30 }), ledge, behind, hood, ...posts, ...pair(c, sheet(field, 2 * up))), k.part(MESH, sheet([low!, high!].map((z) => mid.map((y) => P(y, z, deep!))), thin!), dark, ...bars, ...net, ...lamps, ...mark.enamel.map(onto)), k.part(METAL, ...[...mark.rim, ...mark.stones].map(onto)), k.part(RED, red), k.part(BODY, ...mark.eyes.map(onto), ...pair(c, sheet(cheek.map((l) => l.slice().reverse()), c.p("hood.sheet"), { crease: 50 }), fan(c, tip, [beyond, ...cheek.at(-1)!], [t, -t, -t], 50)))];
}
/** The part of the strip's width up to which it runs along the frame's face, before it turns into the corner. */
const beside = (half: Vec3[], end: Vec2) => half.filter((p) => p[0] < end[0] / 5).at(-1)![1] / end[1];

function stack(c: Ctx): Part[] {
  const k = c.kit, st = table(c, "hood.stack") as [number, number, number, number][], y0 = c.p("hood.stack_middle"), [r, seg] = c.arr("hood.stack_round") as Vec2, [tr, tf] = c.arr("hood.stack_lid") as [Vec2, Vec2], w = c.p("hood.stack_wall"), topZ = (x: number) => mix(tr[1], tf[1], (x - tr[0]) / (tf[0] - tr[0]));
  const ring = (a: number, b: number, h: number, z: (x: number) => number) => k.roundedRectOutline(b - a, 2 * h, r, seg).map(([x, y]): Vec3 => { const X = x + (a + b) / 2; return [X, y + y0, z(X)]; }), end = st.at(-1)!, crown = ring(tr[0], tf[0], end[2], topZ), lines = [...st.map(([a, b, h, z]) => ring(a, b, h, () => z)), crown], n = crown.length;
  const back = (i: number) => lines.every((l) => Math.abs(l[i]![0] - Math.min(...l.map((p) => p[0]))) < w / 10), open = (i: number, j: number) => j >= st.length - 3 && back(i) && back((i + 1) % n), [slats, high, inset] = c.arr("hood.stack_slats") as Vec3, m0 = st.at(-3)!, m1: Vec2 = [tr[0], tr[1] - 2 * w], half = end[2] - 2 * w;
  const line = (f: number, d: number): Vec2 => [mix(m0[0], m1[0], f) + d, mix(m0[3] + w, m1[1] - w, f)], mouth = side(c, [line(0, 2 * inset), line(1, 2 * inset), line(1, 2 * inset + w), line(0, 2 * inset + w)], y0 - half, y0 + half), bars = Array.from({ length: slats }, (_, i) => { const p = line((i + 0.5) / slats, inset); return box(c, [p[0], p[0] + inset, y0 - half, y0 + half, p[1] - high / 2, p[1] + high / 2]); });
  const f = c.arr("hood.stack_foot") as number[], foot = k.translate(flat(c, k.roundedRectOutline(f[1]! - f[0]!, 2 * f[2]!, f[5]!, 3), f[3]!, f[4]!, w / 2), [(f[0]! + f[1]!) / 2, y0, 0]);
  return [k.part(GREY, sheet(lines, w, { wrap: true, open, crease: 40 }), k.loft([crown.map((p): Vec3 => [p[0], p[1], p[2]]), crown.map((p): Vec3 => [p[0], p[1], p[2] + w])]), foot), k.part(MESH, mouth, ...bars)];
}

export const stations = (c: Ctx, key: string): Station[] => { const low = c.arr(`${key}_low`) as number[]; return table(c, key).map(([x, z, lz, from, to], i) => ({ up: [x!, z!], low: [low[i]!, lz!], from: from!, to: to! })); };
export const lip = (c: Ctx, key: string): Mesh[] => hollowRib(c, stations(c, key), c.arr("mudguard_rear.lip_outline") as Vec2[], c.arr("mudguard_rear.lip_inside") as Vec2[], c.arr("mudguard_rear.lip_ends") as Vec2);

function mudguard(c: Ctx): Part[] {
  const k = c.kit, y = flankAt(c), t = c.p("hood.sheet"), inner = (c.arr("hood.shoulder_inner") as Vec2[]).slice().reverse(), outer = (c.arr("hood.shoulder_outer") as Vec3[]).slice().reverse(), shape = c.arr("hood.shoulder_across") as Vec2[];
  const [ax, az, down] = c.arr("hood.shoulder_skirt") as Vec3, lines = shape.map(([a, d]) => inner.map(([x, z], i): Vec3 => { const o = outer[i]!, yi = y(x, z) - t; return [mix(x, o[0], d), mix(yi, o[2], a), mix(z, o[1], d)]; }));
  lines.push(outer.map(([x, z, o], i): Vec3 => { const l = Math.hypot(ax - x, az - z); return i === outer.length - 1 ? [x, o, z - t] : [x + (ax - x) / l * down, o, z + (az - z) / l * down]; }));
  const back = rib(c, stations(c, "hood.lip_back"), rect(0, 1, 0, 1));
  return [k.part(BODY, ...pair(c, sheet(lines, t, { crease: 22 }))), k.part(GREY, ...pair(c, ...lip(c, "hood.lip_rear"), back)), k.part(MESH, ...pair(c, box(c, c.arr("hood.flap") as number[])))];
}

export function hood(c: Ctx): Part[] {
  const [a, b] = c.arr("hood.inner_lane") as Vec2; return c.kit.mergeParts([...flank(c), ...lid(c), ...tail(c), ...stack(c), ...mudguard(c), c.kit.part(BODY, ...pair(c, side(c, c.arr("hood.inner") as Vec2[], a, b)))]);
}
