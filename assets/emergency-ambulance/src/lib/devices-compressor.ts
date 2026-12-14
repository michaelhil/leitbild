// The chest compression device, stowed on its own feet: an arch of a housing and two legs, under it the piston with its suction cup,
// behind it the back plate that goes under the patient. z = 0 is the shelf; it looks at the side door.
import type { Ctx } from "../../../../generator/assemble.ts";
import { bellowsProfile, box, cylinder, merge, place, rotate, type Mesh, type Part } from "../../../../generator/kit.ts";
import type { Vec3 } from "../../../../generator/math.ts";
import { dense, panel, softRect, type Surface } from "../../../../generator/panels.ts";
import { rounded, type Corner } from "../../../../generator/skin.ts";
import { face, flow, keys, pillow, plate, sizes, strand, turned } from "./devices-parts.ts";

export function compressor(c: Ctx): Part[] {
  const { n, a, l } = sizes(c, "compressor"), k = c.kit, y = n("depth_place"), up = (m: Mesh, z: number) => place(m, [0, y, z]), both = (f: (s: number) => Mesh) => [-1, 1].map(f);
  const levels = l("housing_levels"), d = levels.at(-1)![1]!, z0 = l("housing")[0]![1]!, on = face(y - d / 2, 0), housing = face(y + d / 2, 0).put(pillow(rounded(l("housing") as Corner[]), levels), 0, 0);
  const [legW, legT, corner] = a("leg"), section = softRect(-legW! / 2, -legT! / 2, legW! / 2, legT! / 2, corner!, 2), path = (s: number) => flow(l("leg_path").map(([x, z]): Vec3 => [s * x!, y, z!]), 2);
  const legs = both((s) => strand(path(s), section, [0, 1, 0])), [hr, hl, hx, hz] = a("hinge"), hinges = both((s) => place(rotate(cylinder(hr!, hl!, { segments: 12, bevel: hr! / 6 }), [1, 0, 0], Math.PI / 2), [s * hx!, y + hl! / 2, hz!]));
  const [cw, ct, cz0, cz1] = a("claw"), claws = both((s) => place(box(ct!, cw!, cz1! - cz0!, { bevel: ct! / 5 }), [s * l("leg_path")[0]![0]!, y, cz0!]));
  const [br, bh, folds, deep, sides] = a("bellows"), bellows = up(turned(bellowsProfile(br!, br!, bh!, folds!, deep!), sides!, 30), z0! - bh!), [sr, sh] = a("shaft"), shaft = up(cylinder(sr!, sh!, { segments: sides! }), z0! - bh! - sh!), cup = up(turned(l("cup"), sides!), z0! - bh! - sh!);
  // the back plate is bent a little, so that it lies round a back
  const [pw, p0, p1, pt, py, bow, pn, pr] = a("plate"), bent: Surface = (p, q, e) => [p, y + py! - bow! * (1 - ((2 * p) / pw!) ** 2) - e, q], slab = panel(dense(softRect(-pw! / 2, p0!, pw! / 2, p1!, pr!, 3), (p1! - p0!) / pn!), bent, 0, pt!, { rings: 2, bevel: pt! / 5 });
  const front = a("panel"), [bw, bd, bh2, top] = a("battery"), battery = place(box(bw!, bd!, bh2!, { bevel: bh2! / 8 }), [0, y, top! - bh2!]);
  return [
    k.part("case_light", merge(legs, shaft, cup, plate(on, front))),
    k.part("trim_dark", merge(housing, hinges, claws, bellows, slab, keys(on, a("keys"), front[5]!), keys(on, a("lamps"), front[5]!, box), battery)),
  ];
}
