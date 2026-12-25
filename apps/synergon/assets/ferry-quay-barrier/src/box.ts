// The box, its door and its cover.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { softRect } from "../../../generator/panels.ts";
import { hex, pierced } from "../../../generator/skin.ts";
import { arc, bar, block, cable, circle, moved, profile, ring, rod, QUARTER, rect, sheet, upright, type Six } from "./lib/shapes.ts";

/** The box from corner to corner, outside. */
export const outside = (c: Ctx): Six => { const front = c.p("box.front"), half = c.p("box.width") / 2, low = -c.p("arm.height"); return [front - c.p("box.length"), front, -half, half, low, low + c.p("box.height")]; };
const four = (c: Ctx, key: string) => c.arr(key) as [number, number, number, number];

export const components: GroupModule["components"] = {
  // Four walls with folded corners: an opening and the shaft's sealed hole in each side, the crank's covered hole, its sign, its switch and a vent in the rear one. A lid with a drip edge, an angle
  // round the foot that the anchors' nuts sit on, and inside a junction box: the supply comes up to it from the duct, one cable goes to the motor and one to the limit switches.
  C_box(c) {
    const k = c.kit, [x0, x1, y0, y1, z0, z1] = outside(c), t = c.p("box.sheet"), hole = circle(0, 0, c.p("box.shaft_hole") / 2, c.p("round.big"));
    const side = (key: string, from: number) => sheet(k, rect(x0 + R, x1 - R, z0, z1 - t), [rect(...four(c, key)), hole], from, from + t), R = c.p("box.corner"), [drip, over] = c.arr("box.lid") as [number, number];
    const [wide, thick] = c.arr("box.rim") as [number, number], [flats, high, off] = c.arr("box.nuts") as [number, number, number], a = x0 + t, b = x1 - t, l = y0 + t, r = y1 - t;
    const up = (o: Vec2[], holes: Vec2[][], from: number, to: number) => k.translate(pierced(k, o, holes, to - from), [0, 0, from]), foot = up(softRect(a, l, b, r, R - t), [rect(a + wide, b - wide, l + wide, r - wide)], z0, z0 + thick);
    const corners = ([[x1 - R, y1 - R], [x0 + R, y1 - R], [x0 + R, y0 + R], [x1 - R, y0 + R]] as Vec2[]).map(([x, y], i) => up(moved([...arc(R, i * QUARTER, (i + 1) * QUARTER, 6), ...arc(R - t, (i + 1) * QUARTER, i * QUARTER, 6)], x, y), [], z0, z1 - t));
    const wider = softRect(x0 - over, y0 - over, x1 + over, y1 + over, R + over), lid = [k.translate(k.extrude(wider, t, { bevelTop: t / 3 }), [0, 0, z1 - t]), up(wider, [softRect(x0, y0, x1, y1, R)], z1 - drip, z1 - t)];
    const nuts = [a + off, b - off].flatMap((x) => [l + off, r - off].map((y) => k.translate(hex(k, flats, high), [x, y, z0 + thick])));
    const [, , my, mz] = c.arr("gear.motor") as [number, number, number, number], [bore, flap, flapThick] = c.arr("box.crank_hole") as [number, number, number], [sq, thin, above] = c.arr("box.crank_sign") as [number, number, number], [deep, beside, broad] = c.arr("box.crank_switch") as [number, number, number], big = c.p("round.big");
    const crank = [k.part("post_yellow", block(k, [x0 - thin, x0, my - sq / 2, my + sq / 2, mz + above, mz + above + sq])), k.part("switch_case", block(k, [a, a + deep, my + beside, my + beside + broad, mz - broad / 2, mz + broad / 2]))];
    const small = c.p("round.small"), [seal, proud] = c.arr("box.seal") as [number, number], shaft = c.p("shaft.d") / 2, seals = [ring(k, seal, shaft + t / 4, y1, y1 + proud, 0, 0, big), ring(k, seal, shaft + t / 4, y0 - proud, y0, 0, 0, big)];
    // the vent: sloping slats over an opening; the junction box, hollow, with its lid; the cables and their glands
    const [vw, vout, vh, step, vlow] = c.arr("box.vent") as [number, number, number, number, number], vn = c.p("box.vent_slats"), rise = c.p("box.vent_rise"), slats = Array.from({ length: vn }, (_, i) => sheet(k, [[x0 - vout, vlow + i * step], [x0, vlow + i * step + rise], [x0, vlow + i * step + rise + vh], [x0 - vout, vlow + i * step + vh]], [], -vw / 2, vw / 2));
    const rear = profile(k, rect(y0 + R, y1 - R, z0, z1 - t), [circle(my, mz, bore, big), rect(-vw / 2 + 2 * t, vw / 2 - 2 * t, vlow, vlow + (vn - 1) * step + rise)], x0, x0 + t);
    const [jx0, jx1, jy0, jy1, jz0, jz1] = c.arr("box.junction") as Six, skin = c.p("box.junction_wall"), junction = [profile(k, rect(jy0, jy1, jz0, jz1), [rect(jy0 + skin, jy1 - skin, jz0 + skin, jz1 - skin)], jx0, jx1), profile(k, rect(jy0 - skin, jy1 + skin, jz0 - skin, jz1 + skin), [], jx1, jx1 + skin)];
    const [slim, fat, bend] = c.arr("box.cable") as [number, number, number], runs = [cable(k, c.arr("box.cable_feed"), fat, bend, small), cable(k, c.arr("box.cable_motor"), slim, bend, small), cable(k, c.arr("box.cable_switch"), slim, bend, small)];
    const [gr, gl] = c.arr("box.gland") as [number, number], [fx, fy] = c.arr("box.cable_feed").slice(-3) as [number, number], [mx, my1] = c.arr("box.cable_motor") as [number, number], [sx, sy] = c.arr("box.cable_switch") as [number, number];
    const glands = [upright(k, gr, fx, fy, jz0 - gl, jz0, small), upright(k, gr, sx, sy, jz0 - gl, jz0, small), upright(k, gr, mx, my1, jz1, jz1 + gl, small)];
    // the folded edges of the two openings, the rivet nuts for the cover's bolts, the clips of the motor's cable, the triangle on the crank's sign
    const deepFold = c.p("box.cover_rim"), [no, ni, collar, inwards] = c.arr("box.cover_nuts") as [number, number, number, number], fold = (key: string, from: number, to: number) => { const [p0, p1, q0, q1] = four(c, key); return sheet(k, rect(p0 - t, p1 + t, q0 - t, q1 + t), [rect(p0, p1, q0, q1)], from, to); };
    const [c0, c1, d0, d1] = four(c, "cover.plate"), inset = (c.arr("cover.bolt") as number[])[2]!, sockets = [c0 + inset, (c0 + c1) / 2, c1 - inset].flatMap((x, i) => [d0 + inset, (d0 + d1) / 2, d1 - inset].filter((_, j) => i !== 1 || j !== 1).map((z) => ring(k, no, ni, y1 - t - inwards, y1 + collar, x, z, small)));
    const [z2, z3, halfHigh, halfWide] = c.arr("box.cable_clips") as [number, number, number, number], [tx, ty] = (c.arr("box.cable_motor") as number[]).slice(6, 8) as [number, number], clips = [z2, z3].map((z) => block(k, [a, tx + slim, ty - halfWide, ty + halfWide, z - halfHigh, z + halfHigh], slim / 4));
    const [tri, line, proud1] = c.arr("box.crank_mark") as [number, number, number], ms = mz + above + sq / 2, three = (r: number): Vec2[] => [0, 1, 2].map((i): Vec2 => { const q = QUARTER + i * QUARTER * 4 / 3; return [my + r * Math.cos(q), ms - tri / 12 + r * Math.sin(q)]; });
    const outer = tri / Math.sqrt(3), mark = profile(k, three(outer), [three(outer - 2 * line)], x0 - thin - proud1, x0 - thin);
    return [...crank, k.part("handle_black", seals, runs, mark), k.part("duct_grey", junction, glands, clips), k.part("box_paint", slats, bar(k, flap, x0 - flapThick, x0, my, mz, big), side("box.door_opening", y0), side("box.cover_opening", y1 - t), fold("box.door_opening", y0 + t, y0 + t + deepFold), fold("box.cover_opening", y1 - t - deepFold, y1 - t), rear, block(k, [x1 - t, x1, y0 + R, y1 - R, z0, z1 - t]), corners, lid, foot), k.part("fastener", nuts, sockets)];
  },
  // A plate with its edges folded back to the wall and a seal behind it, two hinges at its rear edge, a handle on a plate with the lock, a name plate, and inside it the peg for the hand crank.
  C_door(c) {
    const k = c.kit, y = outside(c)[2], t = c.p("box.sheet"), [x0, x1, z0, z1] = four(c, "door.plate"), [hx, hz, high, out, thick] = c.arr("door.handle") as number[], [long, r] = c.arr("door.hinge") as [number, number];
    const hinges: Mesh[] = (c.arr("door.hinges") as number[]).map((z) => upright(k, r, x0, y - t - r, z, z + long, c.p("round.small")));
    const pan = c.p("door.pan"), face = y - pan - t, [seal, play1] = c.arr("door.seal") as [number, number], [o0, o1, q0, q1] = four(c, "box.door_opening"), grown = (by: number) => rect(o0 - by, o1 + by, q0 - by, q1 + by);
    const fold = sheet(k, rect(x0, x1, z0, z1), [rect(x0 + t, x1 - t, z0 + t, z1 - t)], y - pan, y), rubber = sheet(k, grown(seal), [grown(play1)], y - pan, y - play1);
    const [ew, eh, et, lock] = c.arr("door.lock") as [number, number, number, number], [nw, nh, nz] = c.arr("door.name") as [number, number, number], mid = hz! + high! / 2, nx = (x0 + x1) / 2;
    const plates = [block(k, [hx! - ew / 2, hx! + ew / 2, face - et, face, mid - eh / 2, mid + eh / 2]), block(k, [nx - nw / 2, nx + nw / 2, face - et, face, nz, nz + nh]), rod(k, lock, face - 3 * et, face - et, hx!, mid - eh / 2 + 2 * lock, c.p("round.small"))];
    const [lw, lh, step, lt] = c.arr("door.name_lines") as [number, number, number, number], lines = [-1, 0, 1].map((i) => block(k, [nx - lw / 2, nx + lw / 2, face - et - lt, face - et, nz + nh / 2 + i * step - lh / 2, nz + nh / 2 + i * step + lh / 2]));
    // the peg the hand crank's arm rests on, with a lip before the arm
    const [p0, p1, deep, lip, tall, play] = c.arr("crank.hook") as [number, number, number, number, number, number], [, , top, bar] = c.arr("crank.stem") as [number, number, number, number], front = c.p("crank.y") + bar + play, rest = top - 2 * bar - play;
    const peg: Mesh[] = [block(k, [p0, p1, y - pan, front + lip, rest - deep, rest]), block(k, [p0, p1, front, front + lip, rest, rest + tall])];
    return [k.part("box_paint", block(k, [x0, x1, face, y - pan, z0, z1], t / 3), fold, hinges, peg), k.part("galvanized", plates), k.part("handle_black", rubber, lines, block(k, [hx! - thick! / 2, hx! + thick! / 2, face - et - out!, face - et, hz!, hz! + high!], thick! / 5))];
  },
  // A plate over the gear motor's opening, on a rubber strip, with eight bolts round its edge.
  C_cover(c) {
    const k = c.kit, wall = outside(c)[3], [soft, s0, s1] = c.arr("cover.seal") as [number, number, number], y = wall + soft, t = c.p("box.sheet"), [x0, x1, z0, z1] = four(c, "cover.plate"), [flats, high, off] = c.arr("cover.bolt") as [number, number, number];
    const xs = [x0 + off, (x0 + x1) / 2, x1 - off], zs = [z0 + off, (z0 + z1) / 2, z1 - off], head = k.rotate(hex(k, flats, high), [1, 0, 0], -QUARTER);
    const bolts = xs.flatMap((x, i) => zs.filter((_, j) => i !== 1 || j !== 1).map((z) => k.translate(head, [x, y + t, z])));
    const [o0, o1, q0, q1] = four(c, "box.cover_opening"), round = (by: number) => rect(o0 - by, o1 + by, q0 - by, q1 + by), rubber = sheet(k, round(s1), [round(s0)], wall, y);
    return [k.part("box_paint", block(k, [x0, x1, y, y + t, z0, z1], t / 3)), k.part("handle_black", rubber), k.part("fastener", bolts)];
  },
};
