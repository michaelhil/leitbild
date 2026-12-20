// The bucket, its floor level, drawn round the hinge pin, and the edge bolted under its lip.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import { hex } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { bore } from "./linkage-arms.ts";
import { both, pin, round as hull, strip } from "./plain.ts";
import { circle, panel, shape, turnedAcross } from "./linkage-shapes.ts";

const DARK = "arm_dark", STEEL = "edge_steel", PAINT = "body_yellow", O: Vec2 = [0, 0];

/** What holds a pin from outside: a drop-shaped plate with its bolt, the pin's end seen in it. */
function keeper(c: Ctx, at: Vec2, y: number, which: number): Mesh[] {
  const [r, rb, dx, dz] = (c.arr("bucket.keeper") as number[][])[which] as [number, number, number, number], [thick, end, out] = (c.arr("bucket.keeper") as number[][])[2] as Vec3, [flats, high] = c.arr("bucket.bolt") as Vec2, k = c.kit, n = c.p("links.sides_hidden"), b: Vec2 = [at[0] + dx, at[1] + dz];
  return [panel(c, hull([[at[0], at[1], r], [b[0], b[1], rb]], n), [], y, y + thick, thick / 5, true), turnedAcross(c, at, [[0, y + thick], [end, y + thick], [end, y + thick + out], [0, y + thick + out]], n), k.translate(k.rotate(hex(k, flats, high), [1, 0, 0], -Math.PI / 2), [b[0], y + thick, b[1]])];
}
export function bucket(c: Ctx): Part[] {
  const line = shape(c, c.arr("bucket.sheet")).slice(1), [t, side, bare] = c.arr("bucket.thickness") as Vec3, half = c.p("bucket.half"), bevel = c.p("bucket.bevel"), inner = half - side, seam = inner + bare, o = (key: string) => shape(c, c.arr(`bucket.${key}`));
  const skin = strip(line, bare - t), face = skin.slice(skin.length / 2).reverse(), raw = (key: string) => c.arr(`bucket.${key}`) as number[][], paint = raw("paint");      // the sheet is scraped bare on its inner half
  // the side plate leaves out the painted corner, which is let into it: its first point and its last two lie on the seam
  const rear = raw("side_rear"), curve = line.filter((p) => p[1] < rear.at(-1)![1]!).reverse(), dark = shape(c, [...raw("side_front"), paint[0]!, paint.at(-1)!, paint.at(-2)!, ...rear, ...curve.slice(0, -1)]);
  const lining = shape(c, [...raw("side_front"), ...face.slice(1).reverse()]), [lx0, lx1, lz, lt, lb] = c.arr("bucket.lip") as [number, number, number, number, number];
  const step = c.p("bucket.front_step"), wear = c.p("bucket.wear_step"), sides = both(c, panel(c, dark, [], seam, half, bevel, true), panel(c, o("front_plate"), [], half, half + step, bevel, true), panel(c, o("wear"), [], half, half + wear, bevel, true));
  // the folded plate behind the back, the bar along the rim, and over it the plate that keeps stones off the cab
  const beam = panel(c, strip(o("beam"), -c.p("bucket.beam_thick")), [], -seam, seam), rim = panel(c, o("rim"), [], -inner, inner), rows = c.arr("bucket.guard") as Vec3[], gt = c.p("bucket.guard_thick"), under = strip(rows.map(([x, z]): Vec2 => [x, z]), -gt).slice(rows.length).reverse();
  const guard = lattice(rows.length - 1, 1, (i, j, s) => { const [x, z, w] = rows[i]!, p = s ? under[i]! : [x, z]; return [p[0]!, (j ? 1 : -1) * w, p[1]!]; }), [, cheekAt, cheek] = c.arr("bucket.guard_cheeks") as Vec3, props = [-cheekAt, 0, cheekAt].map((y) => panel(c, o("guard_cheek"), [], y - cheek / 2, y + cheek / 2));
  // ears on both sides of each arm, with the plate along their lower edge, and the pair round the short link
  const [e0, e1, e2, e3] = c.arr("bucket.ears") as [number, number, number, number], ear = o("ear"), [edge, [ft, stands]] = c.arr("bucket.ear_flange") as unknown as [Vec2[], Vec2], flange = strip(edge, -ft), [k0, k1] = c.arr("bucket.link_ears") as Vec2, up = o("link_ear"), [rib, [rt, rs]] = c.arr("bucket.link_rib") as unknown as [number[][], Vec2], ridge = strip(shape(c, rib), -rt);
  const hole = (at: Vec2) => [circle(at, bore(c, "links.pin_small"), c.p("links.sides_hidden"))], link = hole(pin(c, "bucket_link", "hinge"));
  const ears = both(c, panel(c, ear, hole(O), e0, e1, bevel), panel(c, ear, hole(O), e2, e3, bevel), panel(c, flange, [], e0 - stands, e0), panel(c, flange, [], e3, e3 + stands), panel(c, up, link, k0, k1, bevel), panel(c, ridge, [], k1, k1 + rs));
  const [bx0, bx1, bz, bt] = c.arr("bucket.box") as [number, number, number, number], floor = (c.arr("bucket.box_aside") as Vec2[]).map(([a, b]) => panel(c, [[bx0, bz], [bx1, bz], [bx1, bz + bt], [bx0, bz + bt]], [], a, b)), heels = (c.arr("bucket.heel_aside") as Vec2[]).map(([a, b]) => panel(c, c.arr("bucket.heel") as Vec2[], [], a, b, bevel));
  return [c.kit.part(DARK, panel(c, skin, [], -seam, seam), ...sides, beam, rim, guard, ...props, ...ears, ...both(c, ...floor, ...heels)),
    c.kit.part(STEEL, panel(c, strip(face, bare * -1), [], -inner, inner), ...both(c, panel(c, lining, [], inner, seam)), panel(c, [[lx0, lz], [lx1, lz], [lx1, lz + lt / 4], [lx1 - lb, lz + lt], [lx0 + lb, lz + lt], [lx0, lz + lt / 4]], [], -inner, inner)),
    c.kit.part(PAINT, ...both(c, panel(c, o("paint"), [], seam, half, bevel, true)))];
}
/** What holds the bucket on the left: the hinge pin and the left half of the short link's pin, each with its keeper. */
export function bucketPins(c: Ctx): Mesh[] {
  const link = pin(c, "bucket_link", "hinge"), r = c.arr("links.pin_small")[0]!, [e0, , , e3] = c.arr("bucket.ears") as number[], k1 = c.arr("bucket.link_ears")[1]!, rod = (at: Vec2, a: number, b: number) => turnedAcross(c, at, [[0, a], [r, a], [r, b], [0, b]], c.p("links.sides_hidden"));
  return [rod(O, e0!, e3!), ...keeper(c, O, e3!, 0), rod(link, c.p("links.play") / 2, k1), ...keeper(c, link, k1, 1)];
}
/** The cutting edge in its pieces, and the heads of its bolts on the bucket's lip. */
export function cuttingEdge(c: Ctx): Part {
  const [a, b, t] = c.arr("cutting_edge.size") as Vec3, half = c.p("bucket.width") / 2, low = (c.arr("bucket.sheet") as Vec2[])[0]![1], [back, left] = c.arr("cutting_edge.bevel") as Vec2, [n, gap] = c.arr("cutting_edge.pieces") as Vec2, wide = (2 * half - (n - 1) * gap) / n, [count, last, x, r, high, sides] = c.arr("cutting_edge.bolts") as number[], [, , lz, lt] = c.arr("bucket.lip") as number[], top = lz! + lt!;
  const o: Vec2[] = [[a, low], [b, low], [b, low + left], [b - back, low + t], [a, low + t]];
  return c.kit.part(STEEL, ...Array.from({ length: n }, (_, i) => panel(c, o, [], -half + i * (wide + gap), -half + i * (wide + gap) + wide, gap / 4)), ...Array.from({ length: count! }, (_, i) => c.kit.translate(c.kit.cylinder(r!, high!, { segments: sides! }), [x!, last! * (2 * i / (count! - 1) - 1), top])));
}
