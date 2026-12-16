// The centre frame: two plates with beams between them, the arms' hinges on both sides, the bracket of the pilot's camera, the load rails. And the skids.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { aim, bends, hex, pierced } from "../../../generator/skin.ts";
import { ahead, aside, both, lay, pair } from "./lib/plain.ts";

const BLACK = "frame_black", HAND = "hand_orange", BARE = "bare_alu";
type Four = [number, number, number, number];

/** The fixed half of the front left arm's hinge, round its pin: a plate against the shell, an ear over and one under the block that turns. */
function hinge(c: Ctx): Mesh[] {
  const k = c.kit, wall = (c.arr("arms.hinge") as Vec2)[1] - Math.max(...(c.arr("shell.tail") as Vec2[]).map((p) => p[1])), [long, thick, high] = c.arr("hinge.plate") as Vec3, [r, t] = c.arr("hinge.ear") as Vec2, [hr, hh] = c.arr("hinge.head") as Vec2;
  const open = (c.arr("arm.eye") as Vec2)[1] / 2, edge = c.p("fine.edge"), [steps, round] = c.arr("fine.corners") as Vec2, n = 2 * steps;
  const ear = k.extrude([[-r, -wall + thick], [r, -wall + thick], ...Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = (Math.PI * i) / n; return [r * Math.cos(a), r * Math.sin(a)]; })], t, { bevel: edge / 2 }), head = k.cylinder(hr, hh, { segments: round });
  return [k.translate(k.box(long, thick, high, { bevel: edge }), [0, -wall + thick / 2, -high / 2]), k.translate(ear, [0, 0, open]), k.translate(ear, [0, 0, -open - t]), k.translate(head, [0, 0, open + t]), k.translate(head, [0, 0, -open - t - hh])];
}

/** The heads of the four screws in a hinge plate, round the same pin. */
function heads(c: Ctx): Mesh[] {
  const k = c.kit, wall = (c.arr("arms.hinge") as Vec2)[1] - Math.max(...(c.arr("shell.tail") as Vec2[]).map((p) => p[1])), thick = (c.arr("hinge.plate") as Vec3)[1], [x, z] = c.arr("screws.hinge") as Vec2, head = hex(k, (c.arr("screws.head") as Vec2)[0], c.p("screws.flat"));
  return [-x, x].flatMap((a) => [-z, z].map((b) => aim(k, head, [a, thick - wall, b], [0, 1, 0])));
}

function frame(c: Ctx): Part[] {
  const k = c.kit, outline = both(c.arr("frame.outline") as Vec2[]), low = c.p("frame.low"), t = c.p("frame.plate"), top = c.p("shell.low"), [wx, wy] = c.arr("frame.well") as Vec2, edge = c.p("fine.edge"), front = Math.max(...outline.map((p) => p[0]));
  const block = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => k.translate(k.box(sx, sy, sz, { bevel: edge }), [x, y, z]), between = top - low - 2 * t, [beam, off] = c.arr("frame.beam") as Vec2, [long, wide] = c.arr("battery.size") as Vec3;
  const ladder = [k.translate(k.extrude(outline, t, { bevel: edge }), [0, 0, low]), k.translate(pierced(k, outline, [k.rectOutline(wx, wy)], t, edge), [0, 0, top - t]), ...pair(k, block(0, off, low + t, 2 * front - 8 * beam, beam, between)),
    ...(c.arr("frame.ribs") as number[]).flatMap((x) => [-x, x]).map((x) => block(x, 0, low + t, beam, 2 * off, between)), block(0, 0, low + t, long, wy - t, c.p("battery.low") - low - t)];
  const [hx, hy] = c.arr("arms.hinge") as Vec2, at4 = (made: Mesh[]) => (c.arr("arms.height") as Vec2).flatMap((z, i) => made.map((m) => k.translate(m, [i ? -hx : hx, hy, z]))), hinges = at4(hinge(c)), [flats, tall] = c.arr("screws.head") as Vec2;
  const screws = [...at4(heads(c)), ...(c.arr("screws.frame") as Vec2[]).flatMap(([x, y]) => [-x, x].map((q) => aim(k, hex(k, flats, tall), [q, y, low], [0, 0, -1])))];
  const [inside, sheet] = c.arr("bracket.place") as Vec2, [from, to, under, over] = c.arr("bracket.bridge") as Four, cheek = k.translate(aside(k, k.extrude(c.arr("bracket.cheek") as Vec2[], sheet)), [0, inside + sheet, 0]);
  const hang = c.p("rail.low"), h = low - hang, [len, w, wall, slot] = c.arr("rail.size") as Four, at = c.p("rail.aside"), W = w / 2, s = slot / 2;
  const rail = k.translate(ahead(k, k.extrude([[-s, 0], [-s, wall], [wall - W, wall], [wall - W, h - wall], [W - wall, h - wall], [W - wall, wall], [s, wall], [s, 0], [W, 0], [W, h], [-W, h], [-W, 0]], len)), [-len / 2, at, hang]);
  const [lx, ll, lt, lh] = c.arr("rail.lever") as Four;
  return [k.part(BLACK, ...ladder, ...pair(k, ...hinges, cheek, rail), block((from + to) / 2, 0, under, to - from, 2 * (inside + sheet), over - under)), k.part(BARE, ...pair(k, ...screws)), k.part(HAND, ...pair(k, block(lx, at + W + lt / 2, hang + (h - lh) / 2, ll, lt, lh)))];
}

/** Both runners with their legs. */
function skids(c: Ctx): Part {
  const k = c.kit, [long, y, z, r] = c.arr("skids.runner") as Four, [up, over, bend] = c.arr("skids.turned_up") as Vec3, [sx, sl, sr] = c.arr("skids.shoe") as Vec3, [[ax, ay], [bx, by]] = c.arr("skids.leg") as [Vec2, Vec2], [lr, down, turn] = c.arr("skids.leg_tube") as Vec3, top = c.p("frame.low"), [steps, round] = c.arr("fine.corners") as Vec2;
  const e = long / 2, runner = k.tubePath(bends([[-e, y, z + up], [over - e, y, z], [e - over, y, z], [e, y, z + up]], bend, steps), r, { segments: round });
  const ends = [-1, 1].flatMap((f) => [k.tubePath(bends([[f * ax, ay, top], [f * ax, ay, top - down], [f * bx, by, z]], turn, steps), lr, { segments: round }), k.translate(lay(k, k.cylinder(sr, sl, { segments: round, bevel: c.p("fine.edge") })), [f * sx - sl / 2, y, z])]);
  const [fr, fh] = c.arr("skids.flange") as Vec2, [R, l, sat] = c.arr("skids.saddle") as Vec3, joins = [-1, 1].flatMap((f) => [k.translate(k.cylinder(fr, fh, { segments: round, bevel: c.p("fine.edge") }), [f * ax, ay, top - fh]), k.translate(lay(k, k.cylinder(R, l, { segments: round, bevel: c.p("fine.edge") })), [f * sat - l / 2, y, z])]);
  // where each point lies in the skids' picture: along the machine, and as high as it stands above the ground
  const [wide, high] = c.arr("skids.picture") as Vec2, soiled = (m: Mesh): Mesh => ({ ...m, uvs: Array.from({ length: m.positions.length / 3 }, (_, i) => [m.positions[3 * i]! / wide + 1 / 2, 1 - m.positions[3 * i + 2]! / high]).flat() });
  return k.part("skids_used", ...pair(k, runner, ...ends, ...joins).map(soiled));
}

export const components: GroupModule["components"] = { C_centre_frame: frame, C_skids: skids };
