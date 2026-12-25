// Shapes the groups of this assembly share. Sizes come in as arguments, in metres; none is written here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { TAU, polar, rounded, turned, type Corner } from "../../../../generator/skin.ts";

/** Points round: a foot or a head, a post, a rod the cut goes through, any other rod. */
export const BIG = 48, SMALL = 16, FINE = 12, ROD = 8;
/** A turned part about z from [radius, height] points. */
export const lathe = (k: Kit, profile: Corner[], seg = BIG): Mesh => turned(k, rounded(profile), seg);
/** The back half of it, closed at both ends. */
export const back = (k: Kit, profile: Vec2[], seg = BIG / 2): Mesh => k.loft(Array.from({ length: seg + 1 }, (_, i) => profile.map(([r, z]) => polar(r, TAU / 2 * i / seg, z))));
/** An upright bar of any outline. */
export const upright = (k: Kit, outline: Vec2[], z0: number, z1: number): Mesh => k.translate(k.extrude(outline, z1 - z0), [0, 0, z0]);
export const slab = (k: Kit, a: Vec3, b: Vec3, bevel = 0): Mesh => k.translate(k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);
/** Half bodies, moved a hair behind the plane at which the page cuts. */
export const behind = (c: Ctx, ...meshes: Mesh[]): Mesh[] => meshes.map((m) => c.kit.translate(m, [0, c.p("look.behind"), 0]));
export const aside = (k: Kit, x: number, ...meshes: Mesh[]): Mesh[] => meshes.map((m) => k.translate(m, [x, 0, 0]));
export const larger = (m: Mesh, n: number): Mesh => ({ ...m, positions: m.positions.map((v) => v * n) });
/** A six-sided outline so wide across its flats, two of which look to the right and to the left. */
export const six = (flats: number): Vec2[] => Array.from({ length: 6 }, (_, i) => { const [x, y] = polar(flats / Math.sqrt(3), TAU / 12 + i * TAU / 6, 0); return [x, y]; });
/** Its back half, from right to left. */
export const halfSix = (flats: number): Vec2[] => { const x = flats / 2, y = flats / Math.sqrt(3); return [[x, 0], [x, y / 2], [0, y], [-x, y / 2], [-x, 0]]; };
/** Half a round from right to left. */
export const arc = (r: number, n: number, x = 0): Vec2[] => Array.from({ length: n + 1 }, (_, i): Vec2 => [x + r * Math.cos(TAU / 2 * i / n), r * Math.sin(TAU / 2 * i / n)]);
/** The outline of something that ends on the cut: its far edge from right to left, then the cut from left to right with half rounds left free, [middle, radius] each. */
export const cutEdge = (far: Vec2[], free: Vec2[], n = SMALL): Vec2[] => [...far, ...free.slice().sort((a, b) => a[0] - b[0]).flatMap(([x, r]) => arc(r, n, x).reverse())];
/** A round. */
export const round = (r: number, n: number, at: Vec2 = [0, 0]): Vec2[] => Array.from({ length: n }, (_, i): Vec2 => [at[0] + r * Math.cos(TAU * i / n), at[1] + r * Math.sin(TAU * i / n)]);
/** A six-sided net of points with one on the axis: `rings` rings; its rows run away from the reader. Every second row has a point on the cut. */
export const net = (pitch: number, rings: number): Vec2[] => { const out: Vec2[] = []; for (let i = -rings; i <= rings; i++) for (let j = -rings; j <= rings; j++) if (Math.abs(i + j) <= rings) out.push([pitch * i * Math.sqrt(3) / 2, pitch * (i / 2 + j)]); return out; };
/** Heights of the lengths of a rod: below the fuel, the fuel in so many steps, above it. */
export const lengths = (c: Ctx): Vec2[] => { const [a, b] = c.arr("rod.high") as Vec2, [f0, f1] = c.arr("rod.fuel") as Vec2, n = c.p("rod.steps"), at = [a, ...Array.from({ length: n + 1 }, (_, i) => f0 + (f1 - f0) * i / n), b]; return at.slice(1).map((z, i) => [at[i]!, z]); };
/** The rows of holes of the strainer on and behind the cut, as far as `deep`, each with the middles of its holes. */
export const holes = (c: Ctx, deep: number): { y: number; xs: number[] }[] => { const [, pitch, last] = c.arr("strainer.hole") as Vec3, far = Math.ceil(last / pitch); return Array.from({ length: Math.floor(deep / (pitch * Math.sqrt(3) / 2)) + 1 }, (_, i) => { const y = i * pitch * Math.sqrt(3) / 2; return { y, xs: Array.from({ length: 4 * far + 1 }, (_, j) => pitch * (j - 2 * far + (i % 2) / 2)).filter((x) => Math.hypot(x, y) < last) }; }); };
/** A round plate from the first of these rows back to its rim, cut along the rows into bands, so that no hole lies inside a piece. A row without holes is a straight edge. */
export function bands(c: Ctx, rows: { y: number; xs: number[] }[]): Vec2[][] {
  const [r] = c.arr("strainer.disc") as Vec3, [hole] = c.arr("strainer.hole") as Vec3, half = ROD / 2, end = (y: number) => Math.sqrt(r * r - y * y);
  const edge = ({ y, xs }: { y: number; xs: number[] }, up: number): Vec2[] => [[-end(y), y], ...xs.flatMap((x) => Array.from({ length: half + 1 }, (_, i): Vec2 => [x - hole * Math.cos(TAU / 2 * i / half), y + up * hole * Math.sin(TAU / 2 * i / half)])), [end(y), y]];
  return rows.map((row, i) => { const next = rows[i + 1], a = Math.asin(row.y / r); return [...edge(row, 1), ...(next ? edge(next, -1).reverse() : Array.from({ length: SMALL - 1 }, (_, j): Vec2 => { const t = a + (TAU / 2 - 2 * a) * (j + 1) / SMALL; return [r * Math.cos(t), r * Math.sin(t)]; }))]; });
}
