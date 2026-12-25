// The roof on six columns, the two islands between the passages, and the lamps under it.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { block, spaced } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_roof(c) {
    const k = c.kit, [x, y] = c.arr("roof.half") as Vec2, [low, high] = c.arr("roof.levels") as Vec2, [t, lip, rise] = c.arr("roof.fascia") as Vec3, seam = c.p("roof.seam"), g = seam / 2, [nx, ny] = c.arr("roof.panels") as Vec2, [sx, sy] = c.arr("roof.soffit") as Vec2, inner = low + lip;
    const xs = spaced(-x, x, nx + 1), ys = spaced(-y + t, y - t, ny + 1), sides = [-1, 1].flatMap((s) => [...xs.slice(1).map((b, i) => block(k, [xs[i]! + (i ? g : 0), b - (i === nx - 1 ? 0 : g), s > 0 ? y - t : -y, s > 0 ? y : t - y, low, high])), ...ys.slice(1).map((b, i) => block(k, [s > 0 ? x - t : -x, s > 0 ? x : t - x, ys[i]! + g, b - g, low, high]))]);
    // the ceiling: long boards under the frame, with dark joints between them
    const bx = spaced(-x + t, x - t, sx + 1), by = spaced(-y + t, y - t, sy + 1), boards = by.slice(1).flatMap((b, j) => bx.slice(1).map((d, i) => block(k, [bx[i]! + g, d - g, by[j]! + g, b - g, inner, inner + t])));
    return [k.part("paint", ...sides), k.part("roof_dark", block(k, [t - x, x - t, t - y, y - t, inner + t, high - rise])), k.part("wall_grey", ...boards)];
  },
  C_columns(c) {
    const k = c.kit, [w, plate, thick] = c.arr("columns.size") as Vec3, top = (c.arr("roof.levels") as Vec2)[0] + (c.arr("roof.fascia") as Vec3)[1], [bandLow, bandHigh, proud] = c.arr("columns.band") as Vec3, at = c.arr("columns.at") as number[][];
    return [k.part("zinc_grey", ...at.flatMap(([x, y, z]) => [block(k, [x! - plate / 2, x! + plate / 2, y! - plate / 2, y! + plate / 2, z!, z! + thick]), block(k, [x! - w / 2, x! + w / 2, y! - w / 2, y! + w / 2, z! + thick, top], c.p("columns.edge"))])),
      k.part("signal_yellow", ...at.map(([x, y]) => block(k, [x! - w / 2 - proud, x! + w / 2 + proud, y! - w / 2 - proud, y! + w / 2 + proud, bandLow, bandHigh])))];
  },
  C_islands(c) {
    const k = c.kit, [long, wide, high] = c.arr("islands.size") as Vec3, [rim, up] = c.arr("islands.rim") as Vec2, n = c.p("islands.corners"), oval = (l: number, w: number) => k.obroundOutline(l, w, n);
    return [k.part("concrete", ...(c.arr("islands.at") as number[]).map((y) => k.translate(k.extrude(oval(long, wide), high - up), [0, y, 0]))), k.part("deck_paving", ...(c.arr("islands.at") as number[]).map((y) => k.translate(k.extrude(oval(long - 2 * rim, wide - 2 * rim), up), [0, y, high - up])))];
  },
  C_island_posts(c) {
    const k = c.kit, [r, h] = c.arr("islands.post") as Vec2, [x, aside] = c.arr("islands.post_at") as Vec2, z = (c.arr("islands.size") as Vec3)[2], n = c.p("islands.corners") * 2, [low, high, proud] = c.arr("islands.post_band") as Vec3, at = (c.arr("islands.at") as number[]).flatMap((y) => [-1, 1].flatMap((s) => [-1, 1].map((t): Vec3 => [s * x, y + t * aside, z])));
    return [k.part("signal_yellow", ...at.map((p) => k.translate(k.cylinder(r, h, { segments: n }), p))), k.part("roof_dark", ...at.map((p) => k.translate(k.cylinder(r + proud, high - low, { segments: n }), [p[0], p[1], p[2] + low])))];
  },
  C_ceiling_lamps(c) {
    const k = c.kit, [l, w, h] = c.arr("lamps.size") as Vec3, low = (c.arr("roof.levels") as Vec2)[0] + (c.arr("roof.fascia") as Vec3)[1];
    return k.part("lamp_clear", ...(c.arr("lamps.rows") as number[]).flatMap((y) => (c.arr("lamps.along") as number[]).map((x) => block(k, [x - l / 2, x + l / 2, y - w / 2, y + w / 2, low - h, low]))));
  },
};
