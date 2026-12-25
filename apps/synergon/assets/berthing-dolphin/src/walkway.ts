// The walkway to the next dolphin or to land: two lattice girders that are its railings too, a grating between them, feet and a few steps at its far end.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bar, block, rail, spaced } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_walkway(c) {
    const k = c.kit, [a, b] = c.arr("walkway.span") as Vec2, y = c.p("walkway.half"), [floor, high] = c.arr("walkway.levels") as Vec2, [chord, post2, r] = c.arr("walkway.steel") as Vec3, bays = c.p("walkway.bays"), n = c.p("railing.corners"), low = floor - c.p("walkway.under"), at = spaced(a + chord / 2, b - chord / 2, bays + 1), mid = c.p("walkway.middle");
    const girders = [-1, 1].flatMap((s) => {
      const y0 = s > 0 ? y : -y - chord, y1 = y0 + chord, m = (y0 + y1) / 2;
      const slant = at.slice(1).map((x, i) => { const up = i % 2 === 0; return k.tubePath([[at[i]!, m, up ? low + chord : high - chord], [x, m, up ? high - chord : low + chord]], r, { segments: n }); });
      return [block(k, [a, b, y0, y1, low, low + chord]), block(k, [a, b, y0, y1, high - chord, high]), ...at.map((x) => block(k, [x - post2 / 2, x + post2 / 2, m - post2 / 2, m + post2 / 2, low + chord, high - chord])), rail(k, [m, mid], r / 2, a, b, n), ...slant];
    });
    const across = at.map((x) => block(k, [x - post2 / 2, x + post2 / 2, -y, y, low, low + chord]));
    return k.part("zinc_grey", ...girders, ...across);
  },
  C_walkway_deck(c) {
    const k = c.kit, [a, b] = c.arr("walkway.span") as Vec2, y = c.p("walkway.half"), floor = (c.arr("walkway.levels") as Vec2)[0], [thick, pitch, flat] = c.arr("walkway.grating") as Vec3, low = floor - thick;
    if (!(c.p("walkway.close") > 0)) return k.part("mesh_zinc", block(k, [a, b, -y, y, low, floor]));
    const n = Math.round((b - a) / pitch);
    return k.part("mesh_zinc", ...spaced(a + flat / 2, b - flat / 2, n + 1).map((x) => block(k, [x - flat / 2, x + flat / 2, -y + flat, y - flat, low, floor])), ...spaced(-y + flat / 2, y - flat / 2, c.p("walkway.bearers")).map((v) => block(k, [a, b, v - flat / 2, v + flat / 2, low, floor])));
  },
  C_walkway_feet(c) {
    const k = c.kit, [a, b] = c.arr("walkway.span") as Vec2, y = c.p("walkway.half"), low = (c.arr("walkway.levels") as Vec2)[0] - c.p("walkway.under"), deck = (c.arr("cap.levels") as Vec2)[1], [w, plate] = c.arr("walkway.foot") as Vec2, far = c.p("walkway.far"), chord = (c.arr("walkway.steel") as Vec3)[0];
    return k.part("zinc_grey", ...[-1, 1].flatMap((s) => { const m = s * (y + chord / 2); return [block(k, [a, a + w, m - w / 2, m + w / 2, deck, low]), block(k, [b - w, b, m - w / 2, m + w / 2, far + plate, low]), block(k, [b - w - w, b, m - w, m + w, far, far + plate])]; }));
  },
  C_walkway_steps(c) {
    const k = c.kit, [, b] = c.arr("walkway.span") as Vec2, a = (c.arr("walkway.span") as Vec2)[0], y = c.p("walkway.half"), floor = (c.arr("walkway.levels") as Vec2)[0], deck = (c.arr("cap.levels") as Vec2)[1], far = c.p("walkway.far"), [tread, thick] = c.arr("walkway.step") as Vec2, near = c.p("walkway.near_steps"), off = c.p("walkway.far_steps");
    // a step is a box open below, drawn as its tread and two sides
    const one = (x0: number, z: number, from: number) => [block(k, [x0, x0 + tread, -y, y, z - thick, z]), ...[-1, 1].map((s) => block(k, [x0, x0 + tread, s > 0 ? y - thick : -y, s > 0 ? y : thick - y, from, z - thick]))];
    return k.part("zinc_grey", ...Array.from({ length: near }, (_, i) => one(a - (i + 1) * tread, floor - (i + 1) * (floor - deck) / (near + 1), deck)).flat(), ...Array.from({ length: off }, (_, i) => one(b + i * tread, floor - (i + 1) * (floor - far) / (off + 1), far)).flat());
  },
};
