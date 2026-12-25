// The navigation lamps. Whoever lights a lamp lights every mesh of its part, so a part is its lens alone: half a round where a screen stands behind it, a whole one where it shines all round.
// The screens are wide enough to hide a lens from where its arc ends, 22.5 degrees abaft the beam for a masthead light and a sidelight.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { at, block, blocks, pair, posts } from "./lib/plain.ts";

const size = (c: Ctx) => c.arr("lamps.lens") as [number, number];
/** Half a round lens whose flat side stands at the place, facing a way round the mast (0 ahead, a quarter turn to port). */
const half = (c: Ctx, [s, y, z]: number[], facing: number): Mesh => { const k = c.kit, [r, h] = size(c), n = c.p("lamps.round"); return k.translate(k.rotate(k.extrude(Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (i / n - 0.5); return [r * Math.cos(a), r * Math.sin(a)] as Vec2; }), h), [0, 0, 1], facing), at(c, s!, y!, z!)); };
const whole = (c: Ctx, [s, y, z]: number[]): Mesh => { const [r, h] = size(c); return c.kit.translate(c.kit.cylinder(r, h, { segments: c.p("lamps.round") }), at(c, s!, y!, z!)); };
/** How far a screen right behind a lens must reach to its side, for one whose light ends a sixteenth of a turn past the screen's own line. */
const reach = (c: Ctx) => size(c)[0] / Math.tan(Math.PI / 8);

export const components: GroupModule["components"] = {
  C_lamp_mast_fore: (c) => c.kit.part("lamp_clear", half(c, c.arr("lamps.mast_fore"), 0)),
  C_lamp_mast_main: (c) => c.kit.part("lamp_clear", half(c, c.arr("lamps.mast_main"), 0)),
  C_lamp_side_port: (c) => c.kit.part("lamp_red", half(c, c.arr("lamps.side"), Math.PI / 2)),
  C_lamp_side_starboard: (c) => c.kit.part("lamp_green", c.kit.mirrorY(half(c, c.arr("lamps.side"), Math.PI / 2))),
  C_lamp_stern: (c) => c.kit.part("lamp_clear", half(c, c.arr("lamps.stern"), Math.PI)),
  C_lamp_anchor: (c) => c.kit.part("lamp_clear", ...(c.arr("lamps.anchor") as number[][]).map((p) => whole(c, p))),
  C_lamp_not_under_command: (c) => c.kit.part("lamp_red", ...(c.arr("lamps.red") as number[][]).map((p) => whole(c, p))),
  C_lamp_deck: (c) => c.kit.part("lamp_clear", ...blocks(c, "lamps.deck")),
  C_lamp_screens(c) {
    const k = c.kit, [r, h] = size(c), [long, t] = c.arr("lamps.board") as number[], w = reach(c);
    const behind = ([s, y, z]: number[], aft: number) => block(c, [aft > 0 ? s! - t! : s!, aft > 0 ? s! : s! + t!, y! - w, y! + w, z! - t!, z! + h + t!]);
    const [s, y, z] = c.arr("lamps.side") as number[];
    const side = pair(k, block(c, [s! - r, s! + long!, y! - t!, y!, z! - t!, z! + h + t!]), block(c, [s! - r - t!, s! - r, y! - t!, y! + r + w, z! - t!, z! + h + t!]));
    return k.part("gear_dark", behind(c.arr("lamps.mast_fore"), 1), behind(c.arr("lamps.mast_main"), 1), behind(c.arr("lamps.stern"), -1), ...side, ...posts(c, "lamps.poles", c.p("lamps.round")));
  },
};
