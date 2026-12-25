// What is in the vessel: the tubes and what holds them, the wrapper, separators, dryers, feed ring and restrictor. Sizes are in params/inside.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { arcBlock, bar, hollow, lattice, pipe as tube, web } from "../../../generator/lattice.ts";
import { TAU, around, bends, pierced, pipe, polar, ringOf, turned } from "../../../generator/skin.ts";
import { AROUND, ROD, SMALL, TUBE } from "./lib/ball.ts";

/** Halves of the bundle: behind the cut the stand-in body begins after the rows that are drawn one by one, before it at the cut. */
const BACK = 1, FRONT = -1;
const starts = (c: Ctx, half: number) => half === BACK ? c.p("tubes.pitch") * c.p("tubes.drawn") : (c.arr("tubes.ends") as Vec2)[1];
/** Half the open lane between the two legs, where no tube stands. */
const lane = (c: Ctx) => c.p("tubes.nearest") - c.p("tubes.pitch") / 2;
/** An outline seen from above, for either half; it is written for the one behind the cut. */
const onSide = (line: Vec2[], x: number, y: number): Vec2[] => { const out = line.map(([a, b]): Vec2 => [x * a, y * b]); return x * y > 0 ? out : out.reverse(); };

/** The rows that are drawn tube by tube: how far behind the cut, and the radii of their bends. */
function rows(c: Ctx) {
  const p = c.p("tubes.pitch"), first = c.p("tubes.nearest"), R = c.p("tubes.farthest");
  return Array.from({ length: c.p("tubes.drawn") }, (_, i) => { const y = p * (i + 0.5), most = Math.sqrt(R * R - y * y); return { y, radii: Array.from({ length: Math.floor((most - first) / p) + 1 }, (_, j) => first + j * p) }; });
}
/** Where the leaking tube of the job ends: on the hot and on the cold side, just below the tube sheet. */
export function leaking(c: Ctx): Vec3[] { const { y, radii } = rows(c)[0]!, R = radii[c.p("leak.which")]!; return [-R, R].map((x) => [x, y, -c.p("sheet.thick") - c.p("fits.gap")]); }
/** All the other tubes as one body in pieces between the plates, ribbed like the rows it stands for. */
function others(c: Ctx, x: number): Mesh[] {
  const k = c.kit, R = c.p("tubes.farthest"), rib = c.p("tubes.ribs"), from = lane(c), n = SMALL * 2, g = c.p("fits.gap"), top = c.p("tubes.straight"), [, t] = c.arr("plates.size") as Vec2, plates = c.arr("plates.heights") as number[];
  const tiers = [g, ...plates.map((z) => z + t / 2 + g)].map((z, i): Vec2 => [z, i < plates.length ? plates[i]! - t / 2 - g : top - g]);
  return [BACK, FRONT].flatMap((half) => {
    const y0 = starts(c, half), a0 = Math.asin(y0 / R), a1 = Math.acos(from / R), arc = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = a0 + (a1 - a0) * i / n, r = R - (i % 2) * rib; return [r * Math.cos(a), r * Math.sin(a)]; });
    return tiers.map(([z0, z1]) => k.translate(k.extrude(onSide([[from, y0], ...arc], x, half), z1 - z0), [0, 0, z0]));
  });
}
/** The same in the bends. */
function otherBends(c: Ctx): Mesh[] {
  const R = c.p("tubes.farthest"), rib = c.p("tubes.ribs"), from = lane(c), z = c.p("tubes.straight") + c.p("fits.gap"), last = Math.sqrt(R * R - (2 * from) ** 2), n = SMALL, m = SMALL;
  return [BACK, FRONT].map((half) => { const y0 = starts(c, half); return lattice(m, n, (i, j, s) => { const y = y0 + (last - y0) * j / n, r = s ? Math.sqrt(R * R - y * y) - (j % 2) * rib : from, a = Math.PI * i / m; return [-r * Math.cos(a), half * y, z + r * Math.sin(a)]; }); });
}

/** A support plate in its two halves: the front one reaches just past the cut, the other begins behind the drawn tubes. Water rises through the
 *  open lane; the holes round the tubes are not drawn. */
function plate(c: Ctx, z: number, opening?: number): Mesh[] {
  const k = c.kit, [R, t] = c.arr("plates.size") as Vec2, [half, reach] = opening ? [opening, opening] : c.arr("plates.slot") as Vec2, lip = (c.p("tubes.pitch") - c.p("tubes.across") - c.p("fits.gap")) / 2, n = AROUND / 2;
  return [BACK, FRONT].map((way) => {
    const y0 = way === BACK ? starts(c, BACK) : -lip, a0 = Math.asin(y0 / R), arc = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = a0 + (Math.PI - 2 * a0) * i / n; return [R * Math.cos(a), R * Math.sin(a)]; });
    return k.translate(k.extrude(onSide([[half, y0], ...arc, [-half, y0], [-half, reach], [half, reach]], 1, way), t), [0, 0, z - t / 2]);
  });
}

/** Where the separators stand, seen from above. */
function places(c: Ctx): Vec2[] {
  const radii = c.arr("separators.radii") as number[], turned = c.arr("separators.turned") as number[], nudge = c.p("fits.gap");   // never three holes in one exact row
  return (c.arr("separators.rings") as number[]).flatMap((n, i) => Array.from({ length: n }, (_, q): Vec2 => { const a = turned[i]! + nudge * (i + 1) + q / n * TAU; return [radii[i]! * Math.cos(a), radii[i]! * Math.sin(a)]; }));
}
const ringAt = ([x, y]: Vec2, r: number, n: number): Vec2[] => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i + 0.5) / n * TAU), y + r * Math.sin((i + 0.5) / n * TAU)]);

export const components: GroupModule["components"] = {
  C_tube_bundle(c) {
    const k = c.kit, r = c.p("tubes.across") / 2, top = c.p("tubes.straight"), g = c.p("fits.gap"), [out] = c.arr("tubes.ends") as Vec2, under = -c.p("sheet.thick") - g, leg = bar(r, top - g, TUBE), end = bar(r, out - g, TUBE), steps = ROD + 2;
    const marked = c.p("leak.which"), legs = (x: number) => rows(c).flatMap(({ y, radii }, i) => radii.flatMap((R, j) => [k.translate(leg, [x * R, y, g]), ...(i || j !== marked ? [k.translate(end, [x * R, y, under - out + g])] : [])]));
    const bent = rows(c).flatMap(({ y, radii }) => radii.map((R) => tube(Array.from({ length: steps + 1 }, (_, i): Vec3 => { const a = Math.PI * i / steps; return [-R * Math.cos(a), y, top + g + R * Math.sin(a)]; }), r, 0, TUBE)));
    return [k.part("tube_hot", ...legs(-1), ...others(c, -1)), k.part("tube_bend", ...bent, ...otherBends(c)), k.part("tube_cold", ...legs(1), ...others(c, 1))];
  },
  /** Its two ends: whole below the tube sheet, and inside it, in the openings drawn there, the back half only, so that the plug in it is seen. The rest of it is drawn with the bundle. */
  C_leaking_tube(c) { const l = c.p("leak.end"), ro = c.p("tubes.across") / 2, ri = c.p("leak.bore") / 2, high = (c.arr("leak.window") as number[])[3]!, ring = c.kit.merge(ringOf(c.kit, ri, ro, -l, 0, SMALL), arcBlock(ri, ro, 0, high, 0, Math.PI, SMALL / 2)); return c.kit.part("mark_orange", ...leaking(c).map((p) => c.kit.translate(ring, p))); },
  /** In place; its joint takes them down. */
  C_plugs(c) {
    const [r, deep, rim, high] = c.arr("leak.plug") as number[], l = c.p("leak.end") + c.p("fits.gap") / 2, one = turned(c.kit, [[0, -l - high!], [rim!, -l - high!], [rim!, -l], [r!, -l], [r!, deep! - l], [0, deep! - l]], SMALL);
    return c.kit.part("plug_steel", ...leaking(c).map((p) => c.kit.translate(one, p)));
  },
  C_support_plates(c) { const [low, ...others] = c.arr("plates.heights") as number[]; return c.kit.part("plate_steel", ...plate(c, low!, c.p("plates.opening")), ...others.flatMap((z) => plate(c, z))); },
  /** One bar of each set, in the cut between two rows. */
  C_anti_vibration_bars(c) {
    const k = c.kit, ends = c.arr("bars.ends") as number[], deep = c.arr("bars.middles") as number[], [wide, t] = c.arr("bars.size") as Vec2, R = c.p("tubes.farthest"), z = c.p("tubes.straight");
    return k.part("bar_steel", ...ends.map((a, i) => { const x = R * Math.cos(a), y = R * Math.sin(a), m = deep[i]!, l = Math.hypot(x, y - m), up = wide * l / x; return k.translate(web([[0, m], [x, y], [x, y + up], [0, m + up], [-x, y + up], [-x, y]], t), [0, 0, z]); }));
  },
  C_wrapper(c) {
    const k = c.kit, [ri, ro] = c.arr("wrapper.lower") as Vec2, [Ri, Ro] = c.arr("wrapper.upper") as Vec2, [z0, z1, z2, z3] = c.arr("wrapper.heights") as number[], [t, hole] = c.arr("wrapper.deck") as Vec2;
    return k.part("wrapper_steel", turned(k, [[ri, z0!], [ro, z0!], [ro, z1!], [Ro, z2!], [Ro, z3!], [Ri, z3!], [Ri, z2!], [ri, z1!]], AROUND),
      k.translate(pierced(k, ringAt([0, 0], Ro, AROUND), places(c).map((p) => ringAt(p, hole, SMALL)), t), [0, 0, z3!]));
  },
  C_separators(c) {
    const k = c.kit, [ro, ri, top] = c.arr("separators.riser") as Vec3, [Ro, Ri, open, z0, z1] = c.arr("separators.barrel") as number[], t = Ro! - Ri!, [hub, b0, b1, thin] = c.arr("separators.blade") as number[], twist = c.p("separators.twist"), n = c.p("separators.blades"), foot = (c.arr("wrapper.heights") as number[])[3]!, g = c.p("fits.gap"), [w0, w1, tw] = c.arr("separators.webs") as Vec3;
    const blade = lattice(1, 4, (i, j, s) => { const r = i ? ri - g : hub! - g; return polar(r, twist * j / 4 + s * thin! / r, b0! + (b1! - b0!) * j / 4); });
    const one = k.merge(turned(k, [[ri, foot], [ro, foot], [ro, top], [ri, top]], SMALL), turned(k, [[Ri!, z0!], [Ro!, z0!], [Ro!, z1!], [open!, z1!], [open!, z1! - t], [Ri!, z1! - t]], SMALL), k.translate(k.cylinder(hub!, b1! - b0!, { segments: ROD }), [0, 0, b0!]), around(k, blade, n),
      around(k, k.translate(k.box(Ri! - ro + 2 * g, tw, w1 - w0), [(Ri! + ro) / 2, 0, w0]), 4, TAU / ROD));
    return k.part("swirl_steel", ...places(c).map(([x, y]) => k.translate(one, [x, y, 0])));
  },
  C_steam_dryers(c) {
    const k = c.kit, [R, z, t] = c.arr("dryers.deck") as Vec3, [x0, x1, half] = c.arr("dryers.banks") as Vec3, [roof, tr] = c.arr("dryers.roof") as Vec2, n = c.p("dryers.vanes"), folds = c.p("dryers.folds"), [thin, deep] = c.arr("dryers.vane") as Vec2, tall = roof - z - t;
    const line = (y: number) => Array.from({ length: folds + 1 }, (_, i): Vec2 => [x0 + (x1 - x0) * i / folds, y + (i % 2 ? deep : -deep) / 2]), vane = k.extrude([...line(-thin / 2), ...line(thin / 2).reverse()], tall);
    const bank = Array.from({ length: n }, (_, j) => k.translate(vane, [0, half * (2 * (j + 0.5) / n - 1), z + t])), ends = [-1, 1].map((s) => k.translate(k.box(2 * x1, thin, tall), [0, s * (half - thin / 2), z + t]));
    // between the banks each end plate is seen: flat bars stiffen it
    const [wide, out] = c.arr("dryers.bars") as Vec2, nb = c.p("dryers.bar_count"), bars = [-1, 1].flatMap((s) => Array.from({ length: nb }, (_, i) => k.translate(k.box(2 * x0 - deep, out, wide), [0, s * (half - thin - out / 2), z + t + tall * (i + 1) / (nb + 1) - wide / 2])));
    return [k.part("plate_steel", ...ends, ...bars), k.part("dryer_steel", k.translate(pierced(k, ringAt([0, 0], R, AROUND), [[[-x0, -half + deep], [x0, -half + deep], [x0, half - deep], [-x0, half - deep]]], t), [0, 0, z]), ...bank, ...bank.map((m) => k.rotate(m, [0, 0, 1], Math.PI)), k.translate(k.box(2 * x1, 2 * half, tr), [0, 0, roof]))];
  },
  C_feed_ring(c) {
    const k = c.kit, R = c.p("feed_ring.radius"), [ro, ri] = c.arr("feed_ring.pipe") as Vec2, z = c.p("feed_nozzle.height"), n = c.p("feed_ring.outlets"), [ao, ai, rise, over, down] = c.arr("feed_ring.outlet") as number[], [, , , , end] = c.arr("feed_nozzle.shape") as number[];
    const round = (r: number) => turned(k, Array.from({ length: ROD * 2 }, (_, i): Vec2 => [R + r * Math.cos(i / ROD * TAU / 2), z + r * Math.sin(i / ROD * TAU / 2)]), AROUND, { crease: 60 }), foot = z + (ro + ri) / 2;
    const outlet = pipe(k, bends([[R, 0, foot], [R, 0, foot + rise!], [R - over!, 0, foot + rise!], [R - over!, 0, foot + rise! - down!]], over! / 3, 3), ao!, ai!, ROD);
    return k.part("feed_steel", round(ro), hollow(round(ri)), around(k, outlet, n, TAU / n / 2), pipe(k, [[R + ri, 0, z], [end!, 0, z]], ro, ri, SMALL));
  },
  C_flow_restrictor(c) {
    const k = c.kit, r = c.p("restrictor.throat"), circle = c.p("restrictor.circle"), [z, t] = c.arr("restrictor.plate") as Vec2, [low, neck, high, wide, wall] = c.arr("restrictor.horn") as number[], R = c.p("steam_nozzle.bore") / 2 - 2 * c.p("fits.gap"), six = TAU / 6, nudge = c.p("fits.gap");
    const at: Vec2[] = [[0, 0], ...Array.from({ length: 6 }, (_, i): Vec2 => [circle * Math.cos(nudge + i * six), circle * Math.sin(nudge + i * six)])];
    const horn = turned(k, [[wide!, low!], [wide! + wall!, low!], [r + wall!, neck!], [wide! + wall!, high!], [wide!, high!], [r, neck!]], SMALL);
    return k.part("nickel_plate", k.translate(pierced(k, ringAt([0, 0], R, SMALL * 2), at.map((p) => ringAt(p, wide!, SMALL)), t), [0, 0, z]), ...at.map(([x, y]) => k.translate(horn, [x, y, 0])));
  },
};
