// Seats, all of a car joined: rows of two, and those that fold up at the wall.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { block, lowFloor, middle, ofCar, wide, type Vec2 } from "./lib/plain.ts";

function seats(c: Ctx, car: number, stuff: string) {
  const k = c.kit, mid = middle(c, car), [a, b] = lowFloor(c, car), floor = (s: number) => c.p(s > a && s < b ? "floor.low" : "floor.high"), out: Mesh[] = [], aside = c.arr("seat.across") as Vec2[], sides = (n: number) => (n ? [n] : [1, -1]);
  const cushion = c.arr("seat.cushion") as Vec2[], back = c.arr("seat.back") as Vec2[], head = c.arr("seat.head") as Vec2[], narrow = c.p("seat.head_in"), ends = aside.flat(), both: Vec2 = [Math.min(...ends), Math.max(...ends)], [f0, f1, y0, y1, high] = c.arr("seat.foot") as [number, number, number, number, number];
  for (const [side, first, step, rows, way] of ofCar(c, "seat.rows", car) as [number, number, number, number, number][]) for (let r = 0; r < rows; r++) {
    const s = first + r * step, x = mid - s, z = floor(s - way * f1), put = (o: Vec2[]) => o.map(([p, q]): Vec2 => [x + way * p, z + q]);
    for (const one of sides(side)) {
      const turn = (m: Mesh) => (one > 0 ? m : k.mirrorY(m)), [p, q] = [x + way * f0, x + way * f1].sort((u, v) => u - v) as Vec2;
      out.push(turn(wide(k, put(cushion), ...both))); for (const [from, to] of aside) out.push(turn(wide(k, put(back), from, to)), turn(wide(k, put(head), from + narrow, to - narrow)));
      out.push(turn(block(k, [p, q, y0, y1, z, z + high])));
    }
  }
  const [step, width] = c.arr("seat.fold_wide") as Vec2;
  for (const [side, first, n] of ofCar(c, "seat.folding", car) as [number, number, number][]) for (let i = 0; i < n; i++) for (const one of sides(side)) {
    const s = first + i * step, z = floor(s); for (const [p, q, low, top] of c.arr("seat.fold") as [number, number, number, number][]) { const m = block(k, [mid - s - width, mid - s, p, q, z + low, z + top]); out.push(one > 0 ? m : k.mirrorY(m)); }
  }
  return k.part(stuff, ...out);
}
export const components: GroupModule["components"] = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`C_car_${n}_seats`, (c: Ctx) => seats(c, n, n === 5 ? "seat_brown" : "seat_blue")]));
