// A roof without walls, as the map tells one (`roof`: over a platform, a filling station's pumps, a bus stop; `carport`): a slab on posts, so that what stands under it is seen and only its posts are in the way.
import type { Plan } from "./boxes.ts"; import type { P } from "./data.ts"; import { At, KIND, rgb, type Batch } from "./town.ts";
export const isOpen = (kind: string) => kind === "roof" || kind === "carport";
/** m over the ground: a carport; a small roof and a large one, both high enough for a person on a platform .8 m over the rails' ground. The map seldom tells it: ours. */
export const highOf = (kind: string, area: number) => kind === "carport" ? 2.5 : area < 40 ? 3.3 : 4.2;
/** m: how thick the slab is; a part slimmer than this stands on one row of posts along its middle; at most this far between two posts of a row. */ const THICK = .28, ONE_ROW = 5.5, BAY = 8;
/** m: a part of a roof made of several sets no post nearer than this to one of another part. */ const APART = 5;
type Shape = Pick<Plan, "at" | "turn" | "boxes">; const partsOf = (shape: Shape & { wings?: Shape[] }): Shape[] => [shape, ...shape.wings ?? []];
/** Where the posts stand under a whole roof, in the frame's metres: its largest parts first, as a bent roof is laid out in many. A carport has them at its sides, for the car. */
export function postsOf(shape: Shape & { wings?: Shape[] }, kind: string): P[] {
  const out: P[] = [], all = partsOf(shape).flatMap(({ at, turn, boxes }) => boxes.map((q) => ({ at, C: Math.cos(turn), S: Math.sin(turn), q }))), size = ({ q }: (typeof all)[number]) => (q.x1 - q.x0) * (q.z1 - q.z0);
  for (const { at, C, S, q: { x0, x1, z0, z1 } } of all.sort((a, b) => size(b) - size(a))) {
    const own: P[] = [];
    const lx = x1 - x0, lz = z1 - z0, along = lx >= lz, long = Math.max(lx, lz), slim = Math.min(lx, lz), end = Math.min(.8, long * .15), car = kind === "carport", in_ = car ? .15 : Math.min(1.6, slim * .14), rows = slim < ONE_ROW && !car ? [slim / 2] : [in_, slim - in_], n = Math.max(1, Math.ceil((long - 2 * end) / BAY));
    for (const r of rows) for (let k = 0; k <= n; k++) { const s = end + (long - 2 * end) * k / n, x = x0 + (along ? s : r), z = z0 + (along ? r : s); own.push([at[0] + x * C - z * S, at[1] + x * S + z * C]); }
    out.push(...own.filter((p) => out.every((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) >= APART)));
  }
  return out;
}
/** `top`: the height of the slab's upper side; `level` 0 far away: the slab alone. */
export function openRoof(b: Batch, shape: Shape & { wings?: Shape[] }, kind: string, top: number, ground: (x: number, z: number) => number, level: 0 | 1 | 2) {
  const slab = rgb("#b9bcba"), post = rgb(kind === "carport" ? "#5b4a3b" : "#6a6f72");
  for (const { at, turn, boxes } of partsOf(shape)) for (const q of boxes) b.box(new At(at[0], 0, at[1], turn), q.x0, top - THICK, q.z0, q.x1, top, q.z1, KIND.concrete, slab, "rlfbtu");
  if (level) for (const [x, z] of postsOf(shape, kind)) b.box(new At(x, ground(x, z) - .3, z, shape.turn), -.09, 0, -.09, .09, top - THICK - ground(x, z) + .3, .09, KIND.plain, post, "rlfb");
}
