// The two rear doors and the sliding side door, each with its window. All three are drawn shut; the joints open them (spec/rig.toml).
// Layers from outside inward: painted sheet, rubber seal that closes the gap to the body, painted inner frame with two lining panels on it.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { drawnIn, frame, ribbon, softRect, type Surface } from "../../../generator/panels.ts";
import { rounded, type Corner } from "../../../generator/skin.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { bodySkin, rearHole } from "./lib/body-skin.ts";
import { beyond, handle, levelled, plate, reach, squares } from "./lib/doors-sheet.ts";
import { axis, straps } from "./lib/doors-hinge.ts";
import { outerFace } from "./lib/body-shell.ts";

type Rect = [number, number, number, number, number];
type Line = [Vec2, Vec2];
interface Layers { yellow: Mesh[]; dark: Mesh[]; white: Mesh[]; green: Mesh[] }
/** The heights at which every piece of a door bends with the skin: even steps, the line along the body's side, the stripe's edges, the turn to the roof. */
const levels = (c: Ctx): number[] => { const step = c.p("doors.step"), [low, high] = c.arr("layout.stripe") as Vec2, [belt0, belt1] = c.arr("body.shoulder") as Vec2; return [...Array.from({ length: Math.ceil((c.arr("body.rear_opening") as Rect)[3] / step) }, (_, i) => i * step).filter((b) => [low, low + high, belt0, belt1].every((q) => Math.abs(b - q) > step / 4)), low, low + high, belt0, belt1, ...(c.arr("doors.turn") as number[])]; };

/** What all three have: `o` the outline of the painted sheet, `glass` the window's, `panels` those of the lining inside. Without what is
 *  hidden (body.hidden) a door is the outer faces of its sheet, its window and its squares, with the seals: no inner frame, no lining. */
function door(c: Ctx, o: Vec2[], glass: Vec2[], panels: Vec2[][], at: Surface): Layers {
  const at0 = levels(c), step = c.p("doors.columns"), bevel = c.p("doors.bevel"), [sheet, seal0, seal1, in0, in1] = c.arr("doors.layers") as Rect, [seal, pan] = c.arr("doors.edges") as Vec2, stripe = c.arr("layout.stripe") as number[];
  const [gasket, proud] = c.arr("doors.gasket") as Vec2, lie = c.p("doors.glass"), raised = c.p("doors.panel"), [a, b] = reach(o, stripe[0]! + stripe[1]! / 2), only = outerFace(c), checks = squares(at, a + bevel, b - bevel, stripe, c.p("doors.film"), only), rim = levelled(o, at0);
  const lay = (line: Vec2[], d0: number, d1: number, edge = bevel, face = {}) => plate(line, at, d0, d1, at0, step, edge, face), inside = !only.face;
  return {
    yellow: [lay(o, -sheet, 0, bevel, only), ...(inside ? [lay(drawnIn(o, pan), -in0, -in1)] : [])], green: checks.green,
    white: [...(inside ? panels : []).map((p) => lay(p, -in1 + bevel, -in1 - raised)), ...checks.white],
    // the pane goes through the whole door, so that it is glass from both sides
    dark: [frame(drawnIn(rim, -seal), drawnIn(rim, pan + seal), at, -seal1, -seal0), lay(glass, -in1 - lie, lie, lie, only), ...(c.p("trim.small_trim") ? [ribbon(levelled(glass, at0), gasket, at, 0, proud, { closed: true })] : [])],
  };
}
const parts = (c: Ctx, d: Layers): Part[] => [c.kit.part("paint_yellow", d.yellow), c.kit.part("glass_dark", d.dark), c.kit.part("lining_white", d.white), c.kit.part("marking_green", d.green)];

/** A handle along the line from one place to another: inside on the lining, outside before a dish (small trim, trim.small_trim). */
function pull(c: Ctx, at: Surface, [from, to]: Line, inside: boolean): Mesh[] {
  const n = c.p("doors.facets"), deep = (c.arr("doors.layers") as Rect)[4] + c.p("doors.panel"); if (inside) return [handle((a, b, h) => at(a, b, h - deep), from, to, c.arr("doors.grip"), n)];
  if (!c.p("trim.small_trim")) return [];
  const [thick, w] = c.arr("doors.dish") as Vec2;
  return [handle(at, from, to, c.arr("doors.handle"), n), plate(softRect(from[0] - w, from[1] - w, to[0] + w, to[1] + w, w, n), at, -thick, thick, levels(c), to[0] - from[0] + w * n, thick / 2)];
}

/** The left leaf, or the right one before it is mirrored: its frame stands on the hinges' axis. */
function leaf(c: Ctx, right: boolean): Part[] {
  const k = c.kit, skin = bodySkin(c), [gap, split] = c.arr("rear_door.gap") as Vec2, [x, y] = axis(c), at = skin.back;
  const d = door(c, beyond(drawnIn(rearHole(c), gap), split / 2), rounded(c.arr("rear_door.window") as Corner[]), (c.arr("rear_door.panels") as Corner[][]).map((q) => rounded(q)), at), { strap, knuckle } = straps(c, skin);
  d.yellow.push(...strap); d.dark.push(...knuckle, ...pull(c, at, c.arr("rear_door.grab"), true)); if (right) d.dark.push(...pull(c, at, c.arr("rear_door.handle"), false), ...pull(c, at, c.arr("rear_door.release"), true));
  const all = k.mapParts(parts(c, d), (m) => k.translate(m, [-x, -y, 0])); return right ? k.mapParts(all, k.mirrorY) : all;
}

/** What the door runs on at the rail in the body's side: a plate with a lip over and one under the rail, held to the door by a block. */
function carriage(c: Ctx, at: Surface, x0: number): Mesh[] {
  const [from, to, low, high] = c.arr("side_door.carriage") as Rect, [door, out, inner, lip] = c.arr("side_door.carriage_depth") as Rect, [edge, neck] = c.arr("side_door.carriage_wall") as Vec2;
  const slab = (a0: number, a1: number, b0: number, b1: number, d0: number, d1: number) => plate(softRect(x0 + a0, b0, x0 + a1, b1, 0), at, -d0, -d1, [], to - from, c.p("doors.glass"));
  return [slab(from, to, low, high, out, inner), slab(from + neck, to - neck, low + edge, high - edge, door, inner), slab(from, to, high - edge, high, out, lip), slab(from, to, low, low + edge, out, lip)];
}

export const components: GroupModule["components"] = {
  C_rear_door_left: (c) => leaf(c, false),
  C_rear_door_right: (c) => leaf(c, true),
  C_side_door(c) {
    const at = bodySkin(c).side(-1), [x0, x1, z0, z1, r] = c.arr("body.side_door") as Rect, n = c.p("doors.facets"), [rear, low, front, high, round] = c.arr("side_door.window") as Rect;
    const d = door(c, drawnIn(softRect(x0, z0, x1, z1, r, n), c.p("side_door.gap")), softRect(x0 + rear, low, x1 - front, high, round, n), (c.arr("side_door.panels") as Rect[]).map(([a, b, e, h, q]) => softRect(x0 + a, b, x1 - e, h, q, n)), at), line = (key: string) => (c.arr(key) as Line).map(([x, z]): Vec2 => [x1 - x, z]).sort((p, q) => p[0] - q[0]) as Line;
    // the front half of the window slides; what is seen of that is the upright between the panes, outside and inside
    const [pane, wide, proud] = c.arr("side_door.pane") as Rect, x = x1 - front - pane, deep = (c.arr("doors.layers") as Rect)[4], post = [low, ...levels(c).filter((z) => z > low && z < high).sort((p, q) => p - q), high].map((z): Vec2 => [x, z]);
    d.dark.push(ribbon(post, wide, at, 0, proud), ribbon(post, wide, at, -deep, -deep - proud), ...carriage(c, at, x0), ...pull(c, at, line("side_door.handle"), false), ...pull(c, at, line("side_door.grab"), true), ...pull(c, at, line("side_door.release"), true));
    return parts(c, d);
  },
};
