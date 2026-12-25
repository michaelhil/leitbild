// How people get up (stair tower, lift, walkways) and what feeds the crane (cable reel, cable loops to the trolley).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { across, bays, beam, rod, slab, stations } from "./lib/steel.ts";

const both = [1, -1], mid = (m: number, w: number): Vec2 => [m - w / 2, m + w / 2];
/** The stair tower's landings and flights: a landing's two ends along X and its height; a flight from landing to landing, the way it rises and the middle of its lane. */
export function tower(c: Ctx) {
  const [x0, x1, y0, y1] = c.arr("stairs.tower") as number[], [rise, low] = c.arr("stairs.flight") as Vec2, n = c.p("stairs.flights"), [long] = c.arr("stairs.landing") as Vec2, [up, back, wide] = c.arr("stairs.lane") as number[];
  const landings = Array.from({ length: n + 1 }, (_, i) => ({ x: (i % 2 ? [x1! - long, x1!] : [x0!, x0! + long]) as Vec2, z: low + i * rise, water: i % 2 === 1 }));
  const flights = landings.slice(0, -1).map((a, i) => { const b = landings[i + 1]!; return { from: a.water ? a.x[0] : a.x[1], to: b.water ? b.x[0] : b.x[1], z0: a.z, z1: b.z, y: a.water ? back! : up! }; });
  return { landings, flights, y: [y0!, y1!] as Vec2, x: [x0!, x1!] as Vec2, wide: wide! };
}
const back = (c: Ctx) => (c.arr("stairs.lane") as number[])[1]!;
/** A deck with a bracket under it at each stiffener of the box beside it. */
function walkway(c: Ctx, [x0, x1, y0, y1, z0, z1]: number[], at: number[]): Mesh[][] {
  const { kit: k } = c, [t, deep] = c.arr("walk.bracket") as Vec2;
  return [[slab(k, [x0!, x1!], [y0!, y1!], [z0!, z1!])], at.filter((x) => x > x0! && x < x1!).map((x) => slab(k, mid(x, t), [y0!, y1!], [z0! - deep, z0!]))];
}
const girderStations = (c: Ctx) => { const [x0, x1] = c.arr("girder.box") as number[]; return stations(x0!, x1! - (c.arr("hinge.cheek") as number[])[3]!, (c.arr("girder.rib") as number[])[2]!); };

export const components: GroupModule["components"] = {
  C_stairs: (c) => {
    const { kit: k } = c, { landings, flights, x, y, wide } = tower(c), t = (c.arr("stairs.landing") as Vec2)[1], [st, sd] = c.arr("stairs.stringer") as Vec2, [td, tt] = c.arr("stairs.tread") as Vec2, n = c.p("stairs.treads"), [pt, below] = c.arr("stairs.post") as Vec2;
    const decks = landings.map((l) => slab(k, l.x, y, [l.z - t, l.z])), steel: Mesh[] = [], top = landings.at(-1)!.z, leg = -(c.p("rail.gauge") / 2) + (c.arr("legs.landside") as Vec2)[0] / 2, face = -c.p("legs.across") - (c.arr("legs.landside") as Vec2)[1] / 2;
    for (const f of flights) {
      for (const s of both) { const yy = f.y + s * (wide / 2 - st / 2); steel.push(beam(k, [f.from, yy, f.z0 - sd / 2], [f.to, yy, f.z1 - sd / 2], sd, st)); }
      if (c.p("fine.detail")) for (let i = 1; i <= n; i++) { const s = i / (n + 1), xx = f.from + (f.to - f.from) * s; decks.push(slab(k, mid(xx, td), mid(f.y, wide - 2 * st), [f.z0 + (f.z1 - f.z0) * s - tt, f.z0 + (f.z1 - f.z0) * s])); }
    }
    for (const px of [x[0] - pt / 2, x[1] + pt / 2]) for (const py of [y[0] + pt / 2, y[1] - pt / 2]) steel.push(slab(k, mid(px, pt), mid(py, pt), [landings[0]!.z - below, top]));
    const [l0, lw, lt, lp] = c.arr("stairs.ladder") as number[], lx = x[0] - lt! / 2, low = landings[0]!.z;      // the ladder under the lowest landing, on its landward end
    for (const s of both) steel.push(slab(k, mid(lx, lt!), mid(back(c) + (s * lw!) / 2, lt!), [l0!, low]));
    if (c.p("fine.detail")) for (const z of stations(l0!, low, lp!)) steel.push(slab(k, mid(lx, lt! / 2), mid(back(c), lw!), mid(z, lt! / 2)));
    for (const l of landings) if (!l.water && l.z > (c.arr("sill.beam") as number[])[3]!) steel.push(slab(k, [leg, x[0] - pt], [y[1] - pt, face + pt], [l.z - pt, l.z]));      // ties to the landside leg
    return [k.part("grating", ...decks), k.part("steel_pale", ...steel)];
  },
  C_walkways: (c) => {
    const { kit: k } = c, [decks, brackets] = walkway(c, c.arr("walk.girder") as number[], girderStations(c)), [tx0, tx1, ty0, ty1, tz0, tz1] = c.arr("walk.tie") as number[], [bx0, bx1, by0, by1, deep] = c.arr("walk.bridge") as number[], [z0, z1] = (c.arr("walk.girder") as number[]).slice(4), t = (c.arr("walk.bracket") as Vec2)[0], tower0 = (c.arr("stairs.tower") as number[])[3]!;
    decks!.push(slab(k, [tx0!, tx1!], [ty0!, ty1!], [tz0!, tz1!]), slab(k, [bx0!, bx1!], [tower0, ty0!], [tz0!, tz1!]), slab(k, [bx0!, bx1!], [by0!, by1!], [z0!, z1!]));
    for (const x of [bx0! + t / 2, bx1! - t / 2]) brackets!.push(slab(k, mid(x, t), [by0!, by1!], [z0! - deep!, z0!]));
    return [k.part("grating", ...decks!), k.part("steel_pale", ...brackets!)];
  },
  C_boom_walkway: (c) => {
    const { kit: k } = c, [decks, brackets] = walkway(c, c.arr("walk.boom") as number[], stations((c.arr("boom.eye") as number[])[3]!, (c.arr("boom.box") as number[])[1]!, (c.arr("girder.rib") as number[])[2]!));
    return [k.part("grating", ...decks!), k.part("steel_pale", ...brackets!)];
  },
  C_lift: (c) => {
    const { kit: k } = c, [x0, x1, y0, y1, z0, z1] = c.arr("lift.mast") as number[], [a0, a1, b0, b1, e0, e1] = c.arr("lift.car") as number[], [tt, pitch] = c.arr("lift.tie") as Vec2, [pt, rung] = c.arr("lift.rack") as Vec2, steel: Mesh[] = [], face = -c.p("legs.across") - (c.arr("legs.landside") as Vec2)[1] / 2;
    for (const x of [x0! + pt / 2, x1! - pt / 2]) for (const y of [y0! + pt / 2, y1! - pt / 2]) steel.push(slab(k, mid(x, pt), mid(y, pt), [z0!, z1!]));
    if (c.p("fine.detail")) for (const z of stations(z0!, z1!, rung)) { steel.push(slab(k, [x0! + pt, x1! - pt], mid(y0! + pt / 2, pt / 2), mid(z, pt / 2))); steel.push(slab(k, mid(x0! + pt / 2, pt / 2), [y0! + pt, y1! - pt], mid(z, pt / 2)), slab(k, mid(x1! - pt / 2, pt / 2), [y0! + pt, y1! - pt], mid(z, pt / 2))); }
    const knee = (c.arr("legs.knee") as Vec2)[1];
    for (const z of stations((c.arr("sill.beam") as number[])[3]!, knee, pitch)) steel.push(slab(k, [x0!, x1!], [y1!, face], mid(z, tt)));
    return [k.part("steel_pale", ...steel), k.part("house_dark", slab(k, [a0!, a1!], [b0!, b1!], [e0!, e1!]))];
  },
  C_cable_reel: (c) => {
    const { kit: k } = c, [x, y, z] = c.arr("reel.at") as Vec3, [r, pack, hub, wide, t] = c.arr("reel.size") as number[], [sw, band] = c.arr("reel.spoke") as Vec2, n = c.p("fine.round"), [ax, a0, a1, at] = c.arr("reel.arm") as number[], [cr, cz] = c.arr("reel.cable") as Vec2;
    const turn = (m: Mesh, y0: number) => k.translate(k.rotate(m, [1, 0, 0], -TAU / 4), [x, y0, z]), rims: Mesh[] = [], beamFace = -c.p("legs.across") - (c.arr("ties.beam") as number[])[0]! / 2, inner = y + wide! / 2 + t!;
    for (const y0 of [y - wide! / 2 - t!, y + wide! / 2]) {
      rims.push(turn(k.tube(r!, r! - band, t!, { segments: 2 * n }), y0));
      if (c.p("fine.detail")) for (let i = 0; i < c.p("reel.spokes"); i++) { const a = (i / c.p("reel.spokes")) * TAU; rims.push(turn(k.rotate(k.translate(k.box(r! - band - hub! / 2, sw, t!), [(r! - band / 2 + hub! / 2) / 2, 0, 0]), [0, 0, 1], a), y0)); }
    }
    const cable = [across(k, x, z, [y - wide! / 2, y + wide! / 2], pack!, 2 * n), across(k, x, z, [y - wide! / 2 - 2 * t!, inner + t!], hub! / 2, n), rod(k, [x + pack!, y, cz], [x + pack!, y, z], cr, c.p("fine.small"))];
    return [k.part("rail_orange", ...rims), k.part("steel_dark", ...cable), k.part("house_dark", slab(k, mid(x, ax!), [inner + t!, beamFace], [a0!, a1!]), slab(k, mid(x, ax!), [inner + t!, inner + t! + at!], [a1!, z + hub!]))];
  },
  C_festoon: (c) => {
    const { kit: k } = c, [x0, x1, y, w, z0, z1] = c.arr("festoon.track") as number[], [at, az] = c.arr("festoon.arm") as Vec2, [deep, r] = c.arr("festoon.loop") as Vec2, count = c.p("festoon.loops"), m = c.p("fine.loop"), wall = (c.arr("girder.box") as number[])[2]! + (c.arr("girder.rib") as number[])[1]!, steel = [slab(k, [x0!, x1!], mid(y!, w!), [z0!, z1!])];
    for (const x of girderStations(c)) if (x > x0! && x < x1!) steel.push(slab(k, mid(x, at), [wall, y! + at / 2], mid(az, at)), slab(k, mid(x, at), mid(y!, at), [z1!, az - at / 2]));
    const long = (c.p("festoon.end") - x0! - 2 * r) / count, line = Array.from({ length: count * m + 1 }, (_, i): Vec3 => { const u = (i % m) / m; return [x0! + r + (long * i) / m, y!, z0! - r - 4 * deep * u * (1 - u)]; });
    return [k.part("steel_pale", ...steel), k.part("steel_dark", ...Array.from({ length: count }, (_, i) => k.tubePath(line.slice(i * m, (i + 1) * m + 1), r, { segments: c.p("fine.small") })))];
  },
  C_rear_platform: (c) => {
    const { kit: k } = c, [x0, x1, half, z0, z1] = c.arr("rear.cage") as number[], t = c.p("rear.bar"), lace = c.p("rear.lace"), steel: Mesh[] = [], n = bays(x1! - x0!, (z1! - z0!) / 2), xs = Array.from({ length: n + 1 }, (_, i) => x0! + t / 2 + ((x1! - x0! - t) * i) / n);
    for (const s of both) {
      const yy = s * (half! - t / 2);
      for (const z of [z0! + t / 2, (z0! + z1!) / 2, z1! - t / 2]) steel.push(slab(k, [x0!, x1!], mid(yy, t), mid(z, t)));
      for (const x of xs) steel.push(slab(k, mid(x, t), mid(yy, t), [z0!, z1!]));
      xs.slice(1).forEach((x, i) => steel.push(beam(k, [xs[i]!, yy, i % 2 ? z1! - t : z0! + t], [x, yy, i % 2 ? z0! + t : z1! - t], lace, lace)));
    }
    for (const x of xs) for (const z of [z0! + t / 2, z1! - t / 2]) if (z < z1! - t || x === xs[0]) steel.push(slab(k, mid(x, t), [-half!, half!], mid(z, t)));
    return [k.part("steel_pale", ...steel), k.part("grating", slab(k, [x0! + t, x1!], [-half! + t, half! - t], [z0! + t, z0! + t + t / 2]))];
  },
};
