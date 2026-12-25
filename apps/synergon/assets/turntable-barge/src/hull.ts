// The barge: a box whose two ends rise from the bottom to the deck, drawn from its side view, and what stands on its deck.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { hoop } from "../../../generator/lattice.ts";

const deck = (c: Ctx) => c.p("hull.depth") - c.p("hull.draught");
/** How far the hull reaches from amidships at a height over its bottom: the same at both ends. */
const reach = (c: Ctx, up: number) => { const [rake, knee] = c.arr("hull.rake") as Vec2; return c.p("hull.length") / 2 - rake! * Math.max(0, 1 - up / knee!); };
/** A slice of the hull between two heights over the bottom. */
const slice = (c: Ctx, from: number, to: number): Mesh => {
  const { kit } = c, wide = c.p("hull.width"), knee = (c.arr("hull.rake") as Vec2)[1]!, ups = [from, ...(knee > from && knee < to ? [knee] : []), to], right = ups.map((u) => [reach(c, u), u - c.p("hull.draught")] as Vec2);
  return kit.translate(kit.rotate(kit.extrude([...right, ...right.slice().reverse().map(([x, z]) => [-x, z] as Vec2)], wide), [1, 0, 0], Math.PI / 2), [0, wide / 2, 0]);
};
const mirror = (c: Ctx, m: Mesh[]) => [...m, ...m.map((x) => c.kit.mirrorY(x))];
export const components: GroupModule["components"] = {
  // red under the waterline, blue over it; the deck is a plate of its own
  C_hull: (c) => { const line = c.p("hull.draught"), plate = c.p("hull.plate"); return [c.kit.part("hull_red", slice(c, 0, line)), c.kit.part("hull_blue", slice(c, line, c.p("hull.depth") - plate)), c.kit.part("deck_grey", slice(c, c.p("hull.depth") - plate, c.p("hull.depth")))]; },
  C_skegs: (c) => {
    const { kit } = c, [y, thick, long] = c.arr("skeg.size") as Vec3, [rake, knee] = c.arr("hull.rake") as Vec2, low = -c.p("hull.draught"), end = c.p("hull.length") / 2, x1 = -(end - rake!), x0 = x1 - long!, z = low + (long! / rake!) * knee!;
    return kit.part("hull_red", ...mirror(c, [kit.translate(kit.rotate(kit.extrude([[x0, low], [x1, low], [x0, z]], thick!), [1, 0, 0], Math.PI / 2), [0, y! + thick! / 2, 0])]));
  },
  C_bollards: (c) => {
    const { kit } = c, [y, r, high, apart, plate] = c.arr("bollards.size") as number[], n = c.p("fine.wheel"), z = deck(c), one = [kit.box(apart! + 4 * r!, 3 * r!, plate!), ...[-1, 1].flatMap((s) => [kit.translate(kit.cylinder(r!, high!, { segments: n }), [(s * apart!) / 2, 0, plate!]), kit.translate(kit.cylinder(r! + plate!, plate!, { segments: n }), [(s * apart!) / 2, 0, plate! + high!])])];
    return kit.part("fitting_black", ...mirror(c, (c.arr("bollards.at") as number[]).flatMap((x) => one.map((m) => kit.translate(m, [x, y!, z])))));
  },
  // old tyres on both sides against the quay, each on its two short chains
  C_fenders: (c) => {
    const { kit } = c, [r, t, down, first, step, count] = c.arr("fenders.size") as number[], n = c.p("fine.wheel"), y = c.p("hull.width") / 2, z = deck(c) - down!, b = t! / 4, tyre = kit.rotate(kit.revolve([[r! - t!, b], [r! - t! + b, 0], [r! - b, 0], [r!, b], [r!, t! - b], [r! - b, t!], [r! - t! + b, t!], [r! - t!, t! - b], [r! - t!, b]], { segments: n }), [1, 0, 0], -Math.PI / 2), chain = kit.box(b, b, down! - r! / 2);
    return kit.part("tyre_black", ...mirror(c, Array.from({ length: count! }, (_, i) => first! + i * step!).flatMap((x) => [kit.translate(tyre, [x, y, z]), ...[-1, 1].map((s) => kit.translate(chain, [x + (s * r!) / 2, y + b / 2, z + r! / 2]))])));
  },
  // two brackets at the bow for the two legs of a tow, and a roller guide before each at the deck's edge
  C_towing_brackets: (c) => {
    const { kit } = c, [x, y, long, wide, high, wall, pin] = c.arr("towing.bracket") as number[], [gx, gw, gh, gr] = c.arr("towing.guide") as number[], n = c.p("fine.wheel"), z = deck(c);
    const one = [kit.translate(kit.box(long!, wide!, wall!), [x!, y!, z]), ...[-1, 1].map((s) => kit.translate(kit.box(long!, wall!, high!), [x!, y! + (s * (wide! - wall!)) / 2, z + wall!])), kit.translate(kit.rotate(kit.translate(kit.cylinder(pin!, wide!, { segments: n }), [0, 0, -wide! / 2]), [1, 0, 0], Math.PI / 2), [x!, y!, z + (2 * high!) / 3]), ...[-1, 1].map((s) => kit.translate(kit.cylinder(gr!, gh!, { segments: n }), [gx!, y! + (s * gw!) / 2, z])), kit.translate(kit.box(3 * gr!, gw! + 3 * gr!, wall!), [gx!, y!, z + gh!])];
    return kit.part("fitting_black", ...mirror(c, one));
  },
  C_manholes: (c) => { const { kit } = c, [r, high, y] = c.arr("manholes.size") as Vec3; return kit.part("fitting_black", ...mirror(c, (c.arr("manholes.at") as number[]).map((x) => kit.translate(kit.cylinder(r!, high!, { segments: c.p("fine.wheel") }), [x, y!, deck(c)])))); },
  C_side_rails: (c) => {
    const { kit } = c, [from, to, high, post, inset] = c.arr("rails.size") as number[], [n, wires] = c.arr("rails.count") as Vec2, y = c.p("hull.width") / 2 - inset!, z = deck(c), long = to! - from!;
    return kit.part("steel_grey", ...mirror(c, [...Array.from({ length: n! + 1 }, (_, i) => kit.translate(kit.box(post!, post!, high!), [from! + (i * long) / n!, y, z])), ...Array.from({ length: wires! }, (_, i) => kit.translate(kit.box(long, post! / 3, post! / 3), [(from! + to!) / 2, y, z + (high! * (i + 1)) / wires! - post! / 3]))]));
  },
  // what the table runs on: a closed box with doors and a louvre, and the anchor winch
  C_power_unit: (c) => { const { kit } = c, [x, y, long, wide, high] = c.arr("power.box") as number[], [n, rib, thin] = c.arr("power.ribs") as Vec3, z = deck(c); return kit.part("unit_white", kit.translate(kit.box(long!, wide!, high!), [x!, y!, z]), ...[-1, 1].flatMap((s) => Array.from({ length: n! }, (_, i) => kit.translate(kit.box(rib!, thin!, high!), [x! - long! / 2 + ((i + 1 / 2) * long!) / n!, y! + s * (wide! + thin!) / 2, z])))); },
  C_anchor_winch: (c) => {
    const { kit } = c, [x, long, drum, flange, wide] = c.arr("winch.size") as number[], n = c.p("fine.wheel"), z = deck(c), axis = z + flange!, lay = (m: Mesh, y: number) => kit.translate(kit.rotate(m, [1, 0, 0], Math.PI / 2), [x!, y, axis]);
    return [kit.part("fitting_black", kit.translate(kit.box(long!, wide! + long! / 2, flange! / 4), [x!, 0, z]), ...[-1, 1].map((s) => kit.translate(kit.box(long! / 2, long! / 8, flange! * (3 / 4)), [x!, s * (wide! / 2 + long! / 6), z + flange! / 4])), ...[-1, 1].map((s) => lay(hoop(drum!, flange! * (3 / 4), -long! / 16, long! / 16, n), (s * wide!) / 2))), kit.part("steel_grey", lay(kit.translate(kit.cylinder(drum!, wide! + long! / 2, { segments: n }), [0, 0, -(wide! + long! / 2) / 2]), 0))];
  },
};
