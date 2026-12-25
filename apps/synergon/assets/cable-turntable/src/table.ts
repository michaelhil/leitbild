// The table: a ring of wheels on the ground, and on them the deck with its basket, its core and the cable in it. The sizes are params/table.toml's; a table of another size is
// the same functions with other numbers (assets/turntable-barge).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { hoop } from "../../../generator/lattice.ts";
import { around } from "../../../generator/skin.ts";

const outer = (c: Ctx) => c.p("table.diameter") / 2, round = (c: Ctx) => c.p("fine.round");
const wheels = (c: Ctx, f: (r: number, n: number) => Mesh) => (c.arr("wheels.rings") as Vec2[]).map(([r, n]) => f(r!, n!));
export const components: GroupModule["components"] = {
  // one ring of concrete with a rail plate for each ring of wheels
  C_foundation: (c) => { const [wide, high] = c.arr("foundation.size") as Vec2; return c.kit.part("concrete_plain", ...wheels(c, (r) => hoop(r - wide! / 2, r + wide! / 2, 0, high!, round(c)))); },
  C_wheels: (c) => {
    const { kit } = c, [r, wide] = c.arr("wheels.size") as Vec2, [long, thick] = c.arr("wheels.seat") as Vec2, foot = (c.arr("foundation.size") as Vec2)[1]!, top = c.p("deck.under"), n = c.p("fine.wheel");
    const wheel = kit.translate(kit.rotate(kit.cylinder(r!, wide!, { segments: n }), [0, 1, 0], Math.PI / 2), [-wide! / 2, 0, top - r!]), seat = [-1, 1].map((s) => kit.translate(kit.box(thick!, long!, top - r! - foot), [s * (wide! / 2 + thick!), 0, foot]));
    return [kit.part("steel_dark", ...wheels(c, (at, count) => around(kit, kit.translate(wheel, [at, 0, 0]), count))), kit.part("steel_grey", ...wheels(c, (at, count) => around(kit, kit.translate(kit.merge(seat), [at, 0, 0]), count)))];
  },
  // two drives beside the deck: a motor on a seat, its pinion at the deck's edge
  C_drives: (c) => {
    const { kit } = c, [gap, side, high, motor, tall] = c.arr("drives.size") as number[], [pin, teeth] = c.arr("drives.pinion") as Vec2, x = outer(c) + gap!, n = c.p("fine.wheel"), top = c.p("deck.top");
    const one = [kit.translate(kit.box(side!, side!, high!), [x + side! / 2, 0, 0]), kit.translate(kit.cylinder(motor!, tall!, { segments: n, bevel: motor! / 6 }), [x + side! / 2, 0, high!])], wheel = kit.translate(kit.cylinder(pin!, teeth!, { segments: n }), [x + pin!, 0, top]);
    const at = c.arr("drives.at") as number[]; return [kit.part("drive_blue", ...at.flatMap((a) => one.map((m) => kit.rotate(m, [0, 0, 1], a)))), kit.part("steel_dark", ...at.map((a) => kit.rotate(kit.translate(wheel, [side! / 2, 0, high! + tall! - top]), [0, 0, 1], a)))];
  },
  C_deck: (c) => {
    const { kit } = c, r = outer(c), low = c.p("deck.under"), top = c.p("deck.top"), [plate, edge, web, beams] = c.arr("deck.build") as number[], hole = c.p("core.radius") / 2, rays = kit.translate(kit.box(r - edge! - hole - web!, web!, top - plate! - low), [(r - edge! + hole + web!) / 2, 0, low]);
    return kit.part("steel_grey", hoop(hole, r, top - plate!, top, round(c)), hoop(r - edge!, r, low, top - plate!, round(c)), hoop(hole, hole + web!, low, top - plate!, round(c)), around(kit, rays, beams!));
  },
  // the basket: posts of two flanges and a web, hoops outside the posts' web, a box ring on top
  C_basket: (c) => {
    const { kit } = c, r = outer(c), z = c.p("deck.top"), top = c.p("basket.top"), [n, deep, wide, thin] = c.arr("basket.posts") as number[], hoops = c.arr("basket.hoops") as number[], [hw, hh] = c.arr("basket.hoop") as Vec2, ring = c.p("basket.ring"), high = top - ring - z;
    const post = [kit.translate(kit.box(thin!, wide!, high), [r - thin! / 2, 0, z]), kit.translate(kit.box(thin!, wide!, high), [r - deep! + thin! / 2, 0, z]), kit.translate(kit.box(deep! - 2 * thin!, thin!, high), [r - deep! / 2, 0, z])];
    return kit.part("yellow", ...post.map((m) => around(kit, m, n!)), ...hoops.map((h) => hoop(r - deep! - hw!, r - deep!, z + h, z + h + hh!, round(c))), hoop(r - deep! - hw!, r, top - ring, top, round(c)));
  },
  // the core the cable is laid round, with strips the cable slides on, and the column over it
  C_core: (c) => {
    const { kit } = c, r = c.p("core.radius"), z = c.p("deck.top"), top = c.p("core.top"), [n, wide, out] = c.arr("core.strips") as Vec3, [cr, ctop, cap, cz] = c.arr("core.column") as number[], cone = c.p("core.cone"), seg = round(c);
    return kit.part("yellow", kit.translate(kit.cylinder(r - out!, top - z, { segments: seg }), [0, 0, z]), around(kit, kit.translate(kit.box(2 * out!, wide!, top - z), [r - out!, 0, z]), n!), kit.translate(kit.cylinder(r - 2 * out!, cone, { segments: seg, radiusTop: cr! }), [0, 0, top]), kit.translate(kit.cylinder(cr!, ctop! - top - cone, { segments: c.p("fine.wheel") }), [0, 0, top + cone]), kit.translate(kit.cylinder(cap!, cz!, { segments: c.p("fine.wheel"), bevel: cz! / 4 }), [0, 0, ctop! - cz!]));
  },
  // the coil: a body with as many ridges on top as `fine` says, each a turn or some turns of the cable
  C_cable: (c) => {
    const [gap, high, ridge] = c.arr("cable.coil") as Vec3, n = c.p("fine.ridges"), a = c.p("core.radius") + gap!, [, deep] = c.arr("basket.posts") as Vec2, [hw] = c.arr("basket.hoop") as Vec2, b = outer(c) - deep! - hw! - gap!, z = c.p("deck.top"), top = z + high!, step = (b - a) / Math.max(1, n);
    const profile: Vec2[] = [[a, z], [b, z], ...Array.from({ length: n }, (_, i) => { const r = b - i * step; return [[r, top - ridge!], [r - step / 4, top], [r - (3 * step) / 4, top]] as Vec2[]; }).flat(), ...(n ? [[a, top - ridge!]] : [[b, top], [a, top]]) as Vec2[]];
    return c.kit.part("cable_black", c.kit.revolve([...profile, profile[0]!], { segments: round(c), crease: 20 }));
  },
};
