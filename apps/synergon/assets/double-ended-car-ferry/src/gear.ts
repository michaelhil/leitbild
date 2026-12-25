// The rescue boat under its davit, and the two charging hatches, which slide along the side behind the shell.
// The davit: a post that narrows upward, an arm with a flat underside, a winch on the post. The boat: a hull with a pointed bow, a dark
// air-filled tube round it, a steering desk and an engine; it hangs by one wire under the arm's tip and is drawn about that point, on its keel.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "./lib/form.ts";
import { block, type Vec3 } from "./lib/plain.ts";

const hatch = (c: Ctx, inward: number) => {
  const k = c.kit, [a, b] = c.arr("hatch.along") as Vec2, [low, high] = c.arr("hatch.high") as Vec2, t = c.p("hatch.thick"), w = (b - a) / 2;
  return k.part("hull_blue", block(k, [-w, w, Math.min(0, inward * t), Math.max(0, inward * t), 0, high - low]));
};
export const components: GroupModule["components"] = {
  C_davit: (c) => {
    const k = c.kit, [r, high] = c.arr("davit.post") as Vec2, [reach, bar] = c.arr("davit.arm") as Vec2, [deep, behind, slim] = c.arr("davit.root") as Vec3, [wl, ww, wh, wz] = c.arr("davit.winch") as number[], n = c.p("davit.sides");
    const arm = k.loft([[behind, deep], [-reach - bar / 2, bar]].map(([x, d]) => [[x!, -bar / 2, high - bar], [x!, bar / 2, high - bar], [x!, bar / 2, high - bar + d!], [x!, -bar / 2, high - bar + d!]] as Vec3[]));
    return k.part("steel_dark", k.cylinder(r, high - bar, { segments: n, radiusTop: slim }), arm, block(k, [slim, slim + wl!, -ww! / 2, ww! / 2, wz!, wz! + wh!]));
  },
  C_rescue_boat: (c) => {
    const k = c.kit, [long, wide, high] = c.arr("boat.size") as Vec3, bar = (c.arr("davit.arm") as number[])[1]!, wire = bar / 4, [tube, up, n] = c.arr("boat.tube") as Vec3, [dl, dw, dh, dx] = c.arr("boat.desk") as number[];
    const rim = high * up, half = wide / 2 - tube, stations = c.arr("boat.hull") as unknown as Vec3[];
    // each section: keel, the turn of the bilge, the rim, and the same on the other side
    const hull = k.loft(stations.map(([x, b, rise]) => { const y = b * half, z = rise * rim; return [[x * long, 0, z], [x * long, y, z + (rim - z) / 2], [x * long, y, rim], [x * long, -y, rim], [x * long, -y, z + (rim - z) / 2]] as Vec3[]; }));
    const round = stations.map(([x, b]): Vec3 => [x * long, b * half, rim]), collar = k.tubePath([...round, [long / 2 - tube, 0, rim], ...round.slice().reverse().map(([x, y, z]): Vec3 => [x, -y, z])], tube, { segments: n });
    const desk = block(k, [dx! - dl! / 2, dx! + dl! / 2, -dw! / 2, dw! / 2, rim, rim + tube + dh!]), engine = block(k, [-long / 2, dl! / 2 - long / 2, -dw! / 4, dw! / 4, rim, rim + tube + dh! / 2]);
    return [k.part("boat_orange", hull), k.part("steel_dark", collar, desk, engine, block(k, [-wire, wire, -wire, wire, rim, c.p("boat.hang") - bar]))];
  },
  C_charging_hatch_port: (c) => hatch(c, -1),
  C_charging_hatch_starboard: (c) => hatch(c, 1),
};
