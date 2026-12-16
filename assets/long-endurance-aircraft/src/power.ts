// The engine in its closed bay: a block with four cylinders, what is seen of it outside (two dark inlets, the exhaust), and the propeller with its cone.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { propeller, type Station } from "../../../generator/rotor.ts";
import { mix, turned } from "../../../generator/skin.ts";
import { row, side } from "./lib/hull.ts";
import { laid, pair, x } from "./lib/place.ts";

function engine(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("engine.corners"), bevel = c.p("engine.edge"), z = c.p("engine.axis"), four = (key: string) => c.arr("engine." + key) as [number, number, number, number];
  const [from, to, wide, high] = four("block"), [first, second, r, out] = four("barrels"), [ta, tb, tr, ty] = four("turbo"), [end, shaft] = c.arr("engine.shaft") as Vec2, block = k.translate(k.box(to - from, wide, high, { bevel }), [x(c, (from + to) / 2), 0, z - high / 2]);
  const barrels = [first, second].map((back) => k.translate(k.rotate(k.cylinder(r, out, { segments, bevel }), [1, 0, 0], -Math.PI / 2), [x(c, back), 0, z]));
  // a mesh that lies on the skin of each cheek, as high as it is drawn there
  const [ia, ib, low, top] = four("inlet"), [near, far] = c.arr("engine.inlet_out") as Vec2, n = c.p("engine.strips"), at = (back: number, off: number) => Array.from({ length: n + 1 }, (_, i): Vec3 => { const h = mix(low, top, i / n); return [x(c, back), side(c, row(c, back), h) + off, h]; });
  const inlet = k.loft([ia, ib].map((back) => [...at(back, near), ...at(back, far).reverse()]));
  const [sh, so] = c.arr("engine.slat") as Vec2, m = c.p("engine.slats"), edge = (back: number, h: number, off: number): Vec3 => [x(c, back), side(c, row(c, back), h) + off, h], slats = Array.from({ length: m }, (_, i) => { const h = mix(low, top, (i + .5) / m); return k.loft([ia, ib].map((back) => [edge(back, h - sh, near), edge(back, h + sh, near), edge(back, h + sh, far + so), edge(back, h - sh, far + so)])); });
  const [eb, ez, er, reach] = four("exhaust"), skin = row(c, eb).half + near, pipe = k.tubePath([[x(c, eb), -skin, ez], [x(c, eb), -skin - reach / 2, ez], [x(c, eb + er), -skin - reach + er / 2, ez], [x(c, eb + 2 * er), -skin - reach, ez], [x(c, eb + 2 * reach), -skin - reach, ez]], er, { segments });
  return [k.part("bare_alu", ...pair(k, ...slats), block, ...pair(k, ...barrels), laid(c, k.cylinder(tr, tb - ta, { segments, bevel }), ta, -ty, z), laid(c, k.cylinder(shaft, end - to + bevel, { segments }), to - bevel, 0, z), pipe), k.part("frame_black", ...pair(k, inlet))];
}
/** Drawn lying, its air going down; its joint sets it upright. Behind the disc its hub is a round cone that ends where the machine ends. */
function pusher(c: Ctx): Part[] {
  const k = c.kit, bolt = c.p("propeller.bolt"), reach = c.p("propeller.radius") - bolt, list = (key: string) => c.arr("propeller." + key) as number[], [chord, thick, behind] = ["chord", "thick", "behind"].map(list) as [number[], number[], number[]];
  const { blades, tips } = propeller(k, { stations: list("out").map((s, i): Station => [s * reach, chord[i]!, thick[i]!, behind[i]!]), pitch: list("pitch"), bolt, off: list("off"), hang: 0, tip: c.p("propeller.tip"), way: 1, points: c.p("propeller.points"), soft: c.p("propeller.soft") });
  const [r, ahead, rear] = list("hub") as Vec3, [neck, long] = list("collar") as Vec2, end = c.p("layout.length") - c.p("propeller.back"), n = 8, cone = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = (Math.PI * i) / (2 * n); return [i ? r * Math.sin(a) : 0, -rear - (end - rear) * Math.cos(a)]; }), rest = (m: Mesh) => k.rotate(m, [0, 0, 1], c.p("propeller.rest"));
  return [k.part("rotor_black", ...blades.map(rest), turned(k, [...cone, [r, ahead], [neck, ahead], [neck, ahead + long], [0, ahead + long]], c.p("propeller.corners"))), k.part("blade_yellow", ...tips.map(rest))];
}

export const components: GroupModule["components"] = { C_engine: engine, C_propeller: pusher };
