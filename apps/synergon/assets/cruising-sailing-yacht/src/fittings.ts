// What is fitted to the hull: rudders, engine with its drive leg, propeller, wheels on their pedestals, winches, and the plain inside.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { piece, type Wing } from "../../../generator/wing.ts";
import { hullOf } from "./lib/boat.ts";
import { bulkhead, insideAt } from "./lib/hull.ts";

const TURN = 2 * Math.PI, QUARTER = Math.PI / 2;

/** A rudder blade hanging from its stock, which is the node's z: a wing stood on its tip. */
function rudder(c: Ctx): Part {
  const k = c.kit, rows = c.arr("rudder.blade") as number[][];
  const wing: Wing = { sections: rows.map(([down, front, chord, thick]) => ({ y: down!, x: front!, z: 0, chord: chord!, thick: thick! })), camber: 0, points: c.p("rudder.facets") };
  return k.part("paint_bottom", k.rotate(piece(k, wing, { span: [rows[0]![0]!, rows.at(-1)![0]!] }), [1, 0, 0], -QUARTER));
}

/** A steering wheel, its axle the node's x: rim, spokes and hub. */
function wheel(c: Ctx): Part {
  const k = c.kit, [R, r] = c.arr("wheel.rim") as Vec2, [n, thin] = c.arr("wheel.spokes") as Vec2, [hr, hl] = c.arr("wheel.hub") as Vec2, [round, across] = c.arr("wheel.facets") as Vec2;
  // the rim: a circle turned about the axle, which the kit turns about z and a quarter turn lays along x
  const rim = k.rotate(k.revolve(Array.from({ length: across + 1 }, (_, i): Vec2 => [R + r * Math.cos((i / across) * TURN), r * Math.sin((i / across) * TURN)]), { segments: round }), [0, 1, 0], QUARTER);
  const spokes = Array.from({ length: n }, (_, i) => { const a = (i / n) * TURN; return k.tubePath([[0, 0, 0], [0, R * Math.cos(a), R * Math.sin(a)]], thin, { segments: 6 }); });
  return k.part("metal_bright", rim, spokes, k.translate(k.rotate(k.cylinder(hr, hl, { segments: 12 }), [0, 1, 0], QUARTER), [-hl / 2, 0, 0]));
}

export const components: GroupModule["components"] = {
  C_rudder_port: rudder,
  C_rudder_starboard: rudder,
  C_engine: (c) => {
    const k = c.kit, [x0, x1, half, z0, z1] = c.arr("engine.block") as number[], [at, chord, thick, top, axis] = c.arr("engine.leg") as number[], [long, r] = c.arr("engine.gear") as Vec2;
    const block = k.translate(k.box(x1! - x0!, 2 * half!, z1! - z0!, { bevel: half! / 8 }), [(x0! + x1!) / 2, 0, z0!]);
    const leg = k.translate(k.extrude(k.ellipseOutline(chord! / 2, thick! / 2, 12), top! - axis!), [at!, 0, axis!]);
    const gear = k.translate(k.rotate(k.revolve([[0, 0], [r, long / 8], [r, long * (3 / 4)], [r / 2, long], [0, long]], { segments: 12 }), [0, 1, 0], QUARTER), [at! - long / 2, 0, axis!]);
    return [k.part("engine_green", block), k.part("metal_dark", leg, gear)];
  },
  // two blades, drawn open as when the engine drives; the axle is the node's x
  C_propeller: (c) => {
    const k = c.kit, R = c.p("prop.radius"), [hr, hl] = c.arr("prop.hub") as Vec2, t = c.p("prop.thick"), outline = (c.arr("prop.blade") as Vec2[]).map(([r, w]): Vec2 => [w * hl, r * R]);
    const flat = k.translate(k.rotate(k.extrude(outline, t), [1, 0, 0], QUARTER), [0, t / 2, 0]);                    // in x and z, as thick as t across
    const blade = k.rotate(flat, [0, 0, 1], c.p("prop.pitch")), hub = k.translate(k.rotate(k.cylinder(hr, hl, { segments: 10, radiusTop: hr / 2 }), [0, 1, 0], -QUARTER), [0, 0, 0]);
    return k.part("bronze", hub, k.translate(blade, [-hl / 2, 0, 0]), k.translate(k.rotate(blade, [1, 0, 0], Math.PI), [-hl / 2, 0, 0]));
  },
  C_wheel_port: wheel,
  C_wheel_starboard: wheel,
  C_pedestals: (c) => {
    const k = c.kit, [x, y, z] = c.arr("wheel.at") as Vec3, [long, wide, ahead] = c.arr("wheel.pedestal") as number[], [sole] = c.arr("pit.levels") as number[], [hr] = c.arr("wheel.hub") as Vec2;
    const one = k.translate(k.roundedBox(long!, wide!, z + 2 * hr - sole!, wide! / 4, { segments: 3 }), [x + ahead!, y, sole!]);
    return k.part("hull_white", one, k.mirrorY(one));
  },
  C_winch: (c) => {
    const k = c.kit, one = k.revolve(c.arr("winch.shape") as Vec2[], { segments: c.p("winch.facets") });
    return k.part("metal_bright", (c.arr("winch.at") as Vec3[]).flatMap((p) => [k.translate(one, p), k.translate(one, [p[0], -p[1], p[2]])]));
  },
  // the cabin floor and two bulkheads: what a cut shows, no more
  C_inside: (c) => {
    const k = c.kit, h = hullOf(c), [x0, x1, z, t] = c.arr("inside.sole") as number[], n = c.p("inside.steps"), xs = Array.from({ length: n + 1 }, (_, i) => x0! + ((x1! - x0!) * i) / n);
    const edge = xs.map((x): Vec2 => [x, insideAt(h, x, z!)]), sole = k.translate(k.extrude([...edge.map(([x, y]): Vec2 => [x, -y]), ...edge.reverse()], t!), [0, 0, z! - t!]);
    return k.part("lining_wood", sole, (c.arr("inside.bulkheads") as number[]).map((x) => bulkhead(k, h, x, t!)));
  },
};
