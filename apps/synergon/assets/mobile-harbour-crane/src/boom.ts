// The lattice boom is the portal slewing crane's, with this crane's numbers. Its own are the cylinder that pushes the boom up and the cable drum half way along it.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { across, along, lug } from "../../quay-gantry-crane/src/lib/steel.ts";
import { chordAt, components as shared } from "../../portal-slewing-crane/src/boom.ts";

const both = [1, -1];
/** An eye with a thick plate about the origin, its shank along X. */
const eye = (c: Ctx): Mesh => { const [t, r, shank, pr] = c.arr("cylinder.eye") as number[], [root] = c.arr("cylinder.root") as Vec2; return lug(c.kit, r!, pr! + c.p("boom.gap"), shank!, [-r! * root, r! * root], 0, t!, c.p("fine.eye")); };
export const components: GroupModule["components"] = {
  ...shared,
  C_cylinder_barrel: (c) => {
    const { kit: k } = c, [ro, ri, from, to] = c.arr("cylinder.barrel") as number[], [gr, gl] = c.arr("cylinder.gland") as Vec2, n = c.p("fine.round"), turn = (m: Mesh, x: number) => k.translate(k.rotate(m, [0, 1, 0], Math.PI / 2), [x, 0, 0]);
    return k.part("house_dark", eye(c), along(k, [from!, from! + ro!], 0, 0, ro!, n), turn(k.tube(ro!, ri!, to! - from! - ro!, { segments: n }), from! + ro!), turn(k.tube(gr, (c.arr("cylinder.rod") as Vec2)[0] + c.p("cylinder.play"), gl, { segments: n }), to!));
  },
  C_cylinder_rod: (c) => { const { kit: k } = c, [r, long] = c.arr("cylinder.rod") as Vec2, [, , shank] = c.arr("cylinder.eye") as number[]; return [k.part("house_dark", eye(c)), k.part("rod_bright", along(k, [shank!, long], 0, 0, r, c.p("fine.round")))]; },
  C_cylinder_bracket: (c) => {
    const { kit: k } = c, [x, z] = c.arr("cylinder.head") as Vec2, [t, r, , pr] = c.arr("cylinder.eye") as number[], [bt, br] = c.arr("cylinder.bracket") as Vec2, [, wide, low] = chordAt(c, 0, x / c.p("boom.length")), under = low - (c.arr("boom.bar") as Vec2)[0] - br, e = c.p("fine.eye"), steel: Mesh[] = [across(k, x, under, [-Math.abs(wide), Math.abs(wide)], br, c.p("fine.round"))];
    for (const s of both) steel.push(k.translate(k.rotate(lug(k, r!, pr!, z - under, [-r!, r!], s * (t! / 2 + bt), bt, e), [0, 1, 0], Math.PI / 2), [x, 0, z]));
    const half = t! / 2 + 2 * bt;
    return [k.part("boom_yellow", ...steel), k.part("steel_dark", across(k, x, z, [-half, half], pr!, e))];
  },
  C_cable_drum: (c) => {
    const { kit: k } = c, [x, y] = c.arr("drum.at") as Vec2, [, beside, z] = chordAt(c, 0, x / c.p("boom.length")), [r, hub, wide, t] = c.arr("drum.size") as number[], n = 2 * c.p("fine.round"), dark = [across(k, x, z, [y - wide! / 2, y + wide! / 2], hub!, n)], rims = both.map((s) => across(k, x, z, s > 0 ? [y + wide! / 2, y + wide! / 2 + t!] : [y - wide! / 2 - t!, y - wide! / 2], r!, n));
    const face = Math.abs(beside) + (c.arr("boom.bar") as Vec2)[0], inner = Math.abs(y) - wide! / 2 - t!, axle = across(k, x, z, y > 0 ? [face, inner] : [-inner, -face], hub! / 4, c.p("fine.round"));      // its axle stands on the chord's side
    return [k.part("rail_orange", ...rims), k.part("steel_dark", ...dark, axle)];
  },
};
