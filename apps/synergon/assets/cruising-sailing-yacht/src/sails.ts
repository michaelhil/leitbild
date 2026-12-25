// The two sails. Set, each is two flat panels that meet along a line from the head to the foot; put away, the mainsail is a bundle in its cover on the
// boom and the headsail a roll round its stay. Which form is there, the spec's `seen` says.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { level } from "./lib/boat.ts";

type Flat = [x: number, z: number];
/** A flat panel in the plane y = 0, as thick as the cloth is drawn. Its corners are told about the point `about`, and the frame is turned so that z runs along `up`. */
function panel(c: Ctx, corners: Flat[], about: Flat = [0, 0], up: Flat = [0, 1]): Mesh {
  const t = c.p("cloth.thick") / 2, l = Math.hypot(up[0], up[1]), ux = up[0] / l, uz = up[1] / l;
  const own = corners.map(([x, z]): Flat => { const dx = x - about[0], dz = z - about[1]; return [dx * uz - dz * ux, dx * ux + dz * uz]; });
  return c.kit.prism(own.map(([x, z]): Vec3 => [x, t, z]), own.map(([x, z]): Vec3 => [x, -t, z]));
}

/** The mainsail's corners in its own frame: front lower corner, where the fold meets the foot, aft corner, the back edge up to the head, the head's two corners. */
export function mainsail(c: Ctx) {
  const rake = c.p("mast.rake"), P = c.p("main.luff"), E = c.p("main.foot"), head = c.p("main.head"), fold = c.p("cloth.fold"), flat = (p: Vec3): Flat => [p[0], p[2]];
  const clew = flat(level(rake, E)), meet = flat(level(rake, E * fold)), top: Flat = [-head, P], run = [top[0] - clew[0], top[1] - clew[1]], long = Math.hypot(run[0]!, run[1]!);
  const back = (c.arr("main.roach") as Vec2[]).map(([share, out]): Flat => [clew[0] + run[0]! * share - (run[1]! / long) * out, clew[1] + run[1]! * share + (run[0]! / long) * out]);
  return { fore: [[0, 0], meet, top, [0, P]] as Flat[], aft: [meet, clew, ...back, top] as Flat[], meet, top };
}
/** The headsail's corners in its own frame, z up the stay: likewise. */
export function headsail(c: Ctx) {
  const fold = c.p("cloth.fold"), [behind, up] = c.arr("jib.clew") as Vec2, clew: Flat = [-behind, up], luff = c.p("stays.long") - 2 * c.p("jib.tack"), meet: Flat = [clew[0] * fold, clew[1] * fold], top: Flat = [0, luff];
  return { fore: [[0, 0], meet, top] as Flat[], aft: [meet, clew, top] as Flat[], meet, top, luff };
}
const along = (meet: Flat, top: Flat): Flat => [top[0] - meet[0], top[1] - meet[1]];

export const components: GroupModule["components"] = {
  C_mainsail_set: (c) => c.kit.part("sail_white", panel(c, mainsail(c).fore)),
  C_mainsail_aft: (c) => { const s = mainsail(c); return c.kit.part("sail_white", panel(c, s.aft, s.meet, along(s.meet, s.top))); },
  // the lowered sail in its cover: a bundle along the boom, higher at the mast
  C_mainsail_stowed: (c) => {
    const k = c.kit, rake = c.p("mast.rake"), [long, wide, h0, h1] = c.arr("main.stowed") as number[], [n, round] = c.arr("main.stowed_facets") as Vec2;
    const [, above] = c.arr("main.tack") as Vec2, thin = 1 / 12;   // its two ends are drawn in to a share of its height
    const rings = Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n, end = Math.sqrt(Math.sin(Math.PI * (thin + (1 - 2 * thin) * u))), high = (h0! + (h1! - h0!) * u) * end, [x, , z] = level(rake, long! * u);
      // the section stands across the boom: its width along y, its height along z
      return k.ring(k.ellipseOutline(wide! * end, high / 2, round), [x, 0, z + high / 2 - above], { rpy: [Math.PI / 2, 0, Math.PI / 2] });
    });
    return k.part("stripe_blue", k.loft(rings));
  },
  C_headsail_set: (c) => c.kit.part("sail_white", panel(c, headsail(c).fore)),
  C_headsail_aft: (c) => { const s = headsail(c); return c.kit.part("sail_white", panel(c, s.aft, s.meet, along(s.meet, s.top))); },
  // rolled round its stay, thickest a third up
  C_headsail_rolled: (c) => {
    const k = c.kit, s = headsail(c), [r0, r1, r2] = c.arr("jib.rolled") as number[], end = c.p("jib.tack");
    return k.part("sail_cover", k.tubePath([[0, 0, 0], [0, 0, end], [0, 0, s.luff / 3], [0, 0, s.luff - end], [0, 0, s.luff]], [r0! / 2, r0!, r1!, r2!, r2! / 2], { segments: c.p("jib.rolled_facets") }));
  },
};
