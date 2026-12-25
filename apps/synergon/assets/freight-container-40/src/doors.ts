// The door end: two leaves, each a frame with a pressed panel, hung at the posts and shut by two upright locking bars with their guides and a handle.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { block, outline, sheet, wave } from "./box.ts";

export const components: GroupModule["components"] = {
  C_doors: (c) => {
    const { hx, hy, high, side, over } = outline(c), { kit } = c, full = c.p("fine.inside"), e = c.p("box.edge") * full, both = (m: Mesh) => kit.merge(m, kit.mirrorY(m));
    const [px, , py] = c.arr("box.post") as number[], [, sill, header] = c.arr("box.end_rail") as number[], [face, thick, gap, frame] = c.arr("door.leaf") as number[], [r, off] = c.arr("door.bar") as number[], bars = c.arr("door.bars_at") as number[];
    // the leaves lie between sill and header, `face` behind the plane of the fittings; y runs from the middle to the post
    const x = -hx + face!, z0 = sill! + gap!, z1 = high - over - header! - gap!, y0 = gap! / 2, y1 = hy - side - py! - gap!, paint: Mesh[] = [], steel: Mesh[] = [];
    if (px! < face! + thick!) throw new Error("freight container: the doors are deeper than their posts");
    if (full) {
      for (const [a, b, p, q] of [[y0, y1, z0, z0 + frame!], [y0, y1, z1 - frame!, z1], [y0, y0 + frame!, z0 + frame!, z1 - frame!], [y1 - frame!, y1, z0 + frame!, z1 - frame!]]) paint.push(both(block(c, [x, a!, p!], [x + thick!, b!, q!], e)));
      // a door's ribs lie level, unlike the walls'
      paint.push(both(sheet(c, wave(z0 + frame!, z1 - frame!, c.arr("door.panel") as number[], c.p("fine.points")), c.p("box.sheet"), (z, d, j) => [x + c.p("box.set_back") + d, j ? y0 + frame! : y1 - frame!, z])));
      const [hw, hh, hd] = c.arr("door.hinge") as number[], n = c.p("door.hinges");
      for (let i = 0; i < n; i++) { const z = z0 + ((i + 0.5) * (z1 - z0)) / n; steel.push(both(block(c, [x - hd!, y1 - hw!, z - hh! / 2], [x, y1, z + hh! / 2], e))); }
    } else paint.push(both(block(c, [x, y0, z0], [x + thick!, y1, z1])));
    const [ends, kw, kh] = c.arr("door.keeper") as number[], [long, tall, deep, up] = c.arr("door.handle") as number[], guides = c.arr("door.guides_at") as number[];
    for (const at of bars) {
      const bar = kit.translate(kit.cylinder(r!, z1 - z0 + 2 * ends!, { segments: c.p("fine.round") }), [x - off!, at, z0 - ends!]); steel.push(both(bar));
      if (full) {
        for (const g of guides) steel.push(both(block(c, [x - off! + r!, at - kw! / 2, z0 + g * (z1 - z0) - kh! / 2], [x, at + kw! / 2, z0 + g * (z1 - z0) + kh! / 2])));
        const side1 = at === bars[0] ? 1 : -1; steel.push(both(block(c, [x - off! - r! - deep!, Math.min(at, at + side1 * long!), z0 + up!], [x - off! - r!, Math.max(at, at + side1 * long!), z0 + up! + tall!], e)));
      }
    }
    return [kit.part("paint", ...paint), kit.part("paint_bars", ...steel)];
  },
};
