// Distribution board, group "equipment": the enclosure with its row of devices, the door with a window over them, and the trunking
// down to the floor. Frame: Z up, the floor at z = 0; the back stands on the wall at x = 0 and the door faces -X.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { about, band, faced, gland, hinges, holed, inner, lock, plate, switches, type Rect } from "../../../generator/enclosure.ts";

const board = (c: Ctx) => (key: string) => c.p("board." + key);
/** The enclosure's front seen from the room, the door on it, the window in the door, and how far the enclosure's front is off the wall. */
function shape(c: Ctx) {
  const p = board(c), z0 = p("bottom"), h = p("height"), body = about(0, z0 + h / 2, p("width"), h), [ww, wh, wz] = c.arr("board.window") as number[];
  return { p, z0, body, door: inner(body, p("door_inset")), window: about(0, z0 + wz! + wh! / 2, ww!, wh!), front: p("depth"), corner: p("corner"), bevel: p("bevel"), sides: p("round_sides") };
}

export const components: GroupModule["components"] = {
  // Enclosure: the box on the wall, the dark seat the door closes on, the row of devices that shows through the door's window (a main
  // switch and one breaker for each outgoing way, with the strip their circuits are written on), and spare glands in its underside.
  C_board_body(c) {
    const k = c.kit, { p, z0, body, door, window, front, corner, bevel, sides } = shape(c), [inset, width] = c.arr("board.door_seat") as number[];
    const [module, tall, proud] = c.arr("board.breaker") as number[], ways = p("breaker_ways"), main = p("breaker_main"), row = (ways + main) * module!, mid = (window[1] + window[3]) / 2;
    const fronts: [number, number] = [p("breaker_share"), proud!], toggle = [...(c.arr("board.toggle_share") as number[]), p("toggle_proud")] as [number, number, number];
    const split = row / 2 - main * module!, low = mid - tall! / 2, high = mid + tall! / 2, [strip, lift, below] = c.arr("board.label_strip") as number[];
    const one = switches([split, low, row / 2, high], 1, front, fronts, toggle), each = switches([-row / 2, low, split, high], ways, front, fronts, toggle);
    const labels = plate([-row / 2, low - below! - strip!, row / 2, low - below!], 0, front, front + lift!, 0, 0);
    const glands = (c.arr("board.gland_y") as number[]).flatMap((y) => [y, -y]).map((y) => gland([-front / 2, y, z0], c.arr("board.gland_nut"), c.arr("board.gland_cap"), sides));
    return [k.part("enclosure_grey", plate(body, corner, 0, front, bevel), glands), k.part("joint_dark", band(inner(door, inset!), corner, width!, front, front + p("door_gap"))),
      k.part("device_white", one.bodies, each.bodies, labels), k.part("plastic_black", one.toggles, each.toggles)];
  },
  // Door: a leaf that laps over the enclosure's front with a shadow gap behind it, a window with its frame, two hinges on the one edge
  // and a quarter-turn lock on the other, and the yellow warning sign every board carries (a plain triangle: no symbol, no text).
  C_board_door(c) {
    const k = c.kit, { p, z0, door, window, front, corner, bevel, sides } = shape(c), face = front + p("door_thickness"), [fw, fp] = c.arr("board.window_frame") as number[], wc = p("window_corner");
    const leaf = holed(door, corner, [{ rect: window, corner: wc }], front + p("door_gap"), face, bevel);
    const [lp, lr, ly, lz] = c.arr("board.lock") as number[], [bw, bp] = c.arr("board.lock_bar") as number[], turn = lock(ly!, z0 + lz!, face, lr!, lp! - bp!, sides, [bw!, bp!]);
    const [hr, hl, he] = c.arr("board.hinge") as number[], barrels = hinges(door[2], front + p("door_gap") + hr!, [door[1] + he!, door[3] - he!], hr!, hl!, sides);
    const [ws, wt, wz] = c.arr("board.warning") as number[], wh = (ws! * Math.sqrt(3)) / 2, sign = faced(k.extrude([[-ws! / 2, -wh / 3], [ws! / 2, -wh / 3], [0, (2 * wh) / 3]], wt!), 0, z0 + wz!, face);
    return [k.part("enclosure_grey", leaf), k.part("joint_dark", band(inner(window, -fw!), wc + fw!, fw!, face, face + fp!, fp! / 2), turn.bar), k.part("metal_bright", turn.boss, barrels), k.part("label_yellow", sign)];
  },
  // Cable trunking from the board's underside down to the floor, flat on the wall: a channel with a snap-on lid, a coupling under the
  // board, a joint clip and an end piece at the floor. The fixed cables run in it.
  C_board_trunking(c) {
    const { p, z0, bevel } = shape(c), [deep, across] = c.arr("board.trunking") as number[], [set, proud] = c.arr("board.trunking_lid") as number[], [tall, over] = c.arr("board.trunking_coupling") as number[];
    const run: Rect = [-across! / 2, 0, across! / 2, z0], clip = (z: number) => plate(about(0, z, across! + 2 * over!, tall!), 0, 0, deep! + over!, bevel, 0);
    return c.kit.part("trunking_white", plate(run, 0, 0, deep! - proud!, bevel, 0), plate([run[0] + set!, 0, run[2] - set!, z0], 0, deep! - proud!, deep!, proud! / 2, 0), clip(z0 - tall! / 2), clip(p("trunking_joint")), clip(tall! / 2));
  },
};
