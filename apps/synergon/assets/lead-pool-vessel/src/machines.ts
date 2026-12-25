// The machines that hang from the lid: steam generators and lead pumps, one of each drawn open, the rest in outline. Sizes: params/machines.toml; places: params/lid.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { BIG, HAND, ROUGH, SMALL, eight, look, lathe, place, put, ring, steps, wall } from "./lib/shapes.ts";

/** How far the machine on this place is turned: its own X axis points outwards. */
const outwards = (c: Ctx, kind: "generator" | "pump", step: number) => (2 * step + (kind === "generator" ? 1 : 0)) * c.p("places.half");
const at = (c: Ctx, parts: Part[], kind: "generator" | "pump", list: number[]) => parts.map((p) => c.kit.part(p.material, ...list.map((i) => put(c.kit, p.mesh, place(c, kind, i), outwards(c, kind, i)))));
/** From where to where the insulation reaches, under the lid as inside a machine. */
const under = (c: Ctx): [number, number] => { const deep = c.p("lid.deep"); return [-deep - c.p("lid.insulation"), -deep - c.p("look.gap")]; };
/** Parts of the same material put together. */
const joined = (c: Ctx, parts: Part[]) => [...new Set(parts.map((p) => p.material))].map((m) => c.kit.part(m, ...parts.filter((p) => p.material === m).map((p) => p.mesh)));

/** What stands on the lid of a steam generator: flange, head, the stubs of its two pipes. */
function generatorHead(c: Ctx, seg = BIG, pipes = HAND): Part[] {
  const { k, e, soft, fillet, gap } = look(c), flange = (c.arr("places.generator") as Vec3)[2], [t, r, top] = c.arr("generator.head") as Vec3, [steam, feed, out, z, reach] = c.arr("generator.pipes") as number[];
  const stub = (q: number, long: number) => k.translate(k.rotate(ring(k, q * 0.5, q, r + gap, long, 0, pipes), [0, 1, 0], TAU / 4), [0, 0, z!]);
  return [k.part("generator_steel", steps(k, gap, [[flange, t]], e, seg), steps(k, t + gap, [[r, top]], seg === BIG ? fillet : e, seg)), k.part("pipe_steel", k.translate(stub(steam!, reach!), [0, -out!, 0]), k.translate(stub(feed!, reach!), [0, out!, 0]))];
}
/** The duct from a steam generator to the pump beside it, a quarter turn on from the pump's outward direction being the way round the vessel. Drawn where they stand. */
function duct(c: Ctx, step: number) {
  const k = c.kit, [half, z0, z1] = c.arr("generator.window") as Vec3, [t, slit] = c.arr("generator.duct") as Vec2, a = place(c, "generator", step), b = place(c, "pump", step), turn = Math.atan2(b[1] - a[1], b[0] - a[0]), far = Math.hypot(b[0] - a[0], b[1] - a[1]), ro = (c.arr("generator.shell") as Vec3)[0], well = (c.arr("pump.well") as Vec3)[0] + slit, w = half + t, g = c.p("look.gap");
  const from = (y: number) => Math.sqrt(ro * ro - y * y) + g, to = (y: number) => far - Math.sqrt(well * well - y * y), ys = Array.from({ length: SMALL + 1 }, (_, i) => -w + 2 * w * i / SMALL), deck: Vec2[] = [...ys.map((y): Vec2 => [to(y), y]), ...ys.slice().reverse().map((y): Vec2 => [from(y), y])];
  const flat = (o: Vec2[], z: number, high: number) => k.translate(k.extrude(o, high), [0, 0, z]), side = (y: number): Vec2[] => { const near = Math.min(Math.abs(y), Math.abs(y + t)); return [[from(near), y], [to(w), y], [to(w), y + t], [from(near), y + t]]; };
  return put(k, k.merge(flat(deck, z0 - t, t), flat(deck, z1, t), flat(side(half), z0, z1 - z0), flat(side(-w), z0, z1 - z0)), a, turn);
}
/** The head of a pump, closed; for one that is cut open also what is inside. */
function pump(c: Ctx, open: boolean): Part[] {
  const { k, e, soft, gap } = look(c), flange = (c.arr("places.pump") as Vec3)[2], [t, r1, z1, r2, z2, r3, z3] = c.arr("pump.head") as number[], [ro, ri, end] = c.arr("pump.well") as Vec3;
  if (!open) return [k.part("generator_steel", steps(k, end, [[ro, -gap]], 0, SMALL), steps(k, gap, [[flange, t!], [r1!, z1!]], e, ROUGH)), k.part("casing_paint", steps(k, z1! + gap, [[r2!, z2!]], e, ROUGH)), k.part("motor_paint", steps(k, z2! + gap, [[r3!, z3!]], e, ROUGH))];
  const skin = c.p("pump.skin"), [s0, s1, low, high] = c.arr("pump.shaft") as number[], [neck, tip] = c.arr("pump.neck") as Vec2, [wr, hub, w0, w1] = c.arr("pump.wheel") as number[], [b0, b1, body, bz, joint] = c.arr("pump.bowl") as number[], [fr, ft, fz] = c.arr("pump.flywheel") as Vec3, [st0, st1, sz0, sz1] = c.arr("pump.stator") as number[], rotor = c.p("pump.rotor");
  const [half, d0, d1] = c.arr("generator.window") as Vec3, a = place(c, "generator", 0), b = place(c, "pump", 0), towards = Math.atan2(a[1] - b[1], a[0] - b[0]), x = neck + gap;
  const shaft = lathe(k, [[0, w0!], [hub!, w0!, e], [hub!, w1! + soft], [s0!, low! + soft * 9], [s0!, high!], [neck, high! + soft * 6], [neck, tip], [0, tip], [0, high!], [s1!, high! - soft * 6], [s1!, low! + soft * 9], [0, low!]], BIG);
  const blade = k.translate(k.rotateRpy(k.box(wr! - hub! - gap * 9, skin, (w1! - w0!) * 1, {}), [TAU / 9, 0, 0]), [(wr! + hub!) / 2, 0, w0! + (w1! - w0!) / 5]);
  const box = (r: number, from: number, to: number) => lathe(k, [[x, from], [r, from, e], [r, to, e], [0, to], [0, to - skin], [r - skin, to - skin], [r - skin, from + skin], [x, from + skin]], BIG);
  const hood = (r: number, from: number, to: number) => lathe(k, [[x, from], [r, from, e], [r, to, e], [x, to], [x, to - skin], [r - skin, to - skin], [r - skin, from + skin], [x, from + skin]], BIG);
  return [
    k.part("generator_steel", wall(ri, ro, joint!, -gap, [{ at: towards, half, z0: d0, z1: d1 }], BIG), ring(k, x, flange, gap, t!, e, BIG), hood(r1!, t! + gap, z1!), lathe(k, [[b1!, w0! - soft], [b1!, joint! - soft], [b0!, joint! - gap, e], [b0!, end, e], [ri, end], [b1!, bz!]], BIG), lathe(k, [[0, bz! - soft * 9], [body!, bz!], [body! * 0.5, w0! - gap * 5], [0, w0! - gap * 5]], HAND)),
    k.part("shaft_steel", shaft, ...Array.from({ length: 5 }, (_, i) => k.rotate(blade, [0, 0, 1], i / 5 * TAU))),
    k.part("casing_paint", hood(r2!, z1! + gap, z2!)), k.part("shaft_steel", ring(k, x, fr, fz, fz + ft, e, BIG)),
    k.part("motor_paint", box(r3!, z2! + gap, z3!)), k.part("copper", ring(k, st1!, st0!, sz0!, sz1!, e, BIG)), k.part("shaft_steel", ring(k, x, rotor, sz0!, sz1!, e, BIG)), k.part("foil", ring(k, s0! + gap * 9, ri - gap * 4, ...under(c), 0, BIG)),
  ];
}
export const components: GroupModule["components"] = {
  C_steam_generator(c) {
    const { k, e, gap } = look(c), [ro, ri, low] = c.arr("generator.shell") as Vec3, [a0, a1] = c.arr("generator.open") as Vec2, top = c.p("generator.open_top"), [half, w0, w1] = c.arr("generator.window") as Vec3, [dh, d0, d1] = c.arr("barrel.duct") as Vec3, here = place(c, "generator", 0), next = place(c, "pump", 0), floor = c.p("generator.floor"), [z0, z1, bore] = c.arr("generator.deck") as Vec3;
    const windows = [{ at: Math.atan2(next[1] - here[1], next[0] - here[0]), half, z0: w0, z1: w1 }, { at: Math.atan2(-here[1], -here[0]), half: dh, z0: d0, z1: d1 }], [b0, b1, b2, b3] = c.arr("generator.bundle") as number[], tube = c.p("generator.tube"), [up, round] = c.arr("generator.rows") as Vec2, [cr, ci] = c.arr("generator.collector") as Vec2;
    const rings = Array.from({ length: up }, (_, i) => Array.from({ length: round }, (_, j) => { const r = b0! + tube + (b1! - b0! - 2 * tube) * j / (round - 1), z = b2! + tube + (b3! - b2! - 2 * tube) * i / (up - 1); return lathe(k, Array.from({ length: 6 }, (_, q): Vec2 => { const a = q / 6 * TAU; return [r + tube * Math.cos(a), z + tube * Math.sin(a)]; }), HAND); })).flat();
    const inside = [k.part("generator_steel", wall(ri, ro, low, top, windows, BIG, [a0, a1]), ring(k, ri, ro, top + gap, 0, 0, BIG), ring(k, bore, ri - gap * 4, z0, z1, 0, BIG), steps(k, low, [[ri - gap * 4, low + floor]], e, BIG)), k.part("tube_steel", ring(k, ci, cr, b2!, 0, 0, HAND), ...rings), k.part("foil", ring(k, cr + gap, ri - gap * 4, ...under(c), 0, BIG))].map((p) => k.part(p.material, put(k, p.mesh, here)));
    return joined(c, [...inside, k.part("generator_steel", duct(c, 0)), ...at(c, generatorHead(c), "generator", [0])]);
  },
  C_steam_generators(c) {
    const { k, e, gap } = look(c), [ro, , low] = c.arr("generator.shell") as Vec3, rest = eight.slice(1);
    return joined(c, [...at(c, [k.part("generator_steel", steps(k, low, [[ro, -gap]], 0, ROUGH)), ...generatorHead(c, ROUGH, SMALL)], "generator", rest), k.part("generator_steel", ...rest.map((i) => duct(c, i)))]);
  },
  C_pump: (c) => joined(c, at(c, pump(c, true), "pump", [0])),
  // the one across the vessel stands in the cut too, and is open like the first
  C_pumps: (c) => joined(c, [...at(c, pump(c, false), "pump", eight.filter((i) => i % 4)), ...at(c, pump(c, true), "pump", [4])]),
};
