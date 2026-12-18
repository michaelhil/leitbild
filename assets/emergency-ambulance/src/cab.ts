// The driver's cab: floor, seats, linings, pedals, shelves between the seats; the lining over it, which comes off as a whole. The dashboard,
// a seat and the terminal have files of their own.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lattice } from "../../../generator/lattice.ts";
import { dense, frame, panel, ribbon, softRect, type Surface } from "../../../generator/panels.ts";
import { across, cabRoom, matched, plane, rect, soften, type CabRoom } from "./lib/cab-room.ts";
import { dashboard, steeringWheel } from "./lib/cab-dash.ts";
import { cabSeat } from "./lib/cab-seat.ts";
import { terminal } from "./lib/cab-terminal.ts";

/** A straight piece of the lining behind a door, following the side (x from and to, z from and to), and its rim along the partition. */
function pillar(c: Ctx, side: Surface, key: string): Mesh[] { const [x0, x1, z0, z1] = c.arr(key) as number[], n = c.p("cab.pillar_pieces"), t = c.arr("cab.door_panel")[0], [rimX, rimT] = c.arr("cab.lining_rim") as Vec2; return [[x1 - x0, t], [rimX, rimT]].map(([wide, deep]) => lattice(1, n, (i, j, s) => side(x0 + i * wide, z0 + ((z1 - z0) * j) / n, s ? deep : 0))); }

/** Floor, rubber mats, the sloping board under the feet, the pedals. */
function footwell(c: Ctx, r: CabRoom): Part[] {
  const k = c.kit, edge = c.p("cab.edge"), F = c.p("layout.cab_floor"), [, wall] = c.arr("layout.partition") as Vec2, [, seatY] = c.arr("layout.cab_seat") as Vec2, [thick, narrowX, narrowY, toeX] = c.arr("cab.floor") as number[], [doorT] = c.arr("cab.door_panel") as Vec2;
  // the floor reaches under the linings of doors and sides, so that no sheet shows between them
  const Y = (x: number) => r.half(x, F) - doorT / 2, x0 = wall + edge, floor = k.translate(k.extrude([[x0, -Y(x0)], [narrowX, -Y(narrowX)], [narrowX, -narrowY], [toeX, -narrowY], [toeX, narrowY], [narrowX, narrowY], [narrowX, Y(narrowX)], [x0, Y(x0)]], thick, { bevelTop: edge / 2 }), [0, 0, F - thick]);
  const toe = across((c.arr("cab.toe_board") as Vec2[]).map(([x, z]) => [x, F + z]), -narrowY, narrowY), level = (x: number, y: number, d: number): Vec3 => [x, y, F + d];
  const mat = soften(c.arr("cab.mat"), 1);
  const mats = [1, -1].map((s) => panel(mat.map(([x, y]): Vec2 => [x, s * y]), level, 0, 2 * edge, { bevel: edge / 2 }));
  const pedals = (c.arr("cab.pedals") as number[][]).flatMap(([x, dy, z, w, h], i) => { const P = plane([x, seatY + dy, F + z], c.arr("cab.pedal_tilt")[i]), [armX, armZ, armR] = c.arr("cab.pedal_arm") as Vec3, pt = c.p("cab.pedal_pad"), pad = softRect(-w / 2, -h / 2, w / 2, h / 2, w / 5, 3); return [panel(pad, P.at, -pt, 0, { bevel: edge / 2 }), k.tubePath([[armX, seatY + dy, F + armZ], [armX, seatY + dy, F + z + h / 2], P.at(0, 0, -pt / 2)], armR, { segments: 8 })]; });
  return [k.part("plastic_black", floor, ...mats, ...pedals), k.part("cab_dark", toe)];
}

/** The inner side of the doors up to the windows, and the lower half of the pillars behind them. */
function doors(c: Ctx, r: CabRoom): Part[] {
  const k = c.kit, edge = c.p("cab.edge"), step = c.p("cab.lining_step"), [doorT, armT] = c.arr("cab.door_panel") as Vec2, dark: Mesh[] = [], main: Mesh[] = [];
  const [deep, wall, low, high] = c.arr("cab.door_pocket_depth") as number[], [pocketX, pocketL] = c.arr("cab.door_pocket") as Vec2;
  for (const s of [1, -1]) {
    const side = r.side(s), tub = (i: number, z: number) => softRect(pocketX - pocketL / 2 + i, doorT / 2 + i, pocketX + pocketL / 2 - i, deep - i, 2 * wall - i, 3).map(([x, d]) => side(x, z, d));
    main.push(panel(dense(soften(c.arr("cab.door_outline"), 2), step), side, 0, doorT, { bevel: edge }), ...pillar(c, side, "cab.pillar_low"), panel(dense(soften(c.arr("cab.kick_panel"), 2), step), side, 0, doorT - edge));
    main.push(panel(dense(rect(c.arr("cab.armrest_door")), step), side, doorT / 2, armT, { bevel: 2 * edge }), k.loft([tub(0, low), tub(0, high), tub(wall, high), tub(wall, low + wall)])); main.push(panel(rect(c.arr("cab.door_inlay")), side, doorT / 2, doorT + edge, { bevel: edge / 2 }));
    dark.push(panel(rect(c.arr("cab.door_handle_cup")), side, doorT / 2, doorT + edge / 2), panel(rect(c.arr("cab.door_handle")), side, doorT / 2, doorT + 3 * edge, { bevel: edge }));
  }
  return [k.part("cab_dark", ...main), k.part("plastic_black", ...dark)];
}

/** What lines the cab above the belt: one shell under the roof with the opening for the windscreen, frames round the door windows, the upper
 *  pillars, sun visors and a console with reading lamps. It comes off as a whole. */
function lining(c: Ctx, r: CabRoom): Part[] {
  const k = c.kit, edge = c.p("cab.edge"), step = c.p("cab.lining_step"), t = c.p("cab.upper_lining"), all: Mesh[] = [];
  const [roofX, postX] = c.arr("cab.roof_rows") as number[][], xs = [...roofX, ...postX], [across, corner] = c.arr("cab.roof_cells") as Vec2, [foot, over, shellT] = c.arr("cab.roof_shell") as Vec3, n = across + 2 * corner;
  all.push(lattice(xs.length - 1, n, (i, j, s) => {
    const [glass, end] = r.corner(xs[i], foot), m = Math.min(j, n - j), q = m <= corner ? end + ((glass - over - end) * m) / corner : (glass - over) * (1 - (2 * (m - corner)) / across); const p = r.roof(xs[i], j <= n / 2 ? q : -q, s ? shellT : 0); return [Math.max(p[0], xs[0]), p[1], p[2]];
  }, { open: (i, j) => i >= roofX.length - 1 && j >= corner && j < n - corner, crease: c.p("cab.soft_crease") }));
  // along the partition a rim that closes the room between its edge and the sheet: across the roof and down both sides
  const [rimX, rimT] = c.arr("cab.lining_rim") as Vec2, end = r.corner(xs[0], foot)[1]; all.push(lattice(n, 1, (i, j, s) => { const m = Math.min(i, n - i), [glass] = r.corner(xs[0], foot), q = m <= corner ? end + ((glass - over - end) * m) / corner : (glass - over) * (1 - (2 * (m - corner)) / across), p = r.roof(xs[0] + j * rimX, i <= n / 2 ? q : -q, s ? rimT : 0); return [xs[0] + j * rimX, p[1], p[2]]; }, { crease: c.p("cab.soft_crease") }));
  for (const s of [1, -1]) {
    const side = r.side(s); all.push(...pillar(c, side, "cab.pillar_high")); (c.arr("body.cab_glass") as number[][][]).forEach((glass, i) => all.push(matched(soften(c.arr("cab.window_surround")[i], 1), soften(glass, 2), (o, hole) => frame(o, hole, side, 0, t))));
    const [vx, vy, vl, vw, vr] = c.arr("cab.visor") as number[], [v0, v1] = c.arr("cab.visor_depth") as Vec2, [lx, ly, lr] = c.arr("cab.reading_lamp") as Vec3, deep = c.p("cab.roof_console_depth"); all.push(panel(dense(rect([vx, s * vy, vl, vw, vr]), step), r.roof, v0, v1, { bevel: edge }), panel(rect([lx, s * ly, 2 * lr, 2 * lr, lr], 2), r.roof, deep / 2, deep + edge, { bevel: edge / 2 }));
  }
  all.push(panel(dense(rect(c.arr("cab.roof_console")), step), r.roof, shellT, c.p("cab.roof_console_depth"), { bevel: 2 * edge })); return [k.part("front_grey", ...all)];
}

/** Shelves between the seats with a tray for documents on top. */
function shelves(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("cab.edge"), F = c.p("layout.cab_floor"), [half, t] = c.arr("cab.shelf_unit") as Vec2, up = (o: number[][]) => o.map(([x, z]): Vec2 => [x, F + z]), side = up(soften(c.arr("cab.shelf_side"), 3)), [x0, x1, z0, h, q] = c.arr("cab.document_tray") as number[];
  const rim = (i: number, z: number) => softRect(x0 + i, -half + i, x1 - i, half - i, q - i, 3).map(([x, y]): Vec3 => [x, y, F + z]), boards = (c.arr("cab.shelf_boards") as number[][]).map(([a, b, z, d]) => across(up([[a, z], [b, z], [b, z + d], [a, z + d]]), -half, half));
  return [k.part("cab_dark", across(side, half - t, half), across(side, -half, t - half), ...boards, k.loft([rim(0, z0), rim(0, z0 + h), rim(t, z0 + h), rim(t, z0 + t / 2)]))];
}

export const components: GroupModule["components"] = {
  C_cab: (c) => {
    const k = c.kit, r = cabRoom(c), [sx, sy] = c.arr("layout.cab_seat") as Vec2, F = c.p("layout.cab_floor"), seat = cabSeat(c), right = k.mapParts(seat, (m) => k.translate(m, [sx, -sy, F]));
    return [...footwell(c, r), ...doors(c, r), ...shelves(c), ...dashboard(c, r), ...k.mapParts(right, k.mirrorY), ...right];
  },
  C_steering_wheel: steeringWheel,
  C_cab_lining: (c) => lining(c, cabRoom(c)),
  C_radio_terminal: (c) => { const [x, y, z] = c.arr("layout.radio_terminal") as number[]; return c.kit.mapParts(terminal(c, cabRoom(c)), (m) => c.kit.translate(m, [-x, -y, -z])); },
};
