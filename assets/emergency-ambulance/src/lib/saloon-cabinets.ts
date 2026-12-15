// The furniture. Left, from the rear doors forward: oxygen cupboard, worktop with cabinets above and below it and the wall the devices
// hang on, tall cupboard. Right: the locker for the carrying aids, open to the rear, and the rack by the side
// door, open to the door. Drawn on the left and turned over for the right. Sizes: [cabinets] in params/saloon.toml; places: layout.toml.
import type { Ctx } from "../../../../generator/assemble.ts";
import { mirrorY, place, type Mesh, type Part } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { softBox, softRect } from "../../../../generator/panels.ts";
import { block, board, leaf, shutter, strip, tube, type Span, type Stand } from "./saloon-joinery.ts";
import { room } from "./saloon-room.ts";

export function cabinets(c: Ctx): Part[] {
  const r = room(c), p = (key: string) => c.p("cabinets." + key), a = (key: string) => c.arr("cabinets." + key) as number[], plan = (key: string) => c.arr("layout." + key) as number[], spans = (key: string) => c.arr("layout." + key) as Span[];
  const t = p("board"), b = p("bevel"), scribe = p("scribe"), step = p("rear_step"), [, F, base, work, under, top] = plan("furniture") as [number, number, number, number, number, number], [A, B, C] = spans("left_sections") as [Span, Span, Span], [R, S] = spans("right_sections") as [Span, Span], [hx, hy, hz] = r.housing, lid = top + t;
  const white: Mesh[] = [], grey: Mesh[] = [], blue: Mesh[] = [];
  const bends = (z0: number, z1: number) => [z0, ...a("follow").filter((z) => z > z0 && z < z1), z1], back = (x: number, z: number) => r.wall(x, z) - scribe, rear = (x: number, z: number) => Math.max(x, r.rear(z) + step);
  /** A standing panel across the vehicle, from y to the wall: cut to the wall and round the wheel housing. */
  const cross = ([x0, x1]: Span, y: number, [z0, z1]: Span): Mesh => {
    const wheel = z0 < hz && x0 < hx && x1 > -hx, edge = (z: number): Vec2 => [Math.min(back(x0, z), back(x1, z)), z], line = bends(z0, z1);
    return board("x", [[y, z0], ...(wheel ? [[hy, z0], [hy, hz], edge(hz), ...line.filter((z) => z > hz).map(edge)] as Vec2[] : line.map(edge)), [y, z1]], [x0, x1], b);
  };
  /** A standing panel along the vehicle between two distances from the middle; its rear edge follows the rear doors. */
  const along = ([x0, x1]: Span, y: Span, [z0, z1]: Span): Mesh => board("y", [...bends(z0, z1).map((z): Vec2 => [rear(x0, z), z]), [x1, z1], [x1, z0]].reverse() as Vec2[], y, b);
  /** A lying panel from y to the wall, its top at z, cut round the wheel housing. */
  const shelf = ([x, x1]: Span, y: number, z: number): Mesh => {
    const x0 = rear(x, z), wheel = z - t < hz && x0 < hx && x1 > -hx, deep = Math.min(back(x0, z), back(x1, z), back(x0, z - t));
    return board("z", [[x0, y], [x1, y], ...(wheel ? [[x1, hy], [-hx, hy], [-hx, deep]] : [[x1, deep]]) as Vec2[], [x0, deep]], [z - t, z], b);
  };
  const [lw, lh, lt, dent] = a("latch") as [number, number, number, number], gap = p("gap"), corner = p("front_corner");
  /** A door or a drawer front on the aisle side: along x, up z, its face at y; the latch's middle as a part of its length and down from its top. */
  const front = ([x0, x1]: Span, [z0, z1]: Span, y: number, [part, down]: Vec2) => { grey.push(leaf(x1 - x0 - gap, z1 - z0 - gap, t, corner, b, (u, v, d) => [x0 + gap / 2 + u, y - d, z0 + gap / 2 + v], undefined, 1)); blue.push(latch((u, v, d) => [x0 + (x1 - x0) * part + u, y - d, z1 - down + v])); };
  const latch = (at: Stand) => leaf(lw, lh, lt, lh / 4, b / 2, (u, v, d) => at(u - lw / 2, v - lh / 2, lt + d), [lw / 2, lh / 2, lw - lh / 2, lh / 2, dent], 2);
  /** A rounded edge on a panel's rear end. */
  const [ew, er] = a("edge") as Vec2, capped = (x: number, [y0, y1]: Span, [z0, z1]: Span) => white.push(board("y", [...bends(z0, z1).map((z): Vec2 => [rear(x, z) - er, z]), ...bends(z0, z1).reverse().map((z): Vec2 => [rear(x, z) + ew, z])].reverse() as Vec2[], [y0 - er, y1], er));

  // ---- left: the cupboard of the large cylinders, open to the rear
  const [, , bottle, , , bottleHigh] = plan("oxygen_supply") as number[], boxed = bottle! + bottleHigh! + t;
  white.push(along(A, [F - t, F], [r.floor, lid]), cross([A[1] - t, A[1]], F, [r.floor, lid]), shelf(A, F, bottle!), shelf(A, F, boxed), shelf(A, F, lid), block([A[0], A[0] + t], [F, r.wall(0, r.floor) - scribe], [r.floor, bottle! - t]));
  capped(A[0], [F - t, F], [r.floor, lid]);
  /** A rounded edge along a shelf that is open to the rear. */
  const ledge = (x0: number, y: number, z: number, low = z) => { const x = rear(x0, z); white.push(strip("y", [x - er, x + er], [low - t - er / 2, z], [y, Math.min(back(x - er, low - t), back(x - er, z)) - er], er / 2)); };
  ledge(A[0], F, bottle! + p("lip"), bottle!);
  const hatch = (y: number, [z0, z1]: Span, x: number) => { const m = z1 - gap, outline: Vec2[] = [[y + gap, z0 + gap], ...bends(z0 + gap, m).map((z): Vec2 => [back(x, z) - gap, z]), [y + gap, m]]; grey.push(board("x", outline, [x, x + t], b)); blue.push(latch((u, v, d) => [x - d, (y + back(x, m)) / 2 + u, m - lh + v])); };
  hatch(F, [boxed, top], rear(A[0], top));

  // ---- left: worktop, what is under it and over it
  const bays = a("bays"), [wy, wt] = a("wall") as Vec2, [wh, nose] = a("worktop") as Vec2, body = F + t + b, foot = F + p("plinth"), face = (z: number) => Math.min(wy, back(B[0], z) - wt, back(B[1], z) - wt);
  white.push(block([B[0], C[1]], [foot, foot + t], [r.floor, base]), block([B[0], B[1]], [body, body + t], [base, work - wh]), block([B[0], B[1]], [F, foot + t], [base - t, base], b), cross([C[0], C[0] + t], body, [base, top]), board("x", [...bends(work - wh, under + t).map((z): Vec2 => [face(z), z]).reverse(), ...bends(work - wh, under + t).map((z): Vec2 => [face(z) + wt, z])], B));
  grey.push(board("x", softRect(F, work - wh, wy, work, 0), B)); blue.push(strip("x", [F - nose, F], [work - wh, work], B, nose / 2));
  for (const [i, z0, z1, u, v] of c.arr("cabinets.fronts") as number[][]) front([bays[i!]!, bays[i! + 1]!], [z0! < 0 ? base : z0!, z1! < 0 ? work - wh : z1!], F, [u!, v!]);
  const [rz0, rz1, rh, rd, slot] = a("rails") as [number, number, number, number, number];
  for (const z of [rz0, rz1]) { const y = wy - rd, deep = face(z + rh / 2) + b; grey.push(board("x", [[y, z - rh / 2], [deep, z - rh / 2], [deep, z + rh / 2], [y, z + rh / 2], [y, z + slot / 2], [y + rd / 2, z + slot], [y + rd / 2, z - slot], [y, z - slot / 2]] as Vec2[], B)); }
  const [sx, sz, sw, sd, sn] = a("sockets") as [number, number, number, number, number], plug: Stand = (u, v, d) => [u, face(sz) - sw / 8 - d, v];
  for (let i = 0; i < sn; i++) grey.push(leaf(sw, sw, sw / 8, sw / 8, b / 2, (u, v, d) => plug(sx + i * sw + u, sz + v, d), [sw / 2, sw / 2, sd, sd, sw / 10]));
  const [edge, stile, slats, groove, inset, bar] = a("shutters") as [number, number, number, number, number, number];
  white.push(shelf(B, F, under + t), shelf(B, F, lid), block([B[0], B[1]], [F, F + t], [under, edge], b), block([B[0], B[1]], [F, F + t], [top - stile, lid], b), ...bays.map((x, i) => cross([x - (i ? stile / 2 : 0), x + (i < bays.length - 1 ? stile / 2 : 0)], F, [edge, top])));
  bays.slice(1).forEach((x1, i) => {
    const x: Span = [bays[i]! + stile / 2, x1 - stile / 2]; grey.push(shutter(x, [edge, top - stile], F + inset, t / 2, slats, groove));
    blue.push(strip("x", [F - bar / 4, F + inset + groove], [edge, edge + bar], x, bar / 5));
  });
  blue.push(strip("x", [F - er, F + t], [under - er, under + p("band")], B, er));

  // ---- left: the tall cupboard by the partition; its doors lie on its sides
  white.push(cross([C[1] - t, C[1]], body, [base, top]), shelf(C, F, base), shelf(C, F, lid), block([C[0], C[1]], [body, body + t], [base, top]));
  const doors = a("tall_doors"); doors.slice(1).forEach((z, i) => front(C, [doors[i]!, z], F, a(i ? "tall_pull_high" : "tall_pull") as Vec2));

  // ---- right: the locker for what is carried, open to the rear. The divider ends at the lowest shelf: with the scoop stretcher out, what
  // lies on the shelves moves toward the middle first and then out, because the rear opening narrows upward
  const right = { white: [] as Mesh[], grey: [] as Mesh[], blue: [] as Mesh[] }, scoop = plan("scoop_stretcher"), chair = plan("carrying_chair"), inner = -scoop[1]! - scoop[4]! / 2, thin = p("divider_gap"), wallA: Span = [-scoop[1]! + scoop[4]! / 2 + thin, -chair[1]! - chair[4]! / 2 - thin], shelves = [chair[2]!, plan("vacuum_mattress")[2]!, plan("splint_bag")[2]!];
  const seams = [0, 1, 2, 3].map((i) => R[0] + ((R[1] - R[0]) * i) / 3), side = inner - t;
  right.white.push(...seams.slice(1).map((x, i) => along([seams[i]!, x], [side, inner], [r.floor, lid])), along([R[0], R[1] - t], wallA, [scoop[2]!, chair[2]!]), cross([R[1] - t, R[1]], inner, [r.floor, lid]), shelf(R, inner, scoop[2]!), shelf(R, inner, lid), ...shelves.map((z) => shelf([R[0], R[1] - t], wallA[1], z)), block([R[0], R[0] + t], [inner, r.wall(0, r.floor) - scribe], [r.floor, scoop[2]! - t]));
  const leftWhite = white.length, leftGrey = grey.length, leftBlue = blue.length; capped(R[0], [inner - t, inner], [r.floor, lid]); hatch(wallA[1], [scoop[2]!, chair[2]! - t], R[0]);
  for (const x of seams.slice(1, 3)) white.push(strip("z", [x - ew / 2, x + ew / 2], [side - b, side + b], [r.floor, lid], b / 2));
  white.push(strip("z", [R[1] - ew, R[1] + er], [side - er, side + ew], [r.floor, lid], er));
  ledge(R[0], inner, scoop[2]!); for (const z of shelves) ledge(R[0], wallA[1], z);
  const [gx, gy, g0, g1, gr] = a("grip") as [number, number, number, number, number]; blue.push(tube([[gx, inner - t, g0], [gx, gy + gr, g0], [gx, gy, g0 + gr], [gx, gy, g1 - gr], [gx, gy + gr, g1], [gx, inner - t, g1]], gr, 10));

  // ---- right: the rack by the side door
  const pack = plan("emergency_backpack"), [pw, lip] = a("posts") as Vec2, y0 = -pack[1]! - pack[4]! / 2, y1 = -pack[1]! + pack[4]! / 2, high = p("rack_top"), levels = [...plan("rack_shelves"), high], post0 = pack[0]! - pack[3]! / 2 - b - pw, [sw2, st2, part] = a("strap") as Vec3, outer = (z: number) => Math.min(y1, r.wall(r.front, z));
  right.white.push(...levels.map((z) => board("z", [[S[0], y0], [r.front, y0], [r.front, outer(z)], [S[0], outer(z)]], [z - t, z], b)), block([S[0], r.front], [y0 - t, y0], [r.floor, high], b), ...levels.slice(0, -1).map((z) => block([post0, post0 + t], [y0, outer(z + lip)], [z - t, z + lip], b)));
  for (const z of levels) white.push(strip("x", [outer(z), outer(z) + er], [z - t, z], [S[0], r.front - pw], er / 3), ...(z === high ? [strip("y", [post0, S[0]], [z - t, z], [y0, outer(z)], er / 3)] : []));
  levels.slice(1).forEach((top, i) => { const z = levels[i]! + (top - levels[i]!) * part, y = (y0 + outer(z)) / 2; right.blue.push(block([post0 - st2, post0], [y0 - t, outer(z) + pw], [z - sw2 / 2, z + sw2 / 2]), place(softBox(sw2, sw2 + sw2 / 2, sw2 / 2, b, 1), [post0 - sw2 / 4, y, z], [0, Math.PI / 2, 0])); });
  for (const x of [post0, r.front - pw]) { const line = bends(r.floor, high); white.push(board("x", [...line.map((z): Vec2 => [outer(z), z]), ...line.reverse().map((z): Vec2 => [outer(z) + pw, z])].reverse() as Vec2[], [x, x + pw], er / 2)); }
  right.white.push(...white.splice(leftWhite)); right.grey = grey.splice(leftGrey); right.blue.push(...blue.splice(leftBlue));

  // ---- over both sides a panel closes the gap up to the ceiling
  const fill = ([x0, x1]: Span, y: number) => block([rear(x0, r.ceiling(0, y)), x1], [y, y + t], [lid, r.ceiling(0, y) - scribe], b), set = F + p("set_back");
  const end = r.section(rear(A[0], lid), [lid]).filter(([, y]) => y > set).map(([, y, z]): Vec2 => [Math.max(set, y - scribe), z - scribe]), x2 = r.rear(r.ceiling(0, set)) + step, close = () => board("x", [[set, lid], [end[0]![0], lid], ...end.slice(1), [set, end.at(-1)![1]]], [x2, x2 + t]);
  white.push(fill([A[0], C[1]], set), close()); right.white.push(fill(R, set), close());

  const k = c.kit; return [k.part("lining_white", ...white, ...right.white.map(mirrorY)), k.part("front_grey", ...grey, ...right.grey.map(mirrorY)), k.part("seat_blue", ...blue, ...right.blue.map(mirrorY))];
}
