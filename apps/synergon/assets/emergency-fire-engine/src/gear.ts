// What puts fires out: tank, pump, hose reel. All of it is behind the hatch or in the body.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { turned } from "../../../generator/skin.ts";
import { across, ahead, block, blocks, pair, six } from "../../../generator/lorry-cab.ts";

type Five = readonly [number, number, number, number, number];
export const components: GroupModule["components"] = {
  C_water_tank: (c) => c.kit.part("tank_white", block(c.kit, six(c, "tank.block"), c.p("tank.corner"))),
  C_pump(c) {
    const k = c.kit, n = c.p("pump.corners"), e = c.p("body.edge"), [a, b, r, z] = c.arr("pump.case") as unknown as [number, number, number, number], [o0, o1] = c.arr("pump.outlet") as Vec2, along = (r: number, x0: number, x1: number, y: number, z: number, bevel = 0): Mesh => k.translate(ahead(k, k.cylinder(r, x1 - x0, { segments: n, bevel })), [x0, y, z]), panel = six(c, "pump.panel");
    return [k.part("fire_red", along(r, a, b, 0, z, 3 * e), ...blocks(c, "pump.foot", e)), k.part("rim_grey", ...(c.arr("pump.outlets") as unknown as Vec3[]).flatMap(([y, z, r]) => [along(r, o0, o1, y, z, r / 6), along(.7 * r, o1, y ? o1 + .03 : a, y, z)]), block(k, panel, e / 2)),
      k.part("trim_dark", ...(c.arr("pump.dials") as unknown as Vec3[]).map(([y, z, r]) => along(r, panel[0] - c.p("pump.dial"), panel[0], y, z)))];
  },
  C_hose_reel(c) {
    const k = c.kit, n = c.p("pump.corners"), [x, z] = c.arr("reel.at") as Vec2, [r, wide, disc, thin] = c.arr("reel.drum") as unknown as [number, number, number, number], turns = c.p("reel.turns"), s = wide / turns, hose = turned(k, [[0, 0], ...Array.from({ length: turns }, (_, i): Vec2[] => [[r - s / 3, i * s], [r, (i + .3) * s], [r, (i + .7) * s]]).flat(), [r - s / 3, wide], [0, wide]], n), [n0, n1, ny, nr, nz] = c.arr("reel.nozzle") as unknown as Five;
    const stand = (m: Mesh, y: number) => k.translate(across(k, m), [x, y, z]);
    return [k.part("fire_red", stand(hose, -wide / 2)), k.part("rim_grey", stand(k.cylinder(disc, thin, { segments: n }), wide / 2), stand(k.cylinder(disc, thin, { segments: n }), -wide / 2 - thin), ...pair(k, ...blocks(c, "reel.feet")), k.translate(ahead(k, k.cylinder(nr, n1 - n0, { segments: n })), [n0, ny, nz]))];
  },
};
