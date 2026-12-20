// The chest compression device, stowed on its own feet: a round hood with its keys on the top, which leans to the front; two straight legs
// that slide in sleeves and swing on the hood's sides; under the hood the piston with a flat pad; behind it the back plate that goes under
// the patient. z = 0 is the shelf; it looks at the side door.
import type { Ctx } from "../../../../generator/assemble.ts";
import { bellowsProfile, box, cylinder, merge, place, rotate, shade, type Mesh, type Part } from "../../../../generator/kit.ts";
import type { Vec3 } from "../../../../generator/math.ts";
import { dense, panel, ribbon, softRect, type Surface } from "../../../../generator/panels.ts";
import { face, keys, plate, sizes, strand, turned } from "./devices-parts.ts";

export function compressor(c: Ctx): Part[] {
  const { n, a, l } = sizes(c, "compressor"), k = c.kit, y = n("depth_place"), up = (m: Mesh, z: number) => place(m, [0, y, z]), both = (f: (s: number) => Mesh) => [-1, 1].map(f);
  // the hood turned round its axis; above the top of its straight side it leans, the front lower
  const profile = l("hood"), [sides, tilt] = [n("hood_sides"), n("hood_tilt")], R = Math.max(...profile.map(([r]) => r!)), shoulder = Math.max(...profile.filter(([r]) => r === R).map(([, z]) => z!));
  const round = turned(profile, sides), lean = Math.tan(tilt), pts = Array.from({ length: round.positions.length / 3 }, (_, i): Vec3 => { const [px, py, pz] = round.positions.slice(3 * i, 3 * i + 3) as Vec3; return [px, y + py, pz + (pz >= shoulder ? lean * py : 0)]; });
  const hood = shade(pts, round.indices, { orient: true }), top = face(y, profile.at(-1)![1]!, Math.PI / 2 - tilt), front = a("panel"), z0 = profile[0]![1]!;
  // a leg: a sleeve on a pin in the hood's side, and the narrower leg that slides out of it; a claw at its foot
  const [legX, foot, slide, high] = a("leg_at"), bar = ([w, t, q]: number[]) => softRect(-t! / 2, -w! / 2, t! / 2, w! / 2, q!, 2), leg = (s: number, z: [number, number], section: number[]) => strand([[s * legX!, y, z[0]], [s * legX!, y, z[1]]], bar(section), [1, 0, 0]);
  const legs = both((s) => merge(leg(s, [slide!, high!], a("sleeve")), leg(s, [foot!, slide! + a("sleeve")[0]! / 4], a("leg"))));
  const [hr, hl, hz] = a("hinge"), hinges = both((s) => place(rotate(cylinder(hr!, hl!, { segments: 12, bevel: hr! / 6 }), [0, 1, 0], Math.PI / 2), [s > 0 ? R - hl! / 3 : -R - (2 * hl!) / 3, y, hz!]));
  const [cw, ct] = a("claw"), claws = both((s) => place(box(ct!, cw!, foot!, { bevel: ct! / 5 }), [s * legX!, y, 0]));
  const [br, bh, folds, deep, bsides] = a("bellows"), bellows = up(turned(bellowsProfile(br!, br!, bh!, folds!, deep!), bsides!, 30), z0 - bh!), [sr, sh] = a("shaft"), shaft = up(cylinder(sr!, sh!, { segments: bsides! }), z0 - bh! - sh!), pad = up(turned(l("pad"), bsides!), z0 - bh! - sh!);
  // the back plate is bent a little, so that it lies round a back
  const [pw, p0, p1, pt, py, bow, pn, pr] = a("plate"), bent: Surface = (p, q, e) => [p, y + py! - bow! * (1 - ((2 * p) / pw!) ** 2) - e, q], slab = panel(dense(softRect(-pw! / 2, p0!, pw! / 2, p1!, pr!, 3), (p1! - p0!) / pn!), bent, 0, pt!, { rings: 2, bevel: pt! / 5 });
  // the battery is slid into the hood from the front: its end is seen, curved as the hood
  const [bw, bh2, bz, out] = a("battery"), drum: Surface = (p, q, e) => [(R + e) * Math.sin(p / R), y - (R + e) * Math.cos(p / R), q], battery = ribbon(dense([[-bw! / 2, bz! + bh2! / 2], [bw! / 2, bz! + bh2! / 2]], bw! / 6, true), bh2!, drum, -out!, out!);
  return [
    k.part("case_grey", merge(hood, legs, shaft, keys(top, a("keys"), front[5]!), keys(top, a("lamps"), front[5]!, box))),
    k.part("trim_dark", merge(hinges, claws, bellows, pad, slab, plate(top, front), battery)),
  ];
}
