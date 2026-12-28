// The body: its skins, what guards and marks them, and the windows.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { lattice } from "../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { dense, panel, ribbon, softBox, softRect, type Surface } from "../../../generator/panels.ts";
import { mirror } from "../../../generator/road-fittings.ts";
import { TAU, bends } from "../../../generator/skin.ts";
import { on as lampsOn } from "./lamps.ts";
import { letters } from "./lib/letters.ts";
import { shape, type Shape } from "./lib/shape.ts";

const face = (c: Ctx) => (c.p("fine.hidden") ? {} : { face: 1 as const }), axles = (c: Ctx) => [c.p("wheels.wheelbase"), 0];

/** The wall round the car, cut out over the wheels. */
function wall(c: Ctx, k: Shape): Mesh {
  const [R, zc] = c.arr("arch.round") as Vec2, n = c.p("fine.arch"), arch = (x: number): [number, number][] => [[k.ahead(x + R * 1.04), k.foot(x + R)], ...Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = (i / n) * TAU / 2; return [k.ahead(x + R * Math.cos(a)), zc + R * Math.sin(a)]; }), [k.ahead(x - R * 1.04), k.foot(x - R)]];
  const plain = (s: number): [number, number] => [s, k.foot(k.X(s))], [front, rear] = axles(c), begin = k.ahead(front! + R * 1.06), end = k.ahead(rear! - R * 1.06);
  const line = [plain(0), ...(c.arr("fine.nose") as number[]).map((y) => plain(k.across(y))).filter(([s]) => s < begin), ...arch(front!), ...(c.arr("fine.side") as number[]).map((x) => plain(k.ahead(x))), ...arch(rear!), ...(c.arr("fine.tail") as number[]).map((y) => plain(k.whole - k.across(y, true))).filter(([s]) => s > end).reverse(), plain(k.whole)];
  const half = line.length - 1, rows = [0, ...(c.arr("fine.rows") as number[]), 1], [deep, falls] = c.arr("section.ledge") as Vec2, t = c.p("section.sheet");
  return lattice(2 * half, rows.length, (i, j, side) => {
    const [s, z0] = line[i <= half ? i : 2 * half - i]!, at = i <= half ? s : -s, z1 = k.high(k.X(s)), ledge = j === rows.length;
    return k.wall(at, ledge ? z1 - falls - (side ? 0 : t) : z0 + (z1 - (side ? 0 : t) - z0) * rows[j]!, ledge ? -deep : side ? 0 : -t);
  }, { wrap: true, crease: c.p("fine.crease"), ...face(c) });
}
/** The house: what `is` says of a column is drawn, with an opening for the glass where it is not. */
function house(c: Ctx, k: Shape, d0: number, d1: number, rows: number[], open: (kind: number, row: number) => boolean, one = face(c)): Mesh {
  return lattice(2 * k.half, rows.length - 1, (i, j, s) => k.house(i, rows[j]!, s ? d1 : d0), { wrap: true, open: (i, j) => open(k.kindOf(i), j), crease: c.p("fine.crease"), ...one });
}
const levels = (c: Ctx) => { const [a, b] = c.arr("house.glass") as Vec2; return { a, b, inside: [a, ...(c.arr("fine.house_rows") as number[]).map((q) => a + (b - a) * q), b] }; };
const lid = (c: Ctx, at: (w: number, t: number, out: number) => Vec3, size: string, t: number, over: number, inner = 0) => { const [n, m] = c.arr(size) as Vec2; return lattice(n, m, (i, j, s) => at((2 * i) / n - 1, j / m, s ? over - inner : over - t), { crease: c.p("fine.crease"), ...face(c) }); };

/** A band along a skin, bent with it across too: from a to b, between two heights. */
const band = (c: Ctx, at: Surface, a: number, b: number, z: number, wide: number, d0: number, d1: number) => { const n = Math.ceil(Math.abs(b - a) / c.p("fine.line")), m = c.p("fine.across"); return lattice(n, m, (i, j, s) => at(a + ((b - a) * i) / n, z + wide * (j / m - 0.5), s ? d1 : d0), { crease: c.p("fine.crease") }); };
/** Guards, grille, plates and seams, laid on the wall. Left and right alike are drawn on the left. */
function fitted(c: Ctx, k: Shape, guards: string): Part[] {
  const { kit } = c, [d0, d1, d2] = c.arr("fit.lift") as Vec3, step = c.p("fine.line"), turn = c.p("fine.turn"), small = c.p("fine.small"), dark: Mesh[] = [], bright: Mesh[] = [], twice = (...m: Mesh[]) => m.flatMap((q) => [q, kit.mirrorY(q)]);
  const side: Surface = (x, z, d) => k.wall(k.ahead(x), z, d), nose: Surface = (s, z, d) => k.wall(s, z, d), back: Surface = (s, z, d) => k.wall(s < 0 ? -(k.whole + s) : k.whole - s, z, d);
  const [R, zc] = c.arr("arch.round") as Vec2, [beyond, wide, out] = c.arr("fit.arch_guard") as Vec3, n = c.p("fine.arch"), [sz, sw, so] = c.arr("fit.sill") as Vec3, [fz, fw, bz, bw] = c.arr("fit.skirt") as [number, number, number, number], begins = Math.asin((k.foot(1) + wide / 2 - zc) / (R + beyond));
  const guard = (x: number) => ribbon(Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = begins + ((TAU / 2 - 2 * begins) * i) / n; return [x + (R + beyond) * Math.cos(a), zc + (R + beyond) * Math.sin(a)]; }), wide, side, d0 - c.p("section.sheet"), out), [front, rear] = axles(c), gap = R + beyond;
  const guarded = twice(guard(front!), guard(rear!), band(c, side, rear! + gap, front! - gap, sz, sw, d0, so));
  const round = (z: number, w: number, at: Surface, far: number) => band(c, at, -far, far, z, w, d0, so), sNose = k.ahead(front! + gap), sTail = k.whole - k.ahead(rear! - gap); dark.push(round(fz, fw, nose, sNose), round(bz, bw, back, sTail));
  const [gh, g0, g1, gr] = c.arr("fit.grille") as [number, number, number, number], [ih, i0, i1, ir] = c.arr("fit.intake") as [number, number, number, number], field = (h: number, a: number, b: number, r: number, d: number) => panel(dense(softRect(-h, a, h, b, r, turn), step), nose, d0, d, { rings: 3 });
  dark.push(field(gh, g0, g1, gr, d1), field(ih, i0, i1, ir, d1));
  const [bars, bw2, rim, stands] = c.arr("fit.grille_bars") as [number, number, number, number]; bright.push(ribbon(dense(softRect(-gh, g0, gh, g1, gr, turn), step), rim, nose, d0, stands, { closed: true }));
  if (small) for (let i = 0; i < bars; i++) { const s = gh * (((2 * i + 1) / bars) - 1) * 0.97; bright.push(ribbon([[s, g0 + rim], [s, (g0 + g1) / 2], [s, g1 - rim]], bw2, nose, d0, d2)); }
  const [pw, ph, pf, pb] = c.arr("fit.plate") as [number, number, number, number], plate = (z: number, at: Surface, more: number, out: number) => panel(dense(softRect(-pw - more, z - ph - more, pw + more, z + ph + more, ph / 5, 2), step), at, d0, out, { rings: 2 }), holder = c.p("fit.plate_holder"); if (small) dark.push(plate(pf, nose, holder, d1), plate(pb, back, holder, d1));
  if (small) {
    // a joint goes up the wall and on over its upper edge to the windows: heights beyond the edge are told along the shelf there
    const [seam, stands, pieces, over] = c.arr("fit.seam") as [number, number, number, number], [half, z0] = c.arr("fit.gate") as Vec2, lip = (s: number, z: number, d: number): Vec3 => { const top = k.high(k.X(Math.abs(s))); if (z <= top) return k.wall(s, z, d); const [x, y] = k.wall(s, top, top - z); return [x, y, top + d]; };
    const joint = (line: Vec2[], at: Surface) => ribbon(dense(line, pieces, true), seam, at, d0, stands), edge = (s: number) => k.high(k.X(s)), sGate = k.whole - half;
    dark.push(...twice(...(c.arr("fit.seams") as Vec2[]).map(([x, a]) => { const s = k.ahead(x), top = edge(s); return joint([[s, a], [s, top], [s, top + over]], lip); })), joint([[-half, edge(sGate)], [-half, z0], [half, z0], [half, edge(sGate)]], back));
    const [long, high, far] = c.arr("fit.handle") as Vec3; bright.push(...twice(...(c.arr("fit.handles") as Vec2[]).map(([x, z]) => panel(softRect(x - long / 2, z - high / 2, x + long / 2, z + high / 2, high / 2, turn), side, d0, far, { bevel: high / 4 }))));
  }
  const [mx, my, mz, ml, mw, mh] = c.arr("fit.mirror") as [number, number, number, number, number, number], [ax, y0, y1, a0, a1, al] = c.arr("fit.mirror_arm") as [number, number, number, number, number, number], arm = kit.translate(kit.box(al, y1 - y0, a1 - a0), [ax, (y0 + y1) / 2, a0]);
  const [corner, bulge, straight, rimWide, paneOut] = c.arr("fit.mirror_shell") as [number, number, number, number, number], { shell, glass: pane } = mirror(kit, { at: [mx - ml / 2, my, mz], wide: mw, high: mh, deep: ml, corner, bulge, straight, rim: rimWide, pane: paneOut, pieces: turn });
  if (small) dark.push(cowl(c, k));
  return [kit.part(guards, ...guarded), kit.part("trim_dark", ...dark, ...twice(arm, shell)), kit.part("alloy", ...bright, ...twice(pane)), kit.part("plate_white", plate(pf, nose, 0, d2), plate(pb, back, 0, d2))];
}
/** The glass in front or behind as a flat field: metres to the left of the middle, metres up from its foot. */
export function onGlass(c: Ctx, k: Shape, front: boolean): Surface {
  const corner = c.p("house.corner"), last = c.p("house.last_corner"), end = front ? k.at.findIndex((a) => a >= corner) : k.half - k.at.findIndex((a) => a >= last), foot = k.house(front ? 0 : k.half, 0, 0), top = k.house(front ? 0 : k.half, 1, 0), high = Math.hypot(top[0] - foot[0], top[2] - foot[2]);
  const point = (q: number, v: number, d: number): Vec3 => { const i = Math.min(end - 1, Math.floor(q)), t = q - i, col = (n: number) => front ? n : k.half - n, a = k.house(col(i), v, d), b = k.house(col(i + 1), v, d); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  return (y, up, d) => { let lo = 0, hi = end; for (let n = 0; n < c.p("fine.halvings"); n++) { const m = (lo + hi) / 2; if (point(m, up / high, d)[1] < Math.abs(y)) lo = m; else hi = m; } const [px, py, pz] = point((lo + hi) / 2, up / high, d); return [px, Math.sign(y) * py, pz]; };
}
/** The panel between the bonnet and the windscreen: from the foot of the glass's frame down onto the bonnet, and on round the feet of the front pillars. */
function cowl(c: Ctx, k: Shape): Mesh {
  const [up, into, ahead, beside, thick, lift] = c.arr("fit.cowl") as [number, number, number, number, number, number], corner = c.p("house.corner"), n = k.at.findIndex((a) => a >= corner + 1), rear = k.bonnet(1, 0, 0)[0];
  /** How high the car's skin is there: the bonnet, or behind it the shelf under the windows. */
  const skin = (x: number, y: number) => { if (x < rear) return k.high(x); let lo = 0, hi = 1; const w = (t: number) => y / k.bonnet(1, t, 0)[1]; for (let i = 0; i < c.p("fine.halvings"); i++) { const t = (lo + hi) / 2; if (k.bonnet(w(t), t, 0)[0] < x) lo = t; else hi = t; } return k.bonnet(w(lo), lo, 0)[2]; };
  return lattice(2 * n, 1, (i, j, s) => {
    const q = i - n, foot = k.house(q, up, -into), turn = Math.max(0, k.at[Math.abs(q)]! - corner) * TAU / 4, x = foot[0] + (into + j * ahead) * Math.cos(turn), y = foot[1] + Math.sign(q) * (into + j * beside) * Math.sin(turn), z = skin(x, y) + lift * (1 + j);
    return [j ? x : foot[0], j ? y : foot[1], (j ? z : Math.max(foot[2], z)) - (s ? 0 : thick)];
  }, { crease: c.p("fine.crease") });
}
/** What is under the bonnet, plain: engine with its cover, gearbox, radiator with its fan, and the two hoses between. */
function engine(c: Ctx): Part[] {
  const { kit } = c, block = ([x0, x1, y0, y1, z0, z1]: number[], bevel: number) => kit.translate(kit.box(x1! - x0!, y1! - y0!, z1! - z0!, { bevel }), [(x0! + x1!) / 2, (y0! + y1!) / 2, z0!]), e = c.p("engine.edge"), [x0, x1, y0, y1, z0, z1] = c.arr("engine.cover") as number[], [fx, fz, r, hub, deep] = c.arr("engine.fan") as [number, number, number, number, number], [bend, thick] = c.arr("engine.hose") as Vec2, n = c.p("fine.arch");
  const wheel = (radius: number, long: number) => kit.translate(kit.rotate(kit.cylinder(radius, long, { segments: n }), [0, 1, 0], -TAU / 4), [fx, 0, fz]);
  return [kit.part("alloy", ...(c.arr("engine.metal") as number[][]).map((b) => block(b, e)), wheel(hub, deep * 1.4)), kit.part("trim_dark", kit.translate(softBox(x1! - x0!, y1! - y0!, z1! - z0!, 2 * e, c.p("fine.turn")), [(x0! + x1!) / 2, (y0! + y1!) / 2, z0!]), wheel(r, deep), ...(c.arr("engine.hoses") as unknown as Vec3[][]).map((line) => kit.tubePath(bends(line, bend, c.p("fine.turn")), thick, { segments: n / 2 }))), kit.part("under_dark", ...(c.arr("engine.dark") as number[][]).map((b) => block(b, e / 2)))];
}
/** The wipers at rest, and what is seen of the exhaust. */
function fittings(c: Ctx, k: Shape): Part[] {
  const { kit } = c, [blade, arm, d0, d1, d2] = c.arr("fit.wiper") as [number, number, number, number, number], step = c.p("fine.line"), wiper = (at: Surface, line: Vec2[], [from, to, up]: Vec3) => [ribbon(dense([[from, up], [to, up]], step, true), blade, at, d0, d1), ribbon(dense(line, step, true), arm, at, d1, d2)];
  const front = onGlass(c, k, true), arms = c.arr("fit.wipers") as unknown as Vec2[][], blades = c.arr("fit.wiper_blades") as unknown as Vec3[], [y, z, r, inner, long, x] = c.arr("under.exhaust") as [number, number, number, number, number, number], [hx, hl, hw, hz] = c.arr("under.exhaust_hanger") as [number, number, number, number];
  return [kit.part("trim_dark", ...arms.flatMap((a, i) => wiper(front, a, blades[i]!)), ...wiper(onGlass(c, k, false), c.arr("fit.rear_wiper") as unknown as Vec2[], c.arr("fit.rear_blade") as Vec3), kit.translate(kit.box(hl, hw, hz - z), [hx, y, z])),
    kit.part("alloy", kit.translate(kit.rotate(kit.tube(r, inner, long, { segments: c.p("fine.arch") }), [0, 1, 0], -TAU / 4), [x, y, z]))];
}
/** The blue band and the word on both sides, on the bonnet and at the back. */
function marking(c: Ctx, k: Shape): Mesh[] {
  const [d0, d1] = c.arr("fit.lift") as Vec3, step = c.p("fine.line"), [from, to, z, wide] = c.arr("mark.band") as [number, number, number, number], [door, lid, back] = c.arr("mark.word") as [number, number, number, number][], stroke = c.p("mark.stroke");
  const word = ([a, b, high, long]: [number, number, number, number], at: Surface) => letters([a, b], high, long, stroke, step).map((q) => ribbon(q.line, high * stroke, at, d0, d1, { closed: q.closed })), on = (g: number): Surface => (x, h, d) => k.wall(g * k.ahead(x), h, d);
  const [X] = lid!, front = k.bonnet(0, 1, 0)[0], rear = k.bonnet(0, 0, 0)[0], edge = Math.abs(k.bonnet(1, (X - rear) / (front - rear), 0)[1]);
  // the band leaves the doors' joints free
  const [seam] = c.arr("fit.seam") as Vec2, cuts = c.p("fine.small") ? (c.arr("fit.seams") as Vec2[]).map(([x]) => x).sort((a, b) => a - b) : [], runs = [from, ...cuts.flatMap((x) => [x - seam, x + seam]), to].flatMap((x, i, all): Vec2[] => i % 2 ? [] : [[x, all[i + 1]!]]);
  return [...[1, -1].flatMap((g) => runs.map(([a, b]) => band(c, on(g), a, b, z, wide, d0, d1))),
    // read from outside, the word runs to the tail on the left side and to the nose on the right; on the bonnet it is read from in front
    ...word([-door![0], door![1], door![2], door![3]], (a, b, d) => on(1)(-a, b, d)), ...word(door!, on(-1)), ...word([0, 0, lid![2], lid![3]], (a, b, d) => { const t = (X - b - rear) / (front - rear); return k.bonnet(a / edge, t, d); }), ...word(back!, (a, b, d) => k.wall(a > 0 ? -(k.whole - a) : k.whole + a, b, d))];
}

/** How a car of this family is dressed: the material of its paint, and of what goes round its wheel openings and along its sills; whether it bears the band and the word. */
export interface Dress { paint: string; guards: string; marked: boolean }
export const body = (dress: Dress): GroupModule["components"] => ({
  C_body: (c) => {
    const k = shape(c), { kit } = c, { a, b, inside } = levels(c), rows = [0, ...inside, 1], glass = (j: number) => j > 0 && j < rows.length - 2, [lidT, over] = c.arr("roof.sheet") as Vec2, [r, t, y0, y1] = c.arr("arch.house") as [number, number, number, number], zc = (c.arr("arch.round") as Vec2)[1], n = c.p("fine.arch"), full = c.p("fine.hidden");
    const tunnel = (x: number) => [1, -1].flatMap((g) => [lattice(n, 1, (i, j, s) => { const q = (i / n) * TAU / 2, R = r + (s ? t : 0); return [x + R * Math.cos(q), g * (j ? y1 : y0), zc + R * Math.sin(q)]; }), kit.translate(kit.rotate(kit.extrude(Array.from({ length: n + 1 }, (_, i): Vec2 => [r * Math.cos((i / n) * TAU / 2), r * Math.sin((i / n) * TAU / 2)]), t), [1, 0, 0], TAU / 4), [x, g * y0 + t / 2, zc])]);
    const rails = c.p("fine.small") ? (() => { const [w, h, u0, u1, inset] = c.arr("roof.rails") as [number, number, number, number, number]; return [1, -1].map((g) => lattice(12, 1, (i, j, s) => k.roof(g * (1 - inset * 2 - (j ? w : 0) * 1.7), u0 + ((u1 - u0) * i) / 12, s ? h * Math.min(1, 6 * Math.min(i, 12 - i) / 12) + over : -over))); })() : [];
    return [
      kit.part(dress.paint, wall(c, k), house(c, k, -c.p("house.sheet"), 0, rows, (kind, j) => glass(j) && kind !== 0), lid(c, k.roof, "fine.roof", lidT, over), lid(c, k.bonnet, "fine.bonnet", lidT, over)),
      ...(dress.marked ? [kit.part("band_blue", ...marking(c, k))] : []),
      ...kit.mergeParts([...fitted(c, k, dress.guards), ...(c.p("fine.small") ? fittings(c, k) : []), ...(full ? engine(c) : []), kit.part("trim_dark", ...(() => { const o = lampsOn(c); return o.both(o.pan("lamp.front_pan", o.nose)); })()), kit.part("trim_dark", house(c, k, -c.p("house.sheet") * 0.9, -0.001, [a - 0.01, b + 0.01], (kind) => kind !== 2), ...rails)]),
      kit.part("under_dark", ...axles(c).flatMap(tunnel), ...(c.arr("under.pan") as number[][]).map(([x0, x1, p0, p1, z0, z1]) => kit.translate(kit.box(x1! - x0!, p1! - p0!, z1! - z0!), [(x0! + x1!) / 2, (p0! + p1!) / 2, z0!]))),
      ...(full ? [kit.part("lining_grey", house(c, k, -c.p("house.sheet") - 0.008, -c.p("house.sheet") - 0.002, rows, (kind, j) => glass(j) && kind !== 0 && kind !== 2), lid(c, k.roof, "fine.roof", lidT + 0.008, over - lidT - 0.002))] : []),
    ];
  },
  C_windows: (c) => { const k = shape(c), { inside } = levels(c), [d0, d1] = c.arr("house.pane") as Vec2, pane = (kind: number) => house(c, k, d0, d1, inside, (q) => q !== kind); return [c.kit.part("glass_clear", pane(1)), c.kit.part("glass_dark", pane(3))]; },
});
export const components = body({ paint: "paint_white", guards: "trim_dark", marked: true });
