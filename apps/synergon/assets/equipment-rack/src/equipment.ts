// Equipment cabinet, group "equipment": the plinth on its feet, the cabinet with its side panels and its top with the air outlet, and
// the front door with its air inlet, handle and hinges. Frame: Z up, the floor at z = 0; the back stands on the wall at x = 0 and the
// door faces -X.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { about, band, feet, high, hinges, inner, louvre, plate, swingHandle, tray, up, type Rect } from "../../../generator/enclosure.ts";

/** The cabinet's sizes: its width, where its front (without the door) and the door's face are off the wall, the plinth's top, and the door. */
function shape(c: Ctx) {
  const p = (key: string) => c.p("rack." + key), W = p("width"), face = p("depth"), front = face - p("door_thickness"), base = p("plinth_height"), H = p("height");
  return { p, W, H, face, front, base, door: inner([-W / 2, base, W / 2, H], p("door_gap")), corner: p("corner"), bevel: p("bevel"), sides: p("round_sides"), share: p("slat_share") };
}

export const components: GroupModule["components"] = {
  // Plinth, set in from the cabinet's faces, on four levelling feet.
  C_rack_plinth(c) {
    const k = c.kit, { p, W, face, base, bevel, sides } = shape(c), i = p("plinth_inset"), [radius, tall, inset] = c.arr("rack.foot") as number[], y = W / 2 - i - inset!;
    const stands = feet([[-i - inset!, y], [-i - inset!, -y], [-face + i + inset!, y], [-face + i + inset!, -y]], radius!, tall!, sides);
    return [k.part("plinth_dark", plate([-(W / 2 - i), tall!, W / 2 - i, base], 0, i, face - i, bevel, 0)), k.part("metal_bright", stands)];
  },
  // Cabinet: the carcass, a removable pressed panel on each side, the top cover with the air outlet's louvre in its sunk field, and the dark
  // seal the door closes on. The cabinet is served from the front and blows its air out at the top.
  C_rack_body(c) {
    const k = c.kit, { p, W, H, front, base, door, corner, bevel, share } = shape(c), [skin, margin, edge, sunk] = c.arr("rack.side_panel") as number[], [cover, rim, sink] = c.arr("rack.top") as number[], half = W / 2 - skin!;
    const carcass = plate([-half, base, half, H - cover!], corner, 0, front, bevel), top = up(tray(about(0, -front / 2, 2 * half, front), corner, H - cover!, H, bevel, rim!, sink!));
    const left = k.rotate(tray([-front + margin!, base + margin!, -margin!, H - cover! - margin!], corner, half, W / 2, skin! / 3, edge!, sunk!), [0, 0, 1], -Math.PI / 2);
    const [fw, fd, fx] = c.arr("rack.fan_outlet") as number[], out = louvre(about(0, -fx!, fw!, fd!), 0, H - sink!, p("fan_slats"), share, c.arr("rack.fan_frame"), 0);
    const [inset, width] = c.arr("rack.door_seat") as number[];
    return [k.part("cabinet_grey", carcass, top, left, k.mirrorY(left), up(out.frame), up(out.slats)), k.part("trim_dark", band(inner(door, inset!), corner, width!, front, front + p("door_gap")), up(out.back))];
  },
  // Front door: a pressed leaf with a rim, the louvred air inlet low on it, a swing handle with its lock on the free edge and three
  // hinges on the other.
  C_rack_door(c) {
    const k = c.kit, { p, W, face, front, base, door, corner, bevel, sides, share } = shape(c), [rim, sink] = c.arr("rack.door_rim") as number[], field = face - sink!;
    const [gw, gh, gz] = c.arr("rack.grille") as number[], inlet = louvre(about(0, base + gz! + gh! / 2, gw!, gh!), bevel, field, p("grille_slats"), share, c.arr("rack.grille_frame"));
    const [hd, hw, hh, hy, hz] = c.arr("rack.handle") as number[], pad: Rect = about(hy!, base + hz! + hh! / 2, hw!, hh!), handle = swingHandle(pad, field, sink! + p("handle_pad"), sink! + hd!, p("handle_lever"), sides);
    const [hr, hl] = c.arr("rack.hinge") as number[], barrels = hinges(W / 2 - hr!, front + p("door_gap") + hr!, (c.arr("rack.hinge_levels") as number[]).map((s) => door[1] + s * high(door)), hr!, hl!, sides);
    return [k.part("door_grey", tray(door, corner, front + p("door_gap"), face, bevel, rim!, sink!), inlet.frame, inlet.slats), k.part("trim_dark", inlet.back, handle.pad, handle.lever), k.part("metal_bright", handle.cylinder, barrels)];
  },
};
