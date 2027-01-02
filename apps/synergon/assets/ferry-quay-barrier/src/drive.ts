// What is inside the box: stand, gear motor with its pinion, gear segment, the lever with its plates, the limit switches, the crank.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { hex, pierced } from "../../../generator/skin.ts";
import { arc, bar, block, circle, hexagon, softBar, QUARTER, rect, rim, ring, rod, sheet, TURN, upright, type Six, type Teeth } from "./lib/shapes.ts";

const six = (c: Ctx, key: string) => c.arr(key) as Six;
/** The teeth of a wheel with `whole` teeth that rolls on `pitch`: the same on the pinion and on the gear segment. */
const teeth = (c: Ctx, pitch: number, whole: number): Teeth => { const [tip, root] = c.arr("gear.tooth") as [number, number]; return { pitch, whole, tip, root, press: c.p("gear.press"), play: c.p("gear.play"), pieces: c.p("gear.flank") }; };

export const components: GroupModule["components"] = {
  // A base plate on the foundation, a hollow post with a bearing on each side of the shaft, a hollow beam that ties them below the plates' swing, a shelf for the gear motor on a post of its own, ribs at the posts' feet, four anchors, and the stop the lever would meet past upright.
  C_stand(c) {
    const k = c.kit, low = -c.p("arm.height"), [bx0, bx1, by0, by1, thick] = c.arr("stand.base") as number[], [wide, y0, y1, top] = c.arr("stand.upright") as [number, number, number, number];
    const [outer, foot] = c.arr("stand.bearing") as [number, number], r = c.p("shaft.d") / 2, big = c.p("round.big"), floor = low + thick!, [px0, px1, py0, py1] = c.arr("stand.post") as [number, number, number, number];
    const wall = c.p("stand.wall"), half = wide / 2, beam = c.p("stand.beam"), shelf = six(c, "stand.shelf");
    // a hollow section standing up, and one lying across the box
    const column = (x0: number, x1: number, a: number, b: number, z0: number, z1: number) => k.translate(pierced(k, rect(x0, x1, a, b), [rect(x0 + wall, x1 - wall, a + wall, b - wall)], z1 - z0), [0, 0, z0]);
    const [bf, bb, bFlats, bHigh] = c.arr("stand.bearing_foot") as [number, number, number, number], cap = c.p("stand.cap"), onFeet = [1, -1].flatMap((s) => [bb, -bb].flatMap((x) => [top + foot, top - cap - bHigh].map((z) => k.translate(hex(k, bFlats, bHigh), [x, s * (y0 + y1) / 2, z]))));
    const one = (a: number, b: number): Mesh[] => [column(-half, half, a, b, floor, top - cap), block(k, [-bf, bf, a, b, top - cap, top]), block(k, [-bf, bf, a, b, top, top + foot]), ring(k, outer, r, a, b, 0, 0, big)];
    const tie = sheet(k, rect(-half, half, floor, beam), [rect(-half + wall, half - wall, floor + wall, beam - wall)], -y0, y0);
    const [a0, a1, side, flats, high] = c.arr("stand.anchors") as [number, number, number, number, number], nuts = [a0, a1].flatMap((x) => [side, -side].map((y) => k.translate(hex(k, flats, high), [x, y, floor])));
    const [s0, s1, from, z0, z1] = c.arr("stand.stop") as [number, number, number, number, number], stop = [block(k, [s0, s1, from, y1, z0, z1]), block(k, [half, s0, y0, y1, z0, z1])];
    const [rib, rise, ry, rt] = c.arr("stand.rib") as [number, number, number, number], ribs = [1, -1].flatMap((s) => [1, -1].map((e) => sheet(k, (s > 0 ? [[half, floor], [half + rib, floor], [half, floor + rise]] : [[-half, floor], [-half, floor + rise], [-half - rib, floor]]) as [number, number][], [], Math.min(e * ry, e * (ry + rt)), Math.max(e * ry, e * (ry + rt)))));
    return [k.part("stand_paint", ribs, block(k, [bx0!, bx1!, by0!, by1!, low, floor]), one(y0, y1), one(-y1, -y0), tie, block(k, shelf), column(px0, px1, py0, py1, floor, shelf[4]), stop), k.part("fastener", nuts, onFeet)];
  },
  // A worm gear unit on a foot plate on the shelf, a bolted cover on each side of its output shaft; the flanged, ribbed motor behind it with its fan cowl,
  // terminal box and the square for the crank.
  C_gear_motor(c) {
    const k = c.kit, unit = six(c, "gear.unit"), x = -(c.p("segment.pitch") + (c.arr("gear.pinion") as number[])[0]!), small = c.p("round.small"), big = c.p("round.big");
    const [r, end, y, z] = c.arr("gear.motor") as [number, number, number, number], [cowl, long] = c.arr("gear.cowl") as [number, number], [across, out] = c.arr("gear.square") as [number, number];
    const edge = c.p("gear.edge"), foot = six(c, "gear.foot"), [bossR, front, back] = c.arr("gear.boss") as [number, number, number], [flats, high] = c.arr("gear.bolt") as [number, number], [flange, wide] = c.arr("gear.flange") as [number, number], fins = c.p("gear.fins"), [finThick, finTall] = c.arr("gear.fin") as [number, number], start = unit[0] - 2 * wide, x0 = end + long, term = six(c, "gear.terminal");
    // six bolts round a cover (side -1 looks at the shaft's pinion, 1 at the cover of the box), four round the motor's flange, two on the foot plate, the oil plug
    const six_ = (s: number, at: number) => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TURN, q = bossR - flats * 3 / 4; return k.translate(k.rotate(hex(k, flats, high), [1, 0, 0], -s * QUARTER), [x + q * Math.cos(a), at, q * Math.sin(a)]); });
    const onMotor = Array.from({ length: 4 }, (_, i) => { const a = (i + 1 / 2) / 4 * TURN, q = flange - flats * 3 / 5; return k.translate(k.rotate(hex(k, flats, high), [0, 1, 0], -QUARTER), [start, y + q * Math.cos(a), z + q * Math.sin(a)]); });
    const onFoot = [foot[2] + flats * 3 / 2, foot[3] - flats * 3 / 2].map((v) => k.translate(hex(k, flats * 3 / 2, high * 3 / 2), [foot[1] - flats * 3 / 2, v, foot[5]])), plug = k.translate(k.rotate(hex(k, flats * 3 / 2, high), [0, 1, 0], QUARTER), [unit[1], y, z]);
    // ribs along the motor, none where the terminal box stands
    const ribs = Array.from({ length: fins }, (_, i) => (i + 1 / 2) / fins * TURN).filter((a) => Math.abs(a - QUARTER) > QUARTER / 2).map((a) => k.translate(k.rotate(k.translate(k.box(start - 2 * high - x0, finThick, finTall + edge / 4, { bevel: finThick / 4 }), [0, 0, r - finTall - edge / 4]), [1, 0, 0], a - QUARTER), [(start - 2 * high + x0) / 2, y, z]));
    const [lap, lidHigh, gr, gl, gy, gz] = c.arr("gear.lid") as [number, number, number, number, number, number], [hole, ring1] = c.arr("gear.grille") as [number, number];
    return [k.part("gear_cast", block(k, unit, edge), block(k, foot, edge / 4), ring(k, bossR, c.p("gear.stub"), unit[2] - front, unit[2], x, 0, big), rod(k, bossR, unit[3], unit[3] + back, x, 0, big), softBar(k, flange, unit[0] - wide, unit[0], y, z, big, edge / 5)),
      k.part("fastener", six_(-1, unit[2] - front), six_(1, unit[3] + back), onMotor, onFoot, plug),
      k.part("handle_black", k.translate(k.rotate(k.tube(ring1, hole, edge / 10, { segments: big }), [0, 1, 0], -QUARTER), [end, y, z]), bar(k, gr, term[0] - gl, term[0], gy, gz, small)),
      k.part("motor_paint", softBar(k, flange, start, unit[0] - wide, y, z, big, edge / 5), bar(k, r - finTall, x0, start, y, z, big), ribs, softBar(k, cowl, end, x0, y, z, big, edge / 2), block(k, term, edge / 5), block(k, [term[0] - lap, term[1] + lap, term[2] - lap, term[3] + lap, term[5], term[5] + lidHigh], edge / 7)), k.part("bright_steel", block(k, [end - out, end, y - across / 2, y + across / 2, z - across / 2, z + across / 2]))];
  },
  // The pinion and the shaft it sits on, about their own axis: they turn with the arm, the other way round (J_pinion). Where the gear segment has a gap with the arm down, the pinion has a tooth.
  C_pinion(c) {
    const k = c.kit, [pitch, y0, y1] = c.arr("gear.pinion") as [number, number, number], whole = c.p("gear.pinion_teeth"), cells = (TURN / 2 - (c.arr("segment.span") as number[])[0]!) / (TURN / c.p("segment.teeth")), from = (cells % 1 - 1 / 2) * TURN / whole;
    return k.part("gear_steel", sheet(k, rim(teeth(c, pitch, whole), from, from + TURN), [], y0, y1), rod(k, c.p("gear.stub"), y1, six(c, "gear.unit")[2], 0, 0, c.p("round.small")));
  },
  // A third of a gear wheel on a hub. With the arm down it reaches from behind the shaft up over it; a quarter turn later it hangs below.
  C_gear_segment(c) {
    const k = c.kit, [from, to] = c.arr("segment.span") as [number, number], [y0, y1] = c.arr("segment.y") as [number, number], hub = c.p("segment.hub"), big = c.p("round.big");
    return k.part("gear_steel", sheet(k, [...rim(teeth(c, c.p("segment.pitch"), c.p("segment.teeth")), from, to), ...arc(hub, to, from, big / 2)], [], y0, y1), ring(k, hub, c.p("shaft.d") / 2, y0, y1, 0, 0, big));
  },
  // A flat bar on a hub, pointing away from the arm, with the pin for the plates sticking out towards the door.
  C_counterweight_lever(c) {
    const k = c.kit, [y0, y1, half, reach] = c.arr("lever.bar") as [number, number, number, number], [hub, h0, h1] = c.arr("lever.hub") as [number, number, number], r = c.p("shaft.d") / 2, at = -c.p("lever.radius");
    const far = y0 - c.p("plates.count") * (c.arr("plates.size") as number[])[1]! - c.p("lever.pin_end");
    return [k.part("swing_paint", block(k, [-reach, -c.p("shaft.d"), y0, y1, -half, half]), ring(k, hub, r, h0, h1, 0, 0, c.p("round.big"))), k.part("bright_steel", rod(k, c.p("lever.pin") / 2, far, y1, at, 0, c.p("round.small")))];
  },
  // Six plates side by side on the pin, and the nut and lock nut that hold them.
  C_counterweight_plates(c) {
    const k = c.kit, [size, thick] = c.arr("plates.size") as [number, number], n = c.p("plates.count"), top = (c.arr("lever.bar") as number[])[0]!, at = -c.p("lever.radius"), hole = circle(at, 0, c.p("lever.pin") / 2, c.p("round.small"));
    const [flats, high, lock] = c.arr("plates.nut") as [number, number, number], last = top - n * thick, nut = (from: number, to: number) => sheet(k, hexagon(at, 0, flats), [hole], from, to), plates = Array.from({ length: n }, (_, i) => sheet(k, rect(at - size / 2, at + size / 2, -size / 2, size / 2), [hole], top - (i + 1) * thick, top - i * thick, thick / 6));
    return [k.part("plate_iron", plates), k.part("fastener", nut(last - high, last), nut(last - high - lock, last - high))];
  },
  // Four switches in one case under the two cams, on the post of the door's side: two under each cam's nose, side by side.
  C_limit_switches(c) {
    const k = c.kit, b = six(c, "switch.block"), [r, play, off] = c.arr("switch.plunger") as [number, number, number], [c0, c1, , nose, , thick] = c.arr("shaft.cams") as number[], face = -(c.arr("stand.upright") as number[])[1]!;
    const plungers = [c0! + thick! / 2, c1! - thick! / 2].flatMap((y) => [-off, off].map((d) => upright(k, r, 0, y + d, b[5], -nose! - play, c.p("round.small"))));
    const [gr, gl, gy, gz] = c.arr("switch.gland") as [number, number, number, number];
    return [k.part("handle_black", bar(k, gr, b[1], b[1] + gl, gy, gz, c.p("round.small"))), k.part("switch_case", block(k, b, r / 2), block(k, [b[0], b[1], face, b[2], b[4], b[5]])), k.part("bright_steel", plungers)];
  },
  // A stem with a socket, an arm and a grip. Its arm rests on a peg on the inside of the door, which is drawn with the door.
  C_hand_crank(c) {
    const k = c.kit, y = c.p("crank.y"), [x, z0, z1, r] = c.arr("crank.stem") as [number, number, number, number], [gx, gz, gr] = c.arr("crank.grip") as [number, number, number], small = c.p("round.small"), [out, inn, deep] = c.arr("crank.socket") as [number, number, number];
    return [k.part("galvanized", upright(k, r, x, y, z0, z1, small), k.translate(k.tube(out, inn, deep, { segments: small }), [x, y, z0 - deep]), bar(k, r, x, gx, y, z1 - r, small)), k.part("handle_black", upright(k, gr, gx, y, z1 - 2 * r, gz, small))];
  },
};
