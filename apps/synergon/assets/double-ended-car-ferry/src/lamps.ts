// The lamps: round bodies where the lamp plan puts them, each touching the mast or roof that carries it; the deck's floodlights are flat
// boxes under the roof. Set 2 is set 1 end for end and side for side. A place is the top of a lamp's body.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { turned, type Vec3 } from "./lib/plain.ts";

const body = (c: Ctx, at: Vec3): Mesh => { const s = c.p("lamps.size"); return c.kit.translate(c.kit.cylinder(s / 2, s, { segments: c.p("lamps.sides") }), [at[0], at[1], at[2] - s]); };
const flood = (c: Ctx, at: Vec3): Mesh => { const [long, wide, high] = c.arr("lamps.flood") as Vec3; return c.kit.translate(c.kit.box(long, wide, high), [at[0], at[1], at[2] - high]); };
const many = (c: Ctx, key: string, make = body) => (c.arr(key) as unknown as Vec3[]).map((p) => make(c, p));
const beside = (c: Ctx, side: number) => { const [x, y, z] = c.arr("lamps.side") as Vec3; return body(c, [x, side * y, z]); };
const set = (first: boolean, make: (c: Ctx) => Mesh[], material: string) => (c: Ctx) => c.kit.part(material, ...make(c).map((m) => first ? m : turned(c.kit, m)));
export const components: GroupModule["components"] = {
  C_lamp_set_1_mast: set(true, (c) => many(c, "lamps.mast"), "lamp_clear"), C_lamp_set_2_mast: set(false, (c) => many(c, "lamps.mast"), "lamp_clear"),
  C_lamp_set_1_red: set(true, (c) => [beside(c, 1)], "lamp_red"), C_lamp_set_2_red: set(false, (c) => [beside(c, 1)], "lamp_red"),
  C_lamp_set_1_green: set(true, (c) => [beside(c, -1)], "lamp_green"), C_lamp_set_2_green: set(false, (c) => [beside(c, -1)], "lamp_green"),
  C_lamp_set_1_stern: set(true, (c) => [body(c, c.arr("lamps.stern") as Vec3)], "lamp_clear"), C_lamp_set_2_stern: set(false, (c) => [body(c, c.arr("lamps.stern") as Vec3)], "lamp_clear"),
  C_lamp_anchor: set(true, (c) => many(c, "lamps.anchor"), "lamp_clear"),
  C_lamp_not_under_command: set(true, (c) => many(c, "lamps.adrift"), "lamp_red"),
  C_lamp_deck: set(true, (c) => many(c, "lamps.deck", flood), "lamp_clear"),
};
