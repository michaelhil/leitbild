// How the tubes are wound: each a flat spiral from a feed pipe inwards, every eighth one from the same pipe. No size is written here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Vec3 } from "../../../../generator/math.ts";
import { TAU, polar } from "../../../../generator/skin.ts";

export function winding(c: Ctx) {
  const outer = c.p("tubes.outer"), step = c.p("tubes.spacing"), turns = c.p("tubes.turns"), top = c.p("tubes.top"), count = c.p("tubes.count"), at = c.arr("tubes.group_at") as number[], bend = c.p("tubes.bend"), inner = outer - turns * step;
  const radius = (turn: number) => outer - step * turn, height = (i: number) => top - i * step, start = (i: number) => at[i % at.length]!;
  /** Where a tube bends towards the collector: by this angle it turns, from its last place on the spiral. */
  const full = Math.acos(-bend / (inner - bend)), last = (i: number) => start(i) + turns * TAU;
  /** The place on the bend after turning by `q`, and at last the straight piece to the radius `r`. */
  const bent = (i: number, q: number): Vec3 => { const a = last(i), out = inner - bend + bend * Math.cos(q), along = bend * Math.sin(q); return [out * Math.cos(a) - along * Math.sin(a), out * Math.sin(a) + along * Math.cos(a), height(i)]; };
  const mouth = (i: number) => { const [x, y] = bent(i, full); return Math.atan2(y, x); };
  /** Share of a tube's length that lies before the place so many turns in. */
  const share = (turn: number) => (outer ** 2 - radius(turn) ** 2) / (outer ** 2 - inner ** 2);
  /** How many turns in a tube goes through the upright plane at this angle, for the first time. */
  const meets = (i: number, angle: number) => (((angle - start(i)) % TAU + TAU) % TAU) / TAU;
  return { count, turns, step, inner, radius, height, start, full, bent, mouth, share, meets, on: (i: number, turn: number): Vec3 => polar(radius(turn), start(i) + turn * TAU, height(i)) };
}
/** Which piece of a tube, counted from the feedwater, a place lies in; none beyond the last that is drawn. */
export const piece = (c: Ctx, share: number) => { const i = (c.arr("crust.lengths") as number[]).findIndex((end) => share < end); return i < 0 ? undefined : i; };
