// A van's front seat: cushion and backrest with side bolsters, headrest on two posts, armrest, steel box with rails.
// Drawn in the seat's own frame: x forward from its middle, y to the driver's left, z up from the cab's floor. The other seat is at -y.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { softBox, softRect } from "../../../../generator/panels.ts";
import { across, soften } from "./cab-room.ts";

type Place = (s: number, y: number, h: number) => Vec3;
/** A padded body: rows along it [along, half width, underside, top, how deep it dishes between the bolsters], each the same section. */
const pad = (c: Ctx, rows: number[][], at: Place): Mesh => c.kit.loft(rows.map(([s, half, z0, z1, dish]) => {
  const right = (c.arr("cab.seat_section") as number[][]).map(([y, h, w]): Vec2 => [y * half, z0 + (z1 - z0) * h - dish * w]);
  return [...right, ...right.slice(1).reverse().map(([y, z]): Vec2 => [-y, z])].map(([y, z]) => at(s, y, z));
}), { crease: c.p("cab.soft_crease") });
/** The darker cloth in the middle of a pad, between the bolsters: a strip on its upper side, over the rows that are not its rounded ends. */
const middle = (c: Ctx, rows: number[][], at: Place): Mesh => { const wide = c.p("cab.seat_middle"), [from, to] = c.arr("cab.seat_middle_rows") as Vec2, t = c.p("cab.edge") / 2; return c.kit.loft(rows.slice(from, -to).map(([s, half, , z, dish]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([y, h]) => at(s, y * wide * half, z - dish + h * t))), { crease: c.p("cab.soft_crease") }); };

export function cabSeat(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("cab.edge"), tilt = c.p("cab.seat_tilt"), lean = c.p("cab.seat_recline"), [cx, cz] = c.arr("cab.seat_cushion_at") as Vec2, [bx, bz] = c.arr("cab.seat_back_at") as Vec2;
  const seat: Place = (s, y, h) => [cx + s * Math.cos(tilt) - h * Math.sin(tilt), y, cz + s * Math.sin(tilt) + h * Math.cos(tilt)], cushion = pad(c, c.arr("cab.seat_cushion"), seat);
  const back: Place = (s, y, h) => [bx - s * Math.sin(lean) + h * Math.cos(lean), y, bz + s * Math.cos(lean) + h * Math.sin(lean)], rest = pad(c, c.arr("cab.seat_back"), back);
  const [hl, hw, hh, hr, hs, hd] = c.arr("cab.headrest") as number[], head = k.translate(k.rotate(softBox(hl, hw, hh, hr), [0, 1, 0], -lean), back(hs, 0, hd));
  const [pr, py, p0] = c.arr("cab.headrest_posts") as Vec3, posts = [py, -py].map((y) => k.tubePath([back(p0, y, hd), back(hs + hh / 2, y, hd)], pr, { segments: 8 }));
  const [al, aw, ah, ar, ax, ay, az] = c.arr("cab.armrest") as number[], arm = k.translate(softBox(al, aw, ah, ar, 2), [ax, -ay, az]);
  const [boxX0, boxX1, boxY, boxR, boxH] = c.arr("cab.seat_box") as number[], box = k.extrude(softRect(boxX0, -boxY, boxX1, boxY, boxR, 1), boxH, { bevel: edge });
  const [rl, rw, rh, ry] = c.arr("cab.seat_rails") as number[], rails = [ry, -ry].map((y) => k.translate(k.box(rl, rw, rh, { bevel: edge }), [cx, y, boxH]));
  const [vy, vt] = c.arr("cab.seat_side") as Vec2, cover = soften(c.arr("cab.seat_side_outline"), 2), side = across(cover, -vy - vt, -vy);
  const [uw, ut, ux, uy, uz, ul] = c.arr("cab.buckle") as number[], buckle = k.translate(k.rotate(k.box(uw, ut, ul, { bevel: edge }), [0, 1, 0], -tilt), [ux, -uy, uz]);
  return [k.part("cab_dark", cushion, rest, head, arm), k.part("plastic_black", middle(c, c.arr("cab.seat_cushion"), seat), middle(c, c.arr("cab.seat_back"), back), box, side, ...rails, ...posts, buckle)];
}
