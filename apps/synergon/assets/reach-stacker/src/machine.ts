// What stands on the ground: frame with counterweight and boom towers, wheels, cab. The origin is on the ground under the middle of the front axle, x ahead, y to the left.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { rounded, turned, type Corner } from "../../../generator/skin.ts";

export const block = (c: Ctx, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3, bevel = 0): Mesh => c.kit.translate(c.kit.box(x1 - x0, y1 - y0, z1 - z0, { bevel }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]);
/** An outline [x, z] seen from the side, as thick as from y0 to y1. */
export const side = (c: Ctx, outline: Vec2[], y0: number, y1: number, bevel = 0): Mesh => c.kit.translate(c.kit.rotate(c.kit.extrude(outline, y1 - y0, { bevel }), [1, 0, 0], Math.PI / 2), [0, y1, 0]);
export const both = (c: Ctx, m: Mesh): Mesh => c.kit.merge(m, c.kit.mirrorY(m));
/** A round thing along y, from y0 to y1, its middle at [x, z]. */
export const across = (c: Ctx, [x, z]: Vec2, r: number, y0: number, y1: number, n: number): Mesh => c.kit.translate(c.kit.rotate(c.kit.cylinder(r, y1 - y0, { segments: n }), [1, 0, 0], Math.PI / 2), [x, y1, z]);
/** How far edges are broken: not at all in the light version. */
export const edge = (c: Ctx): number => c.p("frame.edge") * c.p("fine.edges");
/** An outline with its corners rounded; in the light version each is one chamfer. */
const soft = (c: Ctx, points: number[][]): Vec2[] => rounded(points.map((p) => p as unknown as Corner), true, c.p("fine.edges") ? undefined : Infinity);

export const components: GroupModule["components"] = {
  C_frame: (c) => {
    const { kit } = c, e = edge(c), [in0, in1] = c.arr("frame.beams") as Vec2, [t0, t1] = c.arr("frame.towers") as Vec2, half = c.p("frame.half"), paint: Mesh[] = [];
    paint.push(both(c, side(c, soft(c, c.arr("frame.beam")), in0, in1, e)), side(c, soft(c, c.arr("frame.counterweight")), -half, half, c.p("frame.soft") * c.p("fine.edges")), both(c, side(c, soft(c, c.arr("frame.tower")), t0, t1, e)));
    for (const [x0, x1, w, z0, z1] of c.arr("frame.cross") as number[][]) paint.push(block(c, [x0!, -w!, z0!], [x1!, w!, z1!], e));
    const [ax, aw, ah, rw] = c.arr("frame.axle") as [number, number, number, number], z = c.p("wheel.radius") - c.p("wheel.squash"), dark: Mesh[] = [];
    dark.push(block(c, [-ax, -aw, z - ah], [ax, aw, z + ah], e), block(c, [-c.p("frame.wheelbase") - ax, -rw, z - ah], [ax - c.p("frame.wheelbase"), rw, z + ah], e));
    for (const [x0, x1, y0, y1, z0, z1] of c.arr("frame.boxes") as number[][]) dark.push(both(c, block(c, [x0!, y0!, z0!], [x1!, y1!, z1!], e)));
    for (const [x0, x1, y0, y1, z0, z1] of c.arr("frame.wings") as number[][]) paint.push(both(c, block(c, [x0!, y0!, z0!], [x1!, y1!, z1!], e)));
    const [pr, pt] = c.arr("frame.pin_head") as Vec2; dark.push(both(c, across(c, c.arr("boom.pivot") as Vec2, pr, t1, t1 + pt, c.p("fine.wheel"))));
    return [kit.part("machine_paint", ...paint), kit.part("machine_dark", ...dark)];
  },
  C_wheels: (c) => {
    const { kit } = c, R = c.p("wheel.radius"), w = c.p("wheel.width"), [bead, well, face] = c.arr("wheel.rim") as Vec3, r = c.p("wheel.shoulder"), n = c.p("fine.wheel"), z = R - c.p("wheel.squash"), back = -c.p("frame.wheelbase");
    const lay = (m: Mesh, x: number, y: number, out: number) => kit.translate(kit.rotate(m, [1, 0, 0], (-out * Math.PI) / 2), [x, y, z]);
    const tyre = () => turned(kit, rounded((c.p("fine.edges") ? [[bead, -w / 2], [R, -w / 2, r], [R, w / 2, r], [bead, w / 2]] : [[bead, -w / 2], [R, -w / 2], [R, w / 2], [bead, w / 2]]) as Corner[]), n), rim = () => turned(kit, [[0, -w / 2 + well], [bead, -w / 2 + well], [bead, w / 2 - well], [bead - face, w / 2 - well], [bead - face, face], [0, face]], n);
    const rubber: Mesh[] = [], steel: Mesh[] = [];
    for (const [x, list] of [[0, c.arr("wheel.front_at") as number[]], [back, c.arr("wheel.rear_at") as number[]]] as const) for (const at of list) for (const s of [-1, 1]) { rubber.push(lay(tyre(), x, s * at, s)); steel.push(lay(rim(), x, s * at, s)); }
    const [inner, outer] = c.arr("wheel.front_at") as Vec2; steel.push(both(c, across(c, [0, z], c.p("wheel.hub"), inner + face, outer - w / 2 + well, n)));
    return [kit.part("tyre_black", ...rubber), kit.part("rim_grey", ...steel)];
  },
  C_cab: (c) => {
    const { kit } = c, line = soft(c, c.arr("cab.outline")), half = c.p("cab.half"), post = c.p("cab.post"), e = edge(c), [low, high] = c.arr("cab.glass") as Vec2, xs = (c.arr("cab.outline") as number[][]).map((p) => p[0]!), x0 = Math.min(...xs), x1 = Math.max(...xs), z1 = Math.max(...(c.arr("cab.outline") as number[][]).map((p) => p[1]!)), z0 = Math.min(...line.map((p) => p[1]));
    const body = [block(c, [x0, -half, z0], [x1, half, low], e), block(c, [x0, -half, high], [x1, half, z1], e)], posts = [x0, x1 - post].flatMap((x) => [-half, half - post].map((y) => block(c, [x, y, low], [x + post, y + post, high])));
    const pane = post / 2, g = c.p("cab.pane"), glass = [block(c, [x0 + post, pane - half - g, low], [x1 - post, pane - half, high]), block(c, [x0 + post, half - pane, low], [x1 - post, half - pane + g, high]), block(c, [x0 + pane - g, post - half, low], [x0 + pane, half - post, high]), block(c, [x1 - pane, post - half, low], [x1 - pane + g, half - post, high])];
    const [sx, sw, sz, st, sb] = c.arr("cab.seat") as number[], seat = [block(c, [sx! - sw! / 2, -sw! / 2, sz! - st!], [sx! + sw! / 2, sw! / 2, sz!], st! / 4), block(c, [sx! - sw! / 2 - st!, -sw! / 2, sz! - st!], [sx! - sw! / 2, sw! / 2, sz! + sb!], st! / 4), block(c, [sx! - st!, -st!, low], [sx! + st!, st!, sz! - st!])];
    return [kit.part("cab_grey", ...body, ...posts), kit.part("glass_tint", ...glass), ...(c.p("fine.inside") ? [kit.part("machine_dark", ...seat)] : [])];
  },
};
