// The cab's own body: dark skin with its S-shaped edge, posts, frame under the roof, pale lining, floor with its mat, roof with lamps and beacon, rails, wiper; and the glass.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { dense, panel, ribbon, softRect } from "../../../../generator/panels.ts";
import { bends, hex } from "../../../../generator/lattice.ts";
import { pierced } from "../../../../generator/skin.ts";
import { ahead, bar, both, slab } from "./plain.ts";
import { level, sheet, upTo, type Shell } from "./cab-shell.ts";

const LEFT = 7, REAR = 9, WINDOW = 13, POST = 6, SEAM = 3;   // places on the plan, as params/cab.toml names them
const between = (line: Vec2[], x: number) => { const i = Math.max(1, line.findIndex((p) => p[0] <= x)), a = line[i - 1]!, b = line[i]!; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };

/** All round with half the facets, for what lies flat or behind something. */
const around = (s: Shell) => s.places(-s.last, s.last).slice(1).filter((_, i) => i % 2);

/** The dark skin, outside, with what is fixed on it. */
export function dark(c: Ctx, s: Shell): Mesh[] {
  const [skin, , , l0] = c.arr("cab.layers") as number[], [z0, , , z3] = c.arr("cab.levels") as number[], prof = c.arr("cab.skin") as Vec2[], crease = c.arr("cab.crease") as Vec2[], [up, out] = c.arr("cab.crease_step") as Vec2, [cover, hh, hd] = c.arr("cab.header") as Vec3;
  const ridge = (u: number) => between(crease, Math.max(crease.at(-1)![0], Math.min(crease[0]![0], s.at(u, z0!, 0)[0] - ahead(c, 0))));
  const rows = (u: number) => { const k = ridge(u); return [...prof.map((p) => z0! + (k - z0!) * p[0]), k + up, edge(c, s, u)]; }, bulge = [...prof.map((p) => p[1]), out, 0];
  const us = ring(c, s), rear = s.places(REAR, 2 * s.last - REAR), [w0, w1] = c.arr("cab.rear_window") as Vec2, post = (a: number, b: number) => sheet(s, s.places(a, b), (u) => upTo(c, s.sill(u), z3!), skin!, 0);
  const [a, b, lo, hi, r, proud, soft] = c.arr("cab.shoulder") as number[], right = s.side(-1), [bw, b0, b1] = c.arr("cab.window_bar") as Vec3, [sw, s0, s1] = c.arr("door.seal") as Vec3, x8 = (c.arr("cab.waist") as Vec2[])[8]![0];
  return [sheet(s, us, rows, (_, j) => bulge[j]! + skin!, (_, j) => bulge[j]!, { wrap: true }), post(POST, LEFT), post(-LEFT, -POST),
    sheet(s, rear, (u) => [s.sill(u), w0, w1, z3!], skin!, 0, { open: (u, j) => j === 1 && u > WINDOW && u < 2 * s.last - WINDOW }),
    sheet(s, around(s), () => [z3!, z3! + cover, z3! + hh], (_, j) => (j < 2 ? skin! / 2 : -hd), 0, { wrap: true }),
    panel(dense(softRect(b!, lo!, a!, hi!, [0, 0, r!, r!], 6), r!), right, skin! / 2, proud!, { rings: 3, bevel: soft }),
    ...[[skin!, b0], [b1, l0!]].map(([p, q]) => ribbon(dense([[x8, s.sillAhead(x8)], [x8, z3!]], bw * 9, true), bw, right, p!, q!)),
    ribbon(dense(c.arr("door.outline") as Vec2[], 1 / 5), sw, s.side(1), s1, s0, { closed: true })];
}
/** The places all round, with the door's opening: two close to each other where its edge goes down and where it comes up again. `back` keeps away from the opening. */
const ring = (c: Ctx, s: Shell, back = 0) => { const u = s.placeAhead((c.arr("door.opening") as Vec2[])[0]![0] + back, (c.arr("cab.levels") as number[])[2]!), e = 1 / 50; const low = s.placeAhead((c.arr("door.opening") as Vec2[])[1]![0] - back, (c.arr("door.opening") as Vec2[])[1]![1]); return [...s.places(-s.last, u - e).slice(1), ...s.places(u, low).slice(0, -1), ...s.places(low, REAR), REAR + e, ...s.places(REAR, s.last).slice(1)]; };
/** How high the lower body reaches at a place: the S, and on the left the door's opening. */
function edge(c: Ctx, s: Shell, u: number, back = 0): number {
  const line = c.arr("door.opening") as Vec2[], z = s.sill(u), x = s.at(u, z, 0)[0] - ahead(c, 0); if (u < POST || u > REAR || x > line[0]![0] + back + c.p("cab.joint")) return z;
  return Math.min(z, between(line, Math.max(line.at(-1)![0], Math.min(line[0]![0], x + back))) - back);
}

/** The pale inside of walls, posts and rear wall, the ceiling. */
export function lining(c: Ctx, s: Shell): Mesh[] {
  const [, g0, , l0, l1] = c.arr("cab.layers") as number[], [, zf, , z3] = c.arr("cab.levels") as number[], bite = c.p("cab.bite"), back = c.p("door.jamb"), [w0, w1] = c.arr("cab.rear_window") as Vec2, [inset, thick] = c.arr("cab.ceiling") as Vec2, rear = s.places(REAR, 2 * s.last - REAR);
  const far = 1 / 9, outer = (u: number) => (u <= LEFT && u >= -REAR - far) || Math.abs(u) >= WINDOW - far ? l0! : g0!;   // where the glass reaches in, the lining keeps back
  const x2 = c.arr("rocker.post") as Vec3, behind = s.placeAhead(x2[2], z3!), a = (z: number) => s.at(-POST, z, l0!), b = (z: number) => s.at(-POST, z, l0! - x2[0]), d = (z: number) => s.at(-behind, z, l0! - x2[1]), e = (z: number) => s.at(-behind, z, l0!);
  const round = around(s).map((u): Vec2 => { const p = s.at(u, z3!, inset); return [p[0], p[1]]; });
  const jamb = (x: number) => s.placeAhead((c.arr("door.opening") as Vec2[])[x]![0] + (x ? -back : back), z3!);
  return [sheet(s, ring(c, s, back), (u) => [zf! - bite / 2, edge(c, s, u, back)], l1!, (u) => outer(u), { wrap: true }), sheet(s, [POST, jamb(0)], (u) => upTo(c, s.sill(u), z3!), l1!, l0!),
    c.kit.loft([...upTo(c, s.sill(-LEFT), z3!).slice(0, -1), (c.arr("screen.arm") as number[])[2]!, z3!].map((z) => [a(z), b(z), d(z), e(z)])), sheet(s, [REAR + back * 4, ...rear.slice(1)], (u) => [s.sill(u), w0, w1, z3!], l1!, (u) => outer(u), { open: (u, j) => j === 1 && u > WINDOW && u < 2 * s.last - WINDOW }),
    slab(c, round, level(c, z3!), level(c, z3! + thick))];
}
/** Where the right post's lining faces the operator: along it from its rear edge (metres), up (as drawn), out from it. */
export function facing(c: Ctx, s: Shell): (a: number, z: number, out: number) => { at: Vec3; turn: number } {
  const [f, r, x] = c.arr("rocker.post") as Vec3, l0 = (c.arr("cab.layers") as number[])[3]!, z3 = (c.arr("cab.levels") as number[])[3]!, behind = s.placeAhead(x, z3);
  return (a, z, out) => { const p = s.at(-POST, z, l0 - f), q = s.at(-behind, z, l0 - r), l = Math.hypot(p[0] - q[0], p[1] - q[1]), w = [(p[0] - q[0]) / l, (p[1] - q[1]) / l], n = [-w[1]!, w[0]!]; return { at: [q[0] + w[0]! * a + n[0]! * out, q[1] + w[1]! * a + n[1]! * out, level(c, z)], turn: Math.atan2(w[1]!, w[0]!) }; };
}

/** A place on that face with the direction square to it, for what is screwed on. */
export function post(c: Ctx, s: Shell, a: number, z: number): { at: Vec3; out: Vec3 } {
  const on = facing(c, s), step = c.p("cab.bite"), p = on(a, z, 0).at, w = on(a + step, z, 0).at.map((v, i) => v - p[i]!), up = on(a, z + step, 0).at.map((v, i) => v - p[i]!), n = [up[1]! * w[2]! - up[2]! * w[1]!, up[2]! * w[0]! - up[0]! * w[2]!, up[0]! * w[1]! - up[1]! * w[0]!], l = Math.hypot(...n);
  return { at: p, out: [n[0]! / l, n[1]! / l, n[2]! / l] };
}

export function floor(c: Ctx, s: Shell): Mesh[] {
  const [z0, z1] = c.arr("cab.levels") as number[], l1 = (c.arr("cab.layers") as number[])[4]!, [x0, x1, step, y1, r, h] = c.arr("mat.studs") as number[], across = Math.round((2 * y1!) / step!), along = Math.round((x1! - x0!) / step!);
  return [slab(c, around(s).map((u): Vec2 => { const p = s.at(u, z1!, l1); return [p[0], p[1]]; }), level(c, z0! + (z1! - z0!) / 8), level(c, z1!)),
    ...Array.from({ length: (across + 1) * (along + 1) }, (_, i) => c.kit.translate(hex([r!, h!]), [ahead(c, x0! + step! * (i % (along + 1))), -y1! + step! * Math.floor(i / (along + 1)), level(c, z1!)]))];
}

/** A place on the plan and the one this far on along it, half way up the glass. */
const along = (c: Ctx, s: Shell) => { const z = ((c.arr("cab.levels") as number[])[3]! + s.sill(SEAM)) / 2; return (u: number, by: number) => { const p = s.at(u, z, 0), q = s.at(u + 1 / 20, z, 0); return u + by / (20 * Math.hypot(q[0] - p[0], q[1] - p[1])); }; };
const pane = (c: Ctx, s: Shell, a: number, b: number, d0?: number, d1?: number) => { const [, g0, g1] = c.arr("cab.layers") as number[], z3 = (c.arr("cab.levels") as number[])[3]!, bite = c.p("cab.bite"); return sheet(s, s.places(a, b), (u) => upTo(c, s.sill(u) - bite, z3 + bite), d0 ?? g1!, d1 ?? g0!); };

export function glass(c: Ctx, s: Shell): Mesh[] {
  const [, g0, g1] = c.arr("cab.layers") as number[], bite = c.p("cab.bite"), [w0, w1] = c.arr("cab.rear_window") as Vec2, gap = (c.arr("cab.seam") as Vec3)[0] / 2, on = along(c, s);
  return [pane(c, s, on(-SEAM, gap), on(SEAM, -gap)), pane(c, s, on(SEAM, gap), on(POST, bite)), pane(c, s, on(-POST, -bite), on(-SEAM, -gap)), pane(c, s, on(-REAR, -bite), on(-LEFT, bite)),
    sheet(s, s.places(WINDOW - bite * 9, 2 * s.last - WINDOW + bite * 9), () => [w0 - bite, w1 + bite], g1!, g0!)];
}
/** The dark glue where windscreen and side panes meet. */
export const seams = (c: Ctx, s: Shell): Mesh[] => { const [, wide, from, to] = c.arr("cab.seam") as [number, number, number, number], on = along(c, s); return [SEAM, -SEAM].map((u) => pane(c, s, on(u, -wide / 2), on(u, wide / 2), to, from)); };

/** The yellow lid: its outline from above, its under and upper side as they run along its length. */
export function roof(c: Ctx): Mesh[] {
  const half = (c.arr("cab.roof") as Vec2[]).map((p): Vec2 => [ahead(c, p[0]), p[1]]), [soft, step] = c.arr("cab.roof_edge") as Vec2, line = (c.arr("cab.roof_side") as Vec3[]).map((p): Vec3 => [ahead(c, p[0]), level(c, p[1]), level(c, p[2])]);
  const high = (x: number, k: 1 | 2) => between(line.map((p): Vec2 => [p[0], p[k]]), Math.max(line.at(-1)![0], Math.min(line[0]![0], x))), [a, b, w, r, h] = c.arr("cab.roof_panel") as number[], [sr, sh] = c.arr("cab.roof_screw") as Vec2;
  const lid = (x: number, y: number, d: number): Vec3 => [x, y, Math.max(high(x, 2) - d, high(x, 1))], whole = [...half, ...half.slice(1, -1).reverse().map((p): Vec2 => [p[0], -p[1]])];
  return [panel(dense(whole, step), lid, 1, 0, { rings: 2, bevel: soft }), panel(dense(softRect(ahead(c, a!), -w!, ahead(c, b!), w!, r!), w! / 2), lid, h! / 2, -h!, { rings: 2, bevel: h! * 0.8 }),
    ...(c.arr("cab.roof_screws") as Vec2[]).flatMap(([x, y]) => both(c, c.kit.translate(c.kit.cylinder(sr, 2 * sh, { segments: 10 }), [ahead(c, x), y, high(ahead(c, x), 2) - sh])))];
}
/** Lamps under its corners: the black boxes, and the bright plate that shows through the four holes in their faces. */
export function lamps(c: Ctx): { box: Mesh[]; dots: Mesh[] } {
  const k = c.kit, [side, depth, r, off, t, sunk] = c.arr("cab.roof_lamp") as number[], four = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]): Vec2 => [a! * off!, b! * off!]), round = (R: number, p: Vec2) => k.circleOutline(R, 10).map((q): Vec2 => [q[0] + p[0], q[1] + p[1]]);
  const face = pierced(k, softRect(-side! / 2, -side! / 2, side! / 2, side! / 2, t!, 1), four.map((p) => round(r!, p)), t!, t! / 5), body = k.translate(k.extrude(softRect(-side! / 2, -side! / 2, side! / 2, side! / 2, t!, 1), depth! - t!, { bevelBottom: t! }), [0, 0, -depth!]);
  const put = (m: Mesh, [x, y, z]: Vec3, way: number) => both(c, k.translate(k.rotate(m, [0, 1, 0], (way * Math.PI) / 2), [ahead(c, x), y, level(c, z)])), at = (c.arr("cab.roof_lamps") as Vec3[]).map((p, i): [Vec3, number] => [p, i ? -1 : 1]);
  const lit = off! + r!, dot = k.translate(k.box(2 * lit, 2 * lit, t!), [0, 0, -t! - sunk!]);
  return { box: at.flatMap(([p, w]) => [...put(k.translate(face, [0, 0, -t!]), p, w), ...put(body, p, w)]), dots: at.flatMap(([p, w]) => put(dot, p, w)) };
}
export const stalk = (c: Ctx): Mesh => { const [x, y, r, z] = c.arr("cab.beacon") as number[], top = level(c, Math.max(...(c.arr("cab.roof_side") as Vec3[]).map((p) => p[2]))); return bar(c, [ahead(c, x!), y!, top], [ahead(c, x!), y!, level(c, z!)], r!, 12); };
export function beacon(c: Ctx): Mesh {
  const [x, y, r, z0, R, z1] = c.arr("cab.beacon") as number[], h = z1! - z0!, prof: Vec2[] = [[0, 0], [R!, 0], [R!, h / 6], [R! * 0.9, h / 5], ...Array.from({ length: 6 }, (_, i): Vec2 => { const a = (i / 5) * (Math.PI / 2); return [R! * 0.9 * Math.cos(a), h * 0.6 + h * 0.4 * Math.sin(a)]; })]; prof.at(-1)![0] = 0;
  return c.kit.translate(c.kit.revolve(prof, { segments: 20 }), [ahead(c, x!), y!, level(c, z0!)]);
}
/** The orange rails on both sides, standing off the skin, their ends bent in to it. */
export function rails(c: Ctx, s: Shell): Mesh[] {
  const [r, off, bend] = c.arr("cab.rail") as Vec3, root = (c.arr("cab.layers") as number[])[0]! / 2, side = s.side(1);
  return ["cab.rail_front", "cab.rail_rear"].flatMap((key) => { const l = c.arr(key) as Vec2[], a = l[0]!, b = l.at(-1)!; return both(c, c.kit.tubePath(bends([side(a[0], a[1], root), ...l.map((p) => side(p[0], p[1], off)), side(b[0], b[1], root)], bend, 3), r, { segments: 8 })); });
}
export function wiper(c: Ctx, s: Shell): Mesh[] {
  const [a, b, f1, f2, h1, h2] = c.arr("cab.wiper") as Vec2[], [w, d0, d1, r, off, fr, fh] = c.arr("cab.wiper_size") as number[], at = s.front, n = 6, line = Array.from({ length: n + 1 }, (_, i): Vec2 => [a![0] + ((b![0] - a![0]) * i) / n, a![1] + ((b![1] - a![1]) * i) / n]);
  const rod = (p: Vec2, q: Vec2) => bar(c, at(p[0], p[1], off!), at(q[0], q[1], d1!), r!, 8), foot = (p: Vec2) => bar(c, at(p[0], p[1], 0), at(p[0], p[1], fh!), fr! * 0.6, 16);
  return [ribbon(line, w!, at, d0!, d1!), rod(f1!, h1!), rod(f2!, h2!), foot(f1!), foot(f2!)];
}
