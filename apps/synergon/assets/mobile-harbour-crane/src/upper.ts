// What turns, but for boom and cab: the platform with the machinery house, the counterweight, and the tower with the sheaves of the hoist ropes on its head.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { pierced } from "../../../generator/skin.ts";
import { across, lug, rod, slab } from "../../quay-gantry-crane/src/lib/steel.ts";
import { chamfered } from "../../portal-slewing-crane/src/upper.ts";

const both = [1, -1], mid = (m: number, w: number): Vec2 => [m - w / 2, m + w / 2];
export const components: GroupModule["components"] = {
  C_platform: (c) => {
    const { kit: k } = c, [x0, x1, half, z0, z1] = c.arr("platform.deck") as number[], [bx, bz] = c.arr("cylinder.base") as Vec2, [t, r, , pr] = c.arr("cylinder.eye") as number[], [bt] = c.arr("cylinder.bracket") as Vec2, [, root] = c.arr("cylinder.root") as Vec2, e = c.p("fine.eye"), steel = [slab(k, [x0!, x1!], [-half!, half!], [z0!, z1!])], half2 = t! / 2 + 2 * bt;
    for (const s of both) steel.push(k.translate(k.rotate(lug(k, r!, pr!, bz - z1!, [-root * r!, root * r!], s * (t! / 2 + bt), bt, e), [0, 1, 0], Math.PI / 2), [bx, 0, bz]));
    const [l0, lj, l1, ly, li, lt] = c.arr("platform.landing") as number[];
    return [k.part("steel_pale", ...steel), k.part("steel_dark", across(k, bx, bz, [-half2, half2], pr!, e)), k.part("grating", slab(k, [l0!, l1!], [ly!, li!], [z1! - lt!, z1!]), slab(k, [lj!, l1!], [li!, -half!], [z1! - lt!, z1!]))];
  },
  C_machinery_house: (c) => {
    const { kit: k } = c, h = c.arr("house.box") as number[], [over, thick] = c.arr("house.roof") as Vec2, pale = [chamfered(c, [h[0]! - over, h[1]! + over, h[2]! + over, h[4]!, h[4]! + thick, h[5]!])], dark: Mesh[] = [];
    if (c.p("fine.detail")) for (const [x, z, w, high, t] of c.arr("house.panels") as number[][]) for (const s of both) dark.push(slab(k, mid(x!, w!), s > 0 ? [h[2]!, h[2]! + t!] : [-h[2]! - t!, -h[2]!], [z!, z! + high!]));
    const [ox, oz, ow, oh, ot] = c.arr("house.door") as number[]; dark.push(slab(k, mid(ox!, ow!), [-h[2]! - ot!, -h[2]!], [oz!, oz! + oh!]));
    return [k.part("house_dark", chamfered(c, h)), k.part("steel_pale", ...pale), ...(dark.length ? [k.part("steel_dark", ...dark)] : [])];
  },
  C_counterweight: (c) => {
    const { kit: k } = c, [r, half, front, z0, z1] = c.arr("counterweight.block") as number[], n = c.p("counterweight.sides"), a = Math.asin(half! / r!), arc = Array.from({ length: n + 1 }, (_, i): Vec2 => { const v = Math.PI - a + (2 * a * i) / n; return [r! * Math.cos(v), r! * Math.sin(v)]; });
    return k.part("rail_orange", k.translate(k.extrude([[front!, half!], ...arc, [front!, -half!]], z1! - z0!), [0, 0, z0!]));
  },
  C_tower: (c) => {
    const { kit: k } = c, [z0, z1, x0, x1] = c.arr("tower.from") as number[], [hx0, hy0, hx1, hy1] = c.arr("tower.half") as number[], t = c.p("tower.plate"), n = c.p("fine.small"), round = c.p("fine.round"), steel: Mesh[] = [], dark: Mesh[] = [];
    const u = (z: number) => (z - z0!) / (z1! - z0!), at = (z: number) => ({ x: x0! + (x1! - x0!) * u(z), hx: hx0! + (hx1! - hx0!) * u(z), hy: hy0! + (hy1! - hy0!) * u(z) }), ring = (z: number, x: Vec2, y: Vec2): Vec3[] => [[x[0], y[0], z], [x[1], y[0], z], [x[1], y[1], z], [x[0], y[1], z]];
    const box = (inner: number, of: (q: { x: number; hx: number; hy: number }) => [Vec2, Vec2]) => k.loft([z0!, z1!].map((z) => { const [x, y] = of(at(z)); return ring(z, x, [y[0] + inner, y[1] - inner]); }));
    {      // four walls, the two at the sides with round holes, which are seen from afar too
      steel.push(box(t, (q) => [[q.x + q.hx - t, q.x + q.hx], [-q.hy, q.hy]]), box(t, (q) => [[q.x - q.hx, q.x - q.hx + t], [-q.hy, q.hy]]));
      const high = z1! - z0!, lean = Math.atan((hy0! - hy1!) / high), long = Math.hypot(high, hy0! - hy1!), side = (z: number): Vec2 => { const q = at(z); return [q.x - q.hx, q.x + q.hx]; }, outline: Vec2[] = [[side(z0!)[0], 0], [side(z0!)[1], 0], [side(z1!)[1], long], [side(z1!)[0], long]];
      const holes = (c.arr("tower.holes") as Vec2[]).map(([z, r]) => k.circleOutline(r, 2 * round).map(([a, b]): Vec2 => [at(z).x + a, (z - z0!) / Math.cos(lean) + b]));
      for (const s of both) { const plate = k.rotate(pierced(k, outline, holes, t), [1, 0, 0], Math.PI / 2); steel.push(k.translate(k.rotate(s > 0 ? k.translate(plate, [0, t, 0]) : plate, [1, 0, 0], s * lean), [0, s > 0 ? hy0! - t : -hy0! + t, z0!])); }
    }
    const [[f0, f1], [g0, g1]] = c.arr("tower.doors") as [Vec2, Vec2], [dw, dt, dx] = c.arr("tower.door") as Vec3, lowest = at(f0), upper = at(g0);
    dark.push(slab(k, mid(lowest.x + lowest.hx, 2 * dt), mid(0, dw), [f0, f1]), slab(k, mid(dx, dw), mid(upper.hy, 2 * dt), [g0, g1]));
    // the boom's foot on its plates, the arms of the cab's platform, the head with its sheaves and the ropes down to the winch
    const [fx, fz] = c.arr("boom.foot") as Vec2, [fy, ft, fr] = c.arr("boom.foot_eye") as number[], [pr, pt] = c.arr("boom.pin") as Vec2, e = c.p("fine.eye"), [ax0, ax1, ay, az0, az1] = c.arr("tower.arms") as number[], foot = at(fz);
    for (const s of both) {
      const y = fy! + ft! / 2 + pt; steel.push(k.translate(lug(k, fr!, pr, foot.x - fx, [-c.p("tower.foot"), fr!], s * y, pt, e), [fx, 0, fz]));
      dark.push(across(k, fx, fz, s > 0 ? [fy! - ft! / 2 - pt / 2, y + pt] : [-y - pt, -fy! + ft! / 2 + pt / 2], pr, e));
    }
    steel.push(slab(k, [ax0!, ax1!], [0, ay!], [az0!, az1!]));
    const [hx, hz] = c.arr("ropes.frame") as Vec2, rear = c.p("tower.rear"), [sr, st, lane] = c.arr("tower.sheave") as number[], [cx0, cx1, cy, ct, cap] = c.arr("tower.head") as number[], [wx, wz] = c.arr("tower.winch") as Vec2, [wr] = c.arr("ropes.wire") as Vec3;
    for (const s of both) {
      steel.push(slab(k, [cx0!, cx1!], s > 0 ? [cy! - ct!, cy!] : [-cy!, -cy! + ct!], [z1!, cap! - ct!]));
      for (const x of [hx, rear]) dark.push(across(k, x, hz, mid(s * lane!, st!), sr!, round));
      dark.push(rod(k, [rear - sr! - wr, s * lane!, hz], [wx, s * lane!, wz], wr, n));
    }
    steel.push(slab(k, [cx0!, hx], mid(0, 2 * cy!), [cap! - ct!, cap!]));      // it ends over the front sheaves: with the boom up the ropes leave steeply
    for (const x of [hx, rear]) dark.push(across(k, x, hz, [-cy! + ct!, cy! - ct!], sr! / 5, n));
    return [k.part("steel_pale", ...steel), k.part("steel_dark", ...dark)];
  },
};
