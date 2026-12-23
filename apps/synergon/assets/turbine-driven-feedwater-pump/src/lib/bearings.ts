// The bearing housings of turbine and pump, all four alike: a sump with oil, two shells lined with white metal, room for an oil ring between them, a cap on top and a round
// glass in front that shows the oil. Sizes from params/turbine.toml, [bearing].
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Part } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { block, cut, join, solidOf, within } from "../../../../generator/field.ts";
import { aim, turned } from "../../../../generator/skin.ts";
import { FRONT, X, band, drum, half, lower, screws, upper } from "./shapes.ts";

const nums = (c: Ctx, key: string) => c.arr(key) as number[];
const shells = (c: Ctx, xs: readonly number[], up: boolean) => { const [ri, from] = nums(c, "bearing.shell") as Vec2, [ro, long] = nums(c, "bearing.seat") as Vec2, n = nums(c, "fits.facets")[2]!; return xs.flatMap((x) => [-1, 1].map((s) => half(c.kit, ri, ro, x + Math.min(s * from, s * long), x + Math.max(s * from, s * long), up, n))); };

export function housings(c: Ctx, xs: readonly number[], paint: string): Part[] {
  const k = c.kit, [hx, hy, deep, lip, lt] = nums(c, "bearing.house") as [number, number, number, number, number], [sx, sy, floor, ceil] = nums(c, "bearing.sump") as [number, number, number, number], [slot] = nums(c, "bearing.slot") as Vec2, [ro, long, hole] = nums(c, "bearing.seat") as [number, number, number], [cell, fine] = nums(c, "bearing.cell") as Vec2, play = c.arr("fits.play")[0] as number, [e, big] = c.arr("fits.edge") as unknown as Vec2, oil = c.p("bearing.oil");
  const body = xs.map((x) => {
    const out = join(e, block([x - hx, -hy, -deep], [x + hx, hy, e * 2], big), block([x - hx, -lip, -lt], [x + hx, lip, e * 2], e));
    const f = cut(out, 0, block([x - sx, -sy, -floor], [x + sx, sy, -ceil]), block([x - slot, -sy, -floor], [x + slot, sy, lt]), band(0, ro + play, x - long - play, x + long + play), drum(hole, x - hx * 2, x + hx * 2));
    return solidOf(k, within(0, f, lower), { min: [x - hx, -lip, -deep], max: [x + hx, lip, 0], cell, fine });
  });
  const lies = xs.map((x) => k.translate(k.box((sx - play) * 2, (sy - play) * 2, oil + floor - play), [x, 0, -floor + play]));
  const [gr, rim, out] = nums(c, "bearing.glass") as [number, number, number], seg = nums(c, "fits.facets")[1]!, frame = xs.map((x) => aim(k, turned(k, [[gr, 0], [rim, 0], [rim, out], [gr, out]], seg), [x, -hy, oil], FRONT));
  // the glass, full of oil up to its middle
  const pane = (up: boolean) => xs.map((x) => { const arc = Array.from({ length: seg / 2 + 1 }, (_, i): Vec2 => { const a = (i / (seg / 2)) * Math.PI * (up ? 1 : -1); return [gr * Math.cos(a), gr * Math.sin(a)]; }); return k.translate(k.rotate(k.extrude(up ? arc : arc.reverse(), out / 2), X, Math.PI / 2), [x, -hy, oil]); });
  return [k.part(paint, ...body, ...frame), k.part("white_metal", shells(c, xs, false)), k.part("oil", ...lies, ...pane(false)), k.part("glass", ...pane(true))];
}
export function caps(c: Ctx, xs: readonly number[], paint: string): Part[] {
  const k = c.kit, [hx, , , lip, lt] = nums(c, "bearing.house") as [number, number, number, number, number], [slot, room] = nums(c, "bearing.slot") as Vec2, [ro, long, hole] = nums(c, "bearing.seat") as [number, number, number], r = c.p("bearing.cap"), [cell, fine] = nums(c, "bearing.cell") as Vec2, play = c.arr("fits.play")[0] as number, e = c.arr("fits.edge")[0] as number, [bx, by, flats, h] = nums(c, "bearing.cap_bolts") as [number, number, number, number];
  const body = xs.map((x) => {
    const f = cut(join(e, drum(r, x - hx, x + hx), block([x - hx, -lip, -e * 2], [x + hx, lip, lt], e)), 0, drum(room, x - slot, x + slot), band(0, ro + play, x - long - play, x + long + play), drum(hole, x - hx * 2, x + hx * 2));
    return solidOf(k, within(0, f, upper), { min: [x - hx, -lip, 0], max: [x + hx, lip, r], cell, fine });
  });
  const at = xs.flatMap((x): Vec2[] => [[x - bx, -by], [x + bx, -by], [x - bx, by], [x + bx, by]]);
  return [k.part(paint, ...body), k.part("white_metal", shells(c, xs, true)), k.part("fastener", screws(k, at, [flats / 4, flats, h], lt - e, lt, nums(c, "fits.facets")[3]!))];
}
