// The row, drawn from its list of poles and conductors (generator/yard.ts). A pole stands on its foot with its terminal at row.live. Sizes are in params/row.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lifted, porcelain, portal, post, ringAt, row, stand, strung, wires, type Kind, type Pole } from "../../../generator/yard.ts";

type Four = [number, number, number, number];
const X: Vec3 = [0, 1, 0], QUARTER = Math.PI / 2;
const shapes: Record<Kind, (c: Ctx) => Part[]> = {
  post: (c) => { const [side, high] = c.arr("post.stand") as Vec2; return post(c, side, high); },
  arrester: (c) => { const [side, high] = c.arr("post.stand") as Vec2, [r, thin] = c.arr("meter.ring") as Vec2, k = c.kit, z = high + c.p("post.high"); return [...post(c, side, high), k.part("aluminium_bright", ringAt(k, r, thin, z, 14), k.translate(k.box(2 * r, thin, thin), [0, 0, z]))]; },
  voltage: (c) => { const [side, high] = c.arr("post.stand") as Vec2, [wide, up] = c.arr("meter.voltage_tank") as Vec2, k = c.kit, parts = post(c, side, high, c.p("meter.stout")); return [...parts, k.part("box_grey", k.translate(k.box(wide, wide, up), [0, 0, high - up - c.arr("post.plate")[1]!]))]; },
  current: (c) => { const [side, high] = c.arr("post.stand") as Vec2, [r, long] = c.arr("meter.current_head") as Vec2, k = c.kit; return [...post(c, side, high, c.p("meter.stout")), k.part("box_grey", k.translate(k.rotate(k.cylinder(r, long, { segments: 16, bevel: r / 6 }), X, QUARTER), [-long / 2, 0, c.p("row.live")]))]; },
  disconnector: (c) => {
    const k = c.kit, [side, high] = c.arr("post.stand") as Vec2, at = c.p("disconnector.apart"), [deep, long] = c.arr("disconnector.beam") as Vec2, r = c.p("disconnector.blade"), z = c.p("row.live"), [bx, by, bz, up] = c.arr("disconnector.drive") as Four, reach = c.p("reach.disconnector");
    const one = post(c, side, high).slice(2), legs = stand(c, side, high - deep);
    return [...[-at, at].flatMap((x) => lifted(c, [...legs, ...one], [x, 0, 0])), k.part("galvanized", k.translate(k.box(long, deep, deep), [0, 0, high - deep])), k.part("aluminium_bright", k.tubePath([[-reach, 0, z], [reach, 0, z]], r, { segments: 8 })), k.part("box_grey", k.translate(k.box(bx, by, bz), [at + (side + bx) / 2, 0, up]))];
  },
  breaker: (c) => {
    const k = c.kit, [side, high] = c.arr("post.stand") as Vec2, [bx, by, bz, up] = c.arr("breaker.box") as Four, [hr, hl] = c.arr("breaker.hub") as Vec2, [cr, cl] = c.arr("breaker.cap") as Vec2, z = c.p("row.live"), reach = c.p("reach.breaker"), lying = (m: Mesh, x: number) => k.translate(k.rotate(m, X, QUARTER), [x, 0, z]), long = reach - cl - hl / 2;
    return [...post(c, side, high, c.p("meter.stout")), k.part("box_grey", k.translate(k.box(bx, by, bz), [(side + bx) / 2, 0, up])), k.part("aluminium_bright", lying(k.cylinder(hr, hl, { segments: 14, bevel: hr / 5 }), -hl / 2), ...[-reach, reach - cl].map((x) => lying(k.cylinder(cr, cl, { segments: 12 }), x))),
      k.part("porcelain", ...[-reach + cl, hl / 2].map((x) => lying(porcelain(c, "breaker.chamber", long), x)))];
  },
};
const drawn = (c: Ctx, poles: Pole[]): Part[] => poles.flatMap((p) => lifted(c, shapes[p.kind](c), [p.x, p.y, 0]));
const breaker = (n: number) => (c: Ctx) => drawn(c, row(c).poles.filter((p) => p.id === `breaker ${n}`));
/** A busbar: its three tubes, the tall posts at both sides, and the posts that hold the wires down from it. */
const bar = (id: string) => (c: Ctx): Part[] => {
  const all = row(c), [side, high] = c.arr("post.bar_stand") as Vec2, y = c.p("row.half");
  return [wires(c, all.live.filter((w) => w.id === id), 12), ...all.bars.filter((b) => b.id === id).flatMap((b) => [-y, y].flatMap((v) => lifted(c, post(c, side, high), [b.x, v, 0]))), ...drawn(c, all.poles.filter((p) => p.id === id))];
};

export const components: GroupModule["components"] = {
  C_breaker_1: breaker(1), C_breaker_2: breaker(2), C_breaker_3: breaker(3), C_bar_1: bar("bar 1"), C_bar_2: bar("bar 2"),
  C_disconnectors: (c) => drawn(c, row(c).poles.filter((p) => p.kind === "disconnector")),
  C_instruments: (c) => drawn(c, row(c).poles.filter((p) => p.kind === "arrester" || p.kind === "voltage" || p.kind === "current")),
  /** Four portals: two legs with their lightning rods, and the beam across the row. */
  C_portals: (c) => row(c).portals.flatMap((x) => portal(c, x, c.p("row.half"), c.p("row.over"))),
  C_wires: (c) => { const all = row(c); return [wires(c, all.live.filter((w) => w.id === "wire"), 6), ...strung(c, all.strings, [c.p("row.hang") - c.p("row.string") - c.p("portal.beam") / 2])]; },
};
