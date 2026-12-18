// The dashboard from side to side with what is set into it: instruments under a hood, air vents, the middle block with the gear selector,
// the strip of switches for blue lights and siren, the glove box, a tray for documents; the steering column. The steering wheel is a part of its own.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { drawnIn, frame, panel, ribbon, softRect, type Surface } from "../../../../generator/panels.ts";
import { plane, rect, soften, type CabRoom } from "./cab-room.ts";

const ball = (r: number, n: number, a = 0, b = 0): Vec2[] => Array.from({ length: n }, (_, i) => [a + r * Math.cos((2 * Math.PI * i) / n), b + r * Math.sin((2 * Math.PI * i) / n)]);

/** The same section at every place across, its ends against the sides, its front edge along the windscreen. */
function body(c: Ctx, r: CabRoom): Mesh {
  const [, bulk] = c.arr("layout.dashboard") as Vec2, [under, thick] = c.arr("cab.dash_under") as Vec2, round = c.arr("cab.dash_round") as number[], right = c.arr("cab.dash_places") as number[], side = c.p("cab.dash_side"), half = (x: number, z: number) => r.half(x, z) - side;
  return c.kit.loft([...right.slice(1).reverse().map((f) => -f), ...right].map((f) => {
    const y = f * half(r.x0, r.high), fore = r.fore(y), [x] = r.front(y, r.high, 0);
    const line = soften([[r.front(y, r.low, 0)[0], r.low, round[0]], [x, r.high, round[1]], [x + r.lipBack, r.lip, round[2]], [fore, r.foreZ, round[3]], [fore, r.foreZ - thick, 0], [bulk, under, 0], [bulk, r.low, 0]], 3);
    return line.map(([px, z]): Vec3 => [px, f * Math.min(half(px, z), half(r.x0, r.high)), z]);
  }), { crease: c.p("cab.soft_crease") });
}

export function dashboard(c: Ctx, r: CabRoom): Part[] {
  const k = c.kit, edge = c.p("cab.edge"), soft = c.p("cab.soft_crease"), [wx, wy, wz] = c.arr("layout.steering_wheel") as Vec3, main: Mesh[] = [body(c, r)], dark: Mesh[] = [];
  // air vents: a rim, a dark bottom, slats that slope down to the crew. All lie on the flat face through the vent's two ends, which the
  // bowed dashboard follows to a millimetre or two there; rim and bottom reach into the dashboard, the slats stay inside the rim
  const [rim, out, blades, thick, wide] = c.arr("cab.vent") as number[], fall = Math.tan(c.p("cab.vent_tilt"));
  for (const v of c.arr("cab.vents") as number[][]) {
    const [y, z, w, h] = v, a = rect(v, 2), step = (h - 2 * rim) / blades, front = out - edge / 2;
    const flat: Surface = (b, e, d) => { const p = r.front(y - w / 2, e, d), q = r.front(y + w / 2, e, d); return [p[0] + ((q[0] - p[0]) * (b - y + w / 2)) / w, b, e]; };
    main.push(frame(a, drawnIn(a, rim), flat, -2 * edge, out)); dark.push(panel(drawnIn(a, rim / 2), flat, -2 * edge, edge / 2));
    for (let i = 0; i < blades; i++) main.push(panel(rect([y, z - h / 2 + rim + (i + 0.5) * step, w - 2 * rim, thick, 0]), (b, e, d) => flat(b, e + (front - d) * fall, d), front - wide, front));
  }
  // instruments at the bottom of a hood with a long upper edge
  const [hx, hz, hw, hh, hr, wall] = c.arr("cab.hood") as number[], [deep, sunk, brow] = c.arr("cab.hood_depth") as Vec3, I = plane([hx, wy, hz], c.p("cab.hood_tilt")), ring = rect([0, 0, hw, hh, hr], 4), hole = drawnIn(ring, wall), lip = (o: Vec2[], back: number) => o.map(([a, b]) => I.at(a, b, brow * (b / hh + 0.5) ** 2 - back));
  main.push(k.loft([ring.map(([a, b]) => I.at(a, b, -deep)), lip(ring, edge), lip(drawnIn(ring, edge), 0), lip(drawnIn(ring, wall - edge), 0), lip(hole, edge), hole.map(([a, b]) => I.at(a, b, -sunk))], { crease: soft }));
  dark.push(panel(hole, I.at, -sunk, edge - sunk));
  for (const [i, [a, b, q]] of (c.arr("cab.dials") as number[][]).entries()) {
    const dw = c.p("cab.dial_ring"), dn = c.p("cab.dial_pieces"), turn = c.arr("cab.dial_hands")[i], o = ball(q, dn, a, b); main.push(frame(o, drawnIn(o, dw), I.at, edge - sunk, 2 * edge - sunk), ribbon([[a, b], [a + (q - 2 * dw) * Math.cos(turn), b + (q - 2 * dw) * Math.sin(turn)]], dw, I.at, edge - sunk, 2 * edge - sunk));
  }
  const [gw, gh, gr] = c.arr("cab.dial_screen") as Vec3; main.push(panel(rect([0, 0, gw, gh, gr]), I.at, edge - sunk, 2 * edge - sunk));
  // the middle block and the gear selector on its slope
  const block = c.arr("cab.block") as number[][], [, bulk] = c.arr("layout.dashboard") as Vec2; main.push(k.loft(block.map(([z, x, y, q]) => softRect(x, -y, bulk, y, [q, 0, 0, q], 3).map(([a, b]): Vec3 => [a, b, z])), { crease: soft }));
  const [ga, gz, gateW, gateH, lever, leverR, knobR] = c.arr("cab.gear") as number[], row = block.findIndex(([z]) => z > gz), t = (gz - block[row - 1][0]) / (block[row][0] - block[row - 1][0]), G = plane([block[row - 1][1] + (block[row][1] - block[row - 1][1]) * t, ga, gz], Math.atan2(block[row][1] - block[row - 1][1], block[row][0] - block[row - 1][0]));
  dark.push(panel(rect([0, 0, gateW, gateH, gateW / 4]), G.at, -edge, edge, { bevel: edge / 2 }), G.mesh(k.revolve((c.arr("cab.gear_profile") as Vec2[]).map(([q, d]): Vec2 => [q * (d > 0.5 ? knobR : leverR), d * lever]), { segments: 8, crease: soft })));
  // switches: a black strip with keys; below it the knobs for heat and fan
  const [sz, sh, pitch, keyW, keyH] = c.arr("cab.switches") as number[], keys = c.p("cab.switch_count"), S = plane(r.front(0, sz, 0), r.faceTilt); dark.push(panel(rect([0, 0, keys * pitch + sh / 4, sh, sh / 6]), S.at, -edge, edge, { bevel: edge / 2 }));
  for (let i = 0; i < keys; i++) main.push(panel(rect([(i - (keys - 1) / 2) * pitch, 0, keyW, keyH, 0]), S.at, 0, (5 / 2) * edge, { bevel: edge / 2 }));
  const [kz, kr, kd, kp] = c.arr("cab.knobs") as number[], K = plane(r.front(0, kz, 0), r.faceTilt); dark.push(panel(rect([0, 0, 3 * kp, 3 * kr, kr]), K.at, -edge, edge / 2, { bevel: edge / 2 }));
  for (const i of [-1, 0, 1]) { main.push(K.mesh(k.translate(k.cylinder(kr, kd, { segments: 12, bevel: edge }), [i * kp, 0, 0]))); }
  // the other side: lid of the glove box with its handle, a tray for documents on top
  const lid = c.arr("cab.glove_box") as number[], grip = c.arr("cab.glove_grip") as number[]; main.push(panel(rect(lid), r.front, -edge, 2 * edge, { bevel: edge })); dark.push(panel(rect(grip), r.front, 0, 3 * edge, { bevel: edge / 2 }));
  const tray = rect(c.arr("cab.dash_tray"), 1), [trayT, trayH] = c.arr("cab.dash_tray_rim") as Vec2; main.push(frame(tray, drawnIn(tray, trayT), r.top, -edge, trayH)); dark.push(panel(drawnIn(tray, trayT / 2), r.top, -edge, edge / 2));
  // along the windscreen the slot that blows air on it; over the glove box an open shelf
  const [slotW, slotY, back] = c.arr("cab.demister") as Vec3, slots = c.p("cab.demister_pieces"); dark.push(ribbon(Array.from({ length: slots + 1 }, (_, i): Vec2 => { const y = slotY * ((2 * i) / slots - 1); return [r.fore(y) - back, y]; }), slotW, r.top, -edge, edge), panel(rect(c.arr("cab.dash_shelf")), r.front, -edge, edge / 2));
  // the steering column's cover and its two stalks, behind the plane in which the steering wheel turns
  const W = plane([wx, wy, wz], Math.PI / 2 - c.p("cab.wheel_lean"));
  main.push(k.loft((c.arr("cab.column") as number[][]).map(([d, w, h, b]) => rect([0, b, w, h, w / 4]).map(([a, e]) => W.at(a, e, -d))), { crease: soft }));
  for (const line of c.arr("cab.stalks") as number[][][]) dark.push(k.tubePath(line.map(([a, b, d]) => W.at(a, b, -d)), line.map((p) => p[3]), { segments: 8 }));
  return [k.part("cab_dark", ...main), k.part("plastic_black", ...dark)];
}

/** The steering wheel: rim, hub and spokes lie in one plane, here level and looking up, so that it turns about z; up to the one who steers is x. */
export function steeringWheel(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("cab.edge"), W = plane([0, 0, 0], Math.PI / 2), [R, q, dip] = c.arr("cab.wheel") as Vec3, hub = soften(c.arr("cab.wheel_hub"), 3), dome: typeof W.at = (a, b, d) => W.at(a, b, d * (1 - ((a * a + b * b) / R / R)) - dip);
  const [sw, st] = c.arr("cab.wheel_spoke") as Vec2, slope: typeof W.at = (a, b, d) => W.at(a, b, d - dip * (1 - Math.hypot(a, b) / R));
  // each spoke an oval bar from the hub into the rim, its ends hidden in both
  const spokes = (c.arr("cab.wheel_spokes") as Vec2[][]).map(([p, e]) => { const l = Math.hypot(e[0] - p[0], e[1] - p[1]), s: Vec2 = [((p[1] - e[1]) / l) * (sw / 2), ((e[0] - p[0]) / l) * (sw / 2)]; return k.loft([p, e].map(([a, b]) => ball(1, 8).map(([u, v]): Vec3 => slope(a + s[0] * u, b + s[1] * u, st * v))), { crease: 60 }); });
  return [k.part("cab_dark", ...spokes), k.part("plastic_black", W.mesh(k.revolve([...ball(q, 8), [q, 0] as Vec2].map(([a, d]): Vec2 => [R + a, d]), { segments: 28, crease: 90 })), panel(hub, dome, -dip, dip / 2, { bevel: edge }))];
}
