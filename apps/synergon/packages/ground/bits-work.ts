// What every engine works out for ./bits.ts. It must not use a single function of the engine's own maths.
import { anchorAt, fromGrid, toGrid, wayToGrid } from "./anchor.ts";
import { lonLat, mercator, patches } from "./frame.ts";
import { Heights, tilesAt, type Area } from "./heights.ts";

export interface Asked { places: number[][]; areas: { area: Area; z: number; points: number[][] }[] }
/** How many numbers a place gives. */
export const A_PLACE = 10;
/** For every place its two Mercator metres, exactly and the fast way, and a scene's point near it on the way to the grid and back (every
 *  hundredth place is the anchor of the hundred; the points lie up to 10 km from it); then for every area its points' heights. */
export async function answers(asked: Asked, base: string): Promise<Float64Array> {
  const out: number[] = [], fast = patches(), g = new Heights(tilesAt(base));
  let anchor = anchorAt(15, 60);
  for (const [i, [e, n]] of asked.places.entries()) {
    if (i % 100 === 0) anchor = anchorAt(...lonLat(...mercator(e!, n!)));
    const x = e! % 1000 * 10, y = n! % 1000 * 10, g = toGrid(anchor, x, y); out.push(...mercator(e!, n!), ...fast(e!, n!), ...g, ...fromGrid(anchor, g[0], g[1]), ...wayToGrid(anchor, x, y, 20, -7));
  }
  for (const a of asked.areas) { const at = await g.over(a.area, a.z); for (const [e, n] of a.points) out.push(at(e!, n!)); }
  return new Float64Array(out);
}
