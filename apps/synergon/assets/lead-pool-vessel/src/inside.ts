// What stands inside the vessel: support plate, the places of the rods, reflector, shield, the rods, the level gauges; what is seen of the lid only from below or from near: its insulation and its bolts. Sizes: params/inside.toml, params/lid.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, pierced } from "../../../generator/skin.ts";
import { arcBlock } from "../../../generator/lattice.ts";
import { HAND, SMALL, WIDE, core, heads, holed, lathe, look, of, openings, place, put, ring, six } from "./lib/shapes.ts";

/** Once round the edge of all places together. */
function edge(c: Ctx): Vec2[] {
  const pitch = c.p("core.pitch"), key = ([x, y]: Vec2) => `${Math.round(x / pitch * 90)},${Math.round(y / pitch * 90)}`, sides = new Map<string, { from: string; to: Vec2; turn: string }>();
  for (const { at } of core(pitch)) { const o = six(pitch, at); o.forEach((a, i) => { const b = o[(i + 1) % 6]!, name = `${key(a)}|${key(b)}`, back = `${key(b)}|${key(a)}`; if (sides.has(back)) sides.delete(back); else sides.set(name, { from: key(a), to: b, turn: key(b) }); }); }
  const next = new Map([...sides.values()].map((s) => [s.from, s])), out: Vec2[] = []; let s = next.values().next().value!;
  do { out.push(s.to); s = next.get(s.turn)!; } while (out.length < next.size);
  return out;
}
export const components: GroupModule["components"] = {
  C_support_plate(c) { const [r, z0, z1] = c.arr("plate.disc") as Vec3, k = c.kit; return k.part("plate_steel", holed(k, r, core(c.p("core.pitch")).map((p) => ({ at: p.at, r: c.p("plate.hole"), n: SMALL })), z0, z1 - z0)); },
  C_rod_places(c) {
    const { k, gap } = look(c), [ro, ri] = c.arr("core.channel") as Vec2, [z0, z1, , , z4] = c.arr("core.heights") as number[], z = z4! - c.p("core.rim"), rim = ring(k, ri, ro, z, z4!, 0, HAND), one = k.merge(ring(k, ri, ro, z1!, z - gap, 0, HAND), k.translate(k.cylinder(c.p("core.foot"), z1! - z0! - gap, { segments: SMALL }), [0, 0, z0!]));
    // only the rim has the colour of the kind: a tube all in the rod's colour looks as if the rod were in
    return [k.part("guide_steel", ...of(c, "heavy", "light", "control").map((p) => put(k, one, p))), ...([["heavy", "rod_heavy"], ["light", "rod_light"], ["control", "rod_control"]] as const).map(([kind, colour]) => k.part(colour, ...of(c, kind).map((p) => put(k, rim, p))))];
  },
  // only those that stand in the cut: the others are hidden in their tubes
  C_rods(c) {
    const { k, soft } = look(c), [r, z0, z1] = c.arr("rods.absorber") as Vec3, [thin, top] = c.arr("rods.stem") as Vec2, one = lathe(k, [[0, z0], [r, z0, soft], [r, z1, soft], [thin, z1], [thin, top], [0, top]], HAND);
    return ([["heavy", "rod_heavy"], ["control", "rod_control"]] as const).map(([kind, colour]) => k.part(colour, ...of(c, kind).filter(([, y]) => Math.abs(y) < r).map((p) => put(k, one, p))));
  },
  C_reflector(c) {
    const k = c.kit, [r, z0, z1] = c.arr("reflector.ring") as Vec3, n = c.p("reflector.layers"), joint = c.p("reflector.joint"), high = (z1 - z0 - (n - 1) * joint) / n, block = pierced(k, Array.from({ length: WIDE }, (_, i): Vec2 => [r * Math.cos((i + 0.5) / WIDE * TAU), r * Math.sin((i + 0.5) / WIDE * TAU)]), [edge(c)], high);
    return k.part("reflector_steel", ...Array.from({ length: n }, (_, i) => k.translate(block, [0, 0, z0 + i * (high + joint)])));
  },
  C_shield(c) {
    const { k, gap } = look(c), [r0, r1, z0, z1] = c.arr("shield.ring") as number[], n = c.p("shield.blocks"), a = TAU / n, joint = c.p("shield.joint") / r1!, hoop = c.p("shield.hoop"), inner = (c.arr("barrel.r") as number[])[3]! + gap * 9;
    return k.part("shield_steel", ...Array.from({ length: n }, (_, i) => arcBlock(r0!, r1!, z0!, z1!, (i - 0.5) * a + joint / 2, (i + 0.5) * a - joint / 2, SMALL / 2)), ...[z0! + hoop, z1! - 2 * hoop].map((z) => ring(k, inner, r0! - gap * 3, z, z + hoop, 0, WIDE)));
  },
  C_level_gauges(c) {
    const { k, e, gap } = look(c), [r, low] = c.arr("lance.tube") as Vec2, [cr, high, first, step] = c.arr("lance.collar") as number[], one = k.merge(lathe(k, [[0, low], [r, low, e], [r, 0], [0, 0]], SMALL), ...Array.from({ length: c.p("lance.collars") }, (_, i) => ring(k, r + gap, cr!, first! + i * step!, first! + i * step! + high!, 0, SMALL)));
    return k.part("pipe_steel", ...(c.arr("places.gauges") as number[]).map((i) => put(k, one, place(c, "inner", i))));
  },
  C_lid_insulation(c) {
    const { k, gap } = look(c), deep = c.p("lid.deep"), t = c.p("lid.insulation"), [a, b, r0, r1] = c.arr("lid.insulation_r") as number[];
    return k.part("foil", holed(k, r1!, [{ at: [0, 0], r: r0!, n: WIDE }, ...openings(c)], -deep - t, t - gap), ring(k, a!, b!, -deep - t, -deep - gap, 0, WIDE));
  },
  C_lid_bolts(c) { const { k, gap } = look(c), [r, flats, high] = c.arr("lid.bolt") as Vec3; return k.part("fastener", heads(k, c.p("lid.bolts"), r, flats, high, gap, c.p("lid.bolt_at"))); },
};
