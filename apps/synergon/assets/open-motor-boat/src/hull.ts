// Hull, deck moulding and rubbing strake: three closed bodies on the same stations, so that they touch along the sheer and nowhere run into each other.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { bends, rounded, type Corner } from "../../../generator/skin.ts";
import { form } from "./lib/form.ts";

const port = (x: number) => ([y, z]: Vec2): Vec3 => [x, y, z], starboard = (x: number) => ([y, z]: Vec2): Vec3 => [x, -y, z];
/** A closed ring round the boat at x from two lines of the port half, both from outboard to the middle: the upper or outer one, and the one under or inside it. */
const round = (x: number, over: Vec2[], under: Vec2[]): Vec3[] => [...over.map(port(x)), ...over.slice(0, -1).reverse().map(starboard(x)), ...under.map(starboard(x)), ...under.slice(0, -1).reverse().map(port(x))];

export const components: GroupModule["components"] = {
  C_hull: (c) => {
    const f = form(c), { kit } = c, crease = c.p("fine.crease"), x0 = f.aft, n = f.inner(x0), zs = n[0]![1], thick = c.p("hull.transom_thick"), cut = c.p("hull.notch"), seat = f.keel(x0) + c.p("engine.transom_height");
    const shell = kit.loft(f.stations.map((x) => round(x, f.outer(x), f.inner(x))), { crease });
    // the transom fills the shell's aft end and stands up to the quarter decks' upper side; the engine sits in the cut of its upper edge
    const top = zs + (c.arr("deck.shell") as number[])[0]!, ys = f.outer(x0)[0]![0], plate: Vec2[] = [...n, ...n.slice(0, -1).reverse().map(([y, z]): Vec2 => [-y, z]), [-ys, zs], [-ys, top], [-cut, top], [-cut, seat], [cut, seat], [cut, top], [ys, top], [ys, zs]], transom = kit.loft([x0, x0 + thick].map((x) => plate.map(([y, z]): Vec3 => [x, y, z])), { crease });
    const [long, near, far, low, high, corner] = c.arr("hull.platform") as number[], step = kit.translate(kit.extrude(rounded([[x0, near, 0], [x0, far, 0], [x0 - long, far, corner], [x0 - long, near, corner]] as Corner[]), high! - low!, { bevel: c.p("hull.platform_edge") }), [0, 0, low!]);
    const [e0, e1, stands, er, eb] = c.arr("hull.towing_eye") as number[], eye = kit.tubePath(bends(([[-stands!, e0!], [stands!, e0!], [stands!, e1!], [-stands!, e1!]] as Vec2[]).map(([x, z]): Vec3 => [f.stem + x, 0, z]), eb!), er!, { segments: (c.arr("small.faces") as Vec2)[1] });
    return [kit.part("gelcoat", f.raked(kit.merge(shell, transom, step, kit.mirrorY(step)), crease)), kit.part("steel_bright", eye)];
  },
  C_deck: (c) => {
    const f = form(c), { kit } = c, [cap, thick, rim, gap] = c.arr("deck.shell") as [number, number, number, number], [well, slope] = c.arr("deck.well") as Vec2, levels = c.arr("deck.levels") as number[][];
    const level = (x: number) => (levels.findLast((r) => r[0]! <= x) ?? levels[0]!).slice(1) as Vec2;
    const ring = (x: number): Vec3[] => {
      const [ys, zs] = f.sheer(x), top = zs + cap, d = Math.min(thick, ys / 8), yg = ys - Math.min(rim, ys / 2), edge = (z: number) => z < top ? Math.min(yg, f.inside(x, z - d) - d - gap, f.inside(x, z - d - gap) - d) : yg - d / 2;
      // the upper side steps where the levels say; the underside steps a wall's thickness later, so that an upright wall is as thick as the rest
      const [f0, c0] = level(x), near = [x - d, x, x + d].map(level), zf = Math.min(f0, top), zc = Math.min(c0, zf), uf = Math.min(top, ...near.map((l) => l[0])), uc = Math.min(uf, ...near.map((l) => l[1]));
      const yb = edge(zf), ub = Math.min(edge(uf), yb), yw = Math.min(well, ub / 2), e = Math.min(slope, ub / 6);
      if (!(ub > yw + e + d)) throw new Error(`open-motor-boat: no room for the deck at x ${x}`);
      return round(x, [[ys, top], [yg, top], [yb, zf], [yw + e, zf], [yw, zc], [0, zc]], [[ys, zs], [yg + d, zs], [ub + d, uf - d], [yw + e + d, uf - d], [yw + d, uc - d], [0, uc - d]]);
    };
    // with the moulding: the bench's back cushion, and the plate behind the lantern that hides it from astern
    const [bx, bz, bt, bw, bh] = c.arr("bench.back") as number[], back = kit.translate(softBox(bt!, bw!, bh!, c.p("seats.round") * 0.75, c.p("fine.turn")), [bx!, 0, bz!]);
    const [sw, st, sh] = c.arr("lantern.screen") as Vec3, screen = f.stand(kit.box(st, sw, sh), c.p("lantern.at") - (c.arr("lantern.size") as number[])[0]! / 2 - st, 0);
    return [kit.part("gelcoat", f.raked(kit.loft(f.stations.slice(1).map(ring), { crease: c.p("fine.crease") }), c.p("fine.crease"))), kit.part("cushion_grey", back), kit.part("strake_dark", screen)];
  },
  C_rubbing_strake: (c) => {
    const f = form(c), { kit } = c, [down, up, wide] = c.arr("strake.size") as Vec3, side = (s: number) => (x: number): Vec3 => { const [ys, zs] = f.sheer(x); return [x, s * ys, zs]; };
    const line = [...f.stations.map(side(-1)), ...f.stations.slice().reverse().map(side(1))], end = line.length - 1;
    const rings = line.map((p, i): Vec3[] => { const a = line[Math.max(i - 1, 0)]!, b = line[Math.min(i + 1, end)]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / len * wide, ny = -(b[0] - a[0]) / len * wide; return [[p[0], p[1], p[2] - down], [p[0], p[1], p[2] + up], [p[0] + nx, p[1] + ny, p[2] + up], [p[0] + nx, p[1] + ny, p[2] - down]]; });
    return kit.part("strake_dark", f.raked(kit.loft(rings, { crease: c.p("fine.crease") }), c.p("fine.crease")));
  },
};
