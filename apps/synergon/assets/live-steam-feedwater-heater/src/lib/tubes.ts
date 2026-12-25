// Where the 504 tubes lie. Rows stand upright; each tube is a U in its row, water in below and out above. Metres; heights from the axis.
import type { Ctx } from "../../../../generator/assemble.ts";

export interface Row { y: number; radii: number[] }
/** The rows from the middle to one side, the middle one first: how far out, and the radius of each tube's bend, which is its height too. */
export function rows(c: Ctx): Row[] {
  const [up, out] = c.arr("tubes.rows") as [number, number], first = c.p("tubes.nearest"), far = c.p("tubes.farthest");
  return Array.from({ length: Math.floor(far / out) + 1 }, (_, n) => { const y = n * out, z = first + (n % 2) * up / 2, most = Math.sqrt(far * far - y * y); return { y, radii: Array.from({ length: Math.max(0, Math.floor((most - z) / up + 1e-6) + 1) }, (_, i) => z + i * up) }; }).filter((r) => r.radii.length);
}
/** All tubes, both sides. */
export const count = (all: Row[]) => all.reduce((n, r, i) => n + r.radii.length * (i ? 2 : 1), 0);
