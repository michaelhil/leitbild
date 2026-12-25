// Shapes the groups of this vessel share. Sizes come in as arguments, in metres; none is written here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Corner, TAU, pierced, polar, rounded, turned } from "../../../../generator/skin.ts";
import { lattice } from "../../../../generator/lattice.ts";

/** Points round: the vessel, a machine that is drawn open, a hand-sized part, a machine in outline, a pin. Half a turn at BIG has the corners of a whole one at WIDE. */
export const WIDE = 72, BIG = 36, HAND = 20, ROUGH = 20, SMALL = 12;
export const look = (c: Ctx) => { const [e, soft, fillet] = c.arr("look.edge") as Vec3; return { k: c.kit, e, soft, fillet, gap: c.p("look.gap") }; };
/** A turned part about z from [radius, height, corner] points: closed, or from axis to axis. */
export const lathe = (k: Kit, profile: Corner[], seg = BIG): Mesh => turned(k, rounded(profile), seg);
/** A plain ring from height to height with broken edges. */
export const ring = (k: Kit, ri: number, ro: number, z0: number, z1: number, e = 0, seg = BIG): Mesh => lathe(k, [[ri, z0, e], [ro, z0, e], [ro, z1, e], [ri, z1, e]], seg);
/** Rounds standing on one another about z, from [radius, upper end] pairs, the first on `z`. */
export const steps = (k: Kit, z: number, levels: Vec2[], e: number, seg = HAND): Mesh => { let low = z; const p: Corner[] = [[0, z]]; for (const [r, top] of levels) { p.push([r, low, e], [r, top, e]); low = top; } return lathe(k, [...p, [0, low]], seg); };
/** Hexagon heads on a circle about z, standing on `z`. */
export const heads = (k: Kit, n: number, r: number, flats: number, high: number, z: number, start = 0): Mesh => k.merge(Array.from({ length: n }, (_, i) => k.translate(k.extrude(Array.from({ length: 6 }, (_, j) => polar(flats / Math.sqrt(3), j / 6 * TAU, 0).slice(0, 2) as Vec2), high), polar(r, start + i / n * TAU, z))));
/** A block from one corner to the other. */
export const slab = (k: Kit, a: Vec3, b: Vec3, bevel = 0): Mesh => k.translate(k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);

/** The dished bottom, `out` outside the inner face of the vessel: [radius, height] from the axis up to the plain wall. */
export function dish(c: Ctx, out: number, n = 6, m = 6): Vec2[] {
  const [ball, knuckle] = c.arr("vessel.dish") as Vec2, R = c.p("vessel.r"), low = c.p("vessel.low"), rc = R - knuckle, join = Math.asin(rc / (ball - knuckle)), top = low + ball, zc = top - (ball - knuckle) * Math.cos(join);
  return [...Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = join * i / n; return [(ball + out) * Math.sin(a), top - (ball + out) * Math.cos(a)]; }), ...Array.from({ length: m }, (_, i): Vec2 => { const a = join + (TAU / 4 - join) * (i + 1) / m; return [rc + (knuckle + out) * Math.sin(a), zc - (knuckle + out) * Math.cos(a)]; })];
}

/** The point of the dished bottom as it is drawn, `out` outside the inner face, at a radius. */
export function floorAt(c: Ctx, out: number, r: number): Vec2 { const d = dish(c, out), i = d.findIndex((p) => p[0] >= r), [r0, z0] = d[i - 1]!, [r1, z1] = d[i]!; return [r, z0 + (z1 - z0) * (r - r0) / (r1 - r0)]; }

/** A round place on the lid: its middle, seen from above. */
export type Place = [x: number, y: number];
/** The middles of the eight places of one kind. `step` counts them from the X axis against the clock; steam generators stand half a step further. */
export const place = (c: Ctx, kind: "generator" | "pump" | "inner" | "outer", step: number): Place => polar((c.arr(`places.${kind}`) as Vec3)[0], (2 * step + (kind === "generator" ? 1 : 0)) * c.p("places.half"), 0).slice(0, 2) as Place;
export const eight = [...Array(8).keys()];
/** Every opening in the lid: middle and radius. */
export const openings = (c: Ctx): { at: Place; r: number; n: number }[] => (["generator", "pump", "inner", "outer"] as const).flatMap((kind) => eight.map((i) => { const relief = kind === "inner" && (c.arr("places.relief") as number[]).includes(i); return { at: place(c, kind, i), r: relief ? c.p("places.relief_hole") : (c.arr(`places.${kind}`) as Vec3)[1], n: kind === "generator" ? BIG : relief || kind === "pump" ? HAND : SMALL }; }));
/** A round outline; `turn` puts its first corner elsewhere, so that the corners of many never lie in one row. */
export const round = ([x, y]: Place, r: number, n: number, turn = 0): Vec2[] => Array.from({ length: n }, (_, i) => { const a = turn + i / n * TAU; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
/** A round plate with round openings, its lower side on height `z`. */
export const holed = (k: Kit, r: number, holes: { at: Place; r: number; n?: number }[], z: number, t: number, seg = WIDE): Mesh => k.translate(pierced(k, round([0, 0], r, seg), holes.map((h, i) => round(h.at, h.r, h.n ?? (h.r * 7 > r ? BIG : HAND), (i + 1) / holes.length / seg)), t), [0, 0, z]);
export const put = (k: Kit, m: Mesh, [x, y]: Place, turn = 0): Mesh => k.translate(turn ? k.rotate(m, [0, 0, 1], turn) : m, [x, y, 0]);

/** Where the sixteen shutdown rods stand, and the fuel round them: a pattern of six-sided places in rows along X. */
export type Kind = "fuel" | "heavy" | "light" | "control";
export function core(pitch: number): { at: Place; kind: Kind }[] {
  const n = (a: number, b: number) => a * a + a * b + b * b, xy = (a: number, b: number): Place => [(a + b / 2) * pitch, b * Math.sqrt(3) / 2 * pitch], sixth = TAU / 6;
  // how far an angle lies from the nearest of the three sides (90, 210 and 330 degrees) that are longer than the others
  const off = ([x, y]: Place) => { const third = TAU / 3, a = ((Math.atan2(y, x) - TAU / 4) % third + third) % third; return Math.min(a, third - a); };
  const all: { at: Place; kind: Kind }[] = [];
  for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) {
    const q = n(a, b), at = xy(a, b), near = off(at);
    if (q > 25 && !((q === 27 || q === 28) && near < sixth / 5)) continue;
    all.push({ at, kind: q === 0 || (q === 3 && near < sixth / 60) ? "control" : q === 9 ? "heavy" : q === 12 ? "light" : "fuel" });
  }
  return all;
}
/** A round wall from height to height, whole or from one angle to another, with openings: middle (angle), half its width seen straight, lower and upper edge. */
export type Window = { at: number; half: number; z0: number; z1: number };
export function wall(ri: number, ro: number, z0: number, z1: number, windows: Window[], seg = WIDE, arc?: Vec2): Mesh {
  const step = TAU / seg, near = (a: number, b: number) => Math.abs(((a - b) % TAU + TAU + TAU / 2) % TAU - TAU / 2), wide = (w: Window) => Math.asin(w.half / ro), start = arc?.[0] ?? 0, far = arc ? arc[1] - arc[0] : TAU;
  const own = [...windows.flatMap((w) => [w.at - wide(w), w.at + wide(w)]).map((a) => ((a - start) % TAU + TAU) % TAU).filter((a) => a > 0 && a < far), ...(arc ? [0, far] : [])];
  const angles = [...own, ...Array.from({ length: Math.ceil(far / step) }, (_, i) => i * step).filter((a) => !own.some((q) => near(a, q) < step / 3))].sort((a, b) => a - b), rows = [...new Set([z0, z1, ...windows.flatMap((w) => [w.z0, w.z1])])].sort((a, b) => a - b), n = arc ? angles.length - 1 : angles.length;
  const mid = (i: number) => start + (angles[i]! + (angles[i + 1] ?? angles[0]! + TAU)) / 2, high = (j: number) => (rows[j]! + rows[j + 1]!) / 2;
  return lattice(n, rows.length - 1, (i, j, s) => polar(s ? ro : ri, start + angles[i]!, rows[j]!), { wrap: !arc, open: (i, j) => windows.some((w) => near(mid(i), w.at) < wide(w) && high(j) > w.z0 && high(j) < w.z1) });
}
/** What lies between two outlines [radius, height] with as many points, from one angle to another. */
export const between = (inner: Vec2[], outer: Vec2[], from: number, to: number, seg = BIG): Mesh => lattice(seg, inner.length - 1, (i, j, s) => { const [r, z] = (s ? outer : inner)[j]!; return polar(r, from + (to - from) * i / seg, z); });
/** The light version is open for good, and leaves out what nobody sees in a building. */
export const plain = (c: Ctx) => { const [from, to] = c.arr("scene.open") as Vec2; return to > from; };
/** What is left of a closed section [radius, height] turned about z when the sector is left out that is open for good. */
export function rest(c: Ctx, section: Vec2[]): Mesh {
  const [a, b] = c.arr("scene.open") as Vec2, n = WIDE / 2, g = c.p("look.gap");
  return c.kit.loft(Array.from({ length: n + 1 }, (_, i) => section.map(([r, z]) => polar(Math.max(r, g), b + (a + TAU - b) * i / n, z))), { crease: 35 });
}
/** A six-sided outline, flat sides towards X; `flats` across. */
export const six = (flats: number, [x, y]: Place = [0, 0]): Vec2[] => Array.from({ length: 6 }, (_, i) => { const a = (i + 0.5) / 6 * TAU, r = flats / Math.sqrt(3); return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
export const of = (c: Ctx, ...kinds: Kind[]) => core(c.p("core.pitch")).filter((p) => kinds.includes(p.kind)).map((p) => p.at);
/** The middles of the sixteen rods. */
export const rods = (c: Ctx): Place[] => of(c, "heavy", "light", "control");
