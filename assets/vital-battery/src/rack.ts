// One rack in two steps, made once and set up twice: five frames, rails of steel channel with plastic clipped on, crossed bars, clamps between
// the jars, all bolted. Made in the rack's own frame: x toward the aisle from the face of its front uprights (so the rack stands at x < 0), y along
// it, z up. The two rails before the back row of the far rack are a part of their own. Sizes: params/rack.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { pierced } from "../../../generator/skin.ts";
import { cylinder } from "../../../generator/lattice.ts";
import { BACK, FAR, FRONT, NEAR, alongX, alongY, along, block, extrude, merge, place, rotate, sixSided, square, stub, toModel, toRack, type C } from "./place.ts";

const range = (n: number) => [...Array(n).keys()], both = [-1, 1];
const of = (c: C) => ({ n: (k: string) => c.p(`rack.${k}`), a: (k: string) => c.arr(`rack.${k}`) as number[] });
/** A square or flat tube standing on z = 0. */
const tube = (c: C, w: number, d: number, t: number, h: number, r: number) => pierced(c.kit, c.kit.roundedRectOutline(w, d, r, 1), [square(0, 0, w - 2 * t, d - 2 * t)], h, 0, 50);
/** The section of the channel, its back at v = 0 and open toward +v, u across it; and of the plastic that is clipped over its back. */
function sections(c: C): { steel: Vec2[]; plastic: Vec2[] } {
  const [s, t, lip, b, deep] = of(c).a("channel") as [number, number, number, number, number], [p, grip] = of(c).a("liner") as [number, number], h = s / 2;
  const half: Vec2[] = [[h - b, 0], [h, b], [h, s], [h - lip, s], [h - lip, s - deep], [h - lip + t, s - deep], [h - lip + t, s - t], [h - t, s - t], [h - t, t]], sheet: Vec2[] = [[h + p - b, -p], [h + p, b - p], [h + p, grip], [h, grip], [h, b], [h - b, 0]];
  const turn = (o: Vec2[]) => [...o, ...o.slice().reverse().map(([u, v]): Vec2 => [-u, v])];
  return { steel: turn(half), plastic: turn(sheet) };
}
/** A rail of length `long` along y, its back at x = 0 looking toward `way` (1: the aisle, -1: the wall, 0: up), its middle at the origin. */
function rail(c: C, long: number, way: number): [Mesh, Mesh] {
  const { steel, plastic } = sections(c), made = (o: Vec2[]) => { const at = o.map(([u, v]): Vec2 => (way ? [-way * v, u] : [u, -v])); return alongY(extrude(c.kit.outlineArea(at) > 0 ? at : at.reverse(), long), long / 2); };
  return [made(steel), made(plastic)];
}
const bolt = (c: C, way: number, shank = false): Mesh => { const [flats, head, r, long] = of(c).a("bolt") as [number, number, number, number], m = stub(sixSided(flats), head); return rotate(shank ? merge(m, place(cylinder(r, long, { segments: 10 }), [0, 0, -long])) : m, [0, 1, 0], (way * Math.PI) / 2); };
/** Both rails on one side of a row with their clamps; `x`: their back (toward the jars), `way`: which way that looks, `z`: underside of the cells; `loose`: its bolts come out. */
function side(c: C, x: number, way: number, z: number, loose = false): Record<"rack_paint" | "liner" | "zinc" | "tabs" | "bolts", Mesh> {
  const { n, a } = of(c), long = n("side_length"), ups = a("side_up").map((v) => z + v), [s] = a("channel") as [number], [lt] = a("liner") as [number], [frames, apart] = a("frames") as [number, number], up = a("upright")[0]!;
  const [cw, ch, ct, tongue, th, past] = a("clamp") as [number, number, number, number, number, number], [tw, tt, tall] = a("tab") as [number, number, number], back = x - way * s, gaps = a("clamp_after").map((i) => along(c, i - 0.5)), mid = (ups[0]! + ups[1]!) / 2, [steel, plastic] = rail(c, long, way);
  const span = (p: number, q: number) => [Math.min(p, q), Math.max(p, q)], plate = span(back, back - way * ct), feet = range(frames).map((i) => (i - (frames - 1) / 2) * apart), hole = c.kit.circleOutline(a("bolt")[4]!, 10);
  // a welded tab beside each upright, inward at the last ones
  const tab = alongX(loose ? pierced(c.kit, square(0, 0, tw, tall), [hole], tt, tt / 6) : extrude(square(0, 0, tw, tall), tt), 0), tabs = feet.flatMap((y, i) => ups.map((v) => ({ y: y + (i === frames - 1 ? -1 : 1) * (up / 2 + tw / 2), v }))), face = (m: Mesh, v: Vec3) => place(way > 0 ? rotate(m, [0, 0, 1], Math.PI) : m, v);
  return {
    rack_paint: merge(ups.map((v) => place(steel, [x, 0, v])), gaps.flatMap((y) => [block(c, plate, [y - cw / 2, y + cw / 2], [mid - ch / 2, mid + ch / 2], ct / 5), block(c, span(back, x + way * (lt + past)), [y - tongue / 2, y + tongue / 2], [mid - th / 2, mid + th / 2], tongue / 5)])),
    liner: merge(ups.map((v) => place(plastic, [x, 0, v]))),
    zinc: merge(gaps.flatMap((y) => ups.flatMap((v) => [place(bolt(c, -way), [back - way * ct, y, v])]))),
    tabs: merge(tabs.map(({ y, v }) => face(tab, [back, y, v]))),
    bolts: merge(tabs.map(({ y, v }) => place(bolt(c, -way, loose), [back - way * tt, y, v]))),
  };
}
/** A flat bar in the plane of y and z between two points, its middle at x. */
const flat = (c: C, x: number, from: Vec2, to: Vec2, w: number, t: number): Mesh => { const dy = to[0] - from[0], dz = to[1] - from[1]; return place(rotate(c.kit.box(t, Math.hypot(dy, dz), w, { bevel: t / 6 }), [1, 0, 0], Math.atan2(dz, dy)), [x, (from[0] + to[0]) / 2 + (Math.sin(Math.atan2(dz, dy)) * w) / 2, (from[1] + to[1]) / 2 - (Math.cos(Math.atan2(dz, dy)) * w) / 2]); };

/** A whole rack; `open`: without the two rails before its back row and their bolts. */
function rack(c: C, open: boolean): Record<string, Mesh> {
  const { n, a } = of(c), [w, t, r] = a("upright") as [number, number, number], [fw, fh, ft, fz] = a("foot") as [number, number, number, number], [frames, apart] = a("frames") as [number, number], ups = a("uprights"), tops = a("upright_top"), rows = a("rows"), shelf = a("shelf"), depth = ups.at(-1)! + w / 2;
  const [bx, by] = a("base") as [number, number], [s] = a("channel") as [number], [lt] = a("liner") as [number], [bw, bt] = a("bearer") as [number, number], anchor = a("anchor") as [number, number, number], cap = n("cap"), long = n("length"), W = (c.arr("cell.size") as number[])[1]!, L = (c.arr("cell.size") as number[])[0]!;
  const steel: Mesh[] = [], plastic: Mesh[] = [], zinc: Mesh[] = [], feet = range(frames).map((i) => (i - (frames - 1) / 2) * apart);
  for (const y of feet) {
    steel.push(place(alongX(tube(c, fw, fh, ft, depth, r), -depth), [0, y, fz + fh / 2]));
    for (const [i, x] of ups.entries()) {
      steel.push(block(c, [-x - bx / 2, -x + bx / 2], [y - by / 2, y + by / 2], [0, fz], fz / 5), place(tube(c, w, w, t, tops[i]! - fz - fh, r), [-x, y, fz + fh]));
      plastic.push(place(c.kit.roundedBox(w, w, cap, r, { segments: 2, bevelTop: cap / 2 }), [-x, y, tops[i]!]));
      for (const e of both) zinc.push(place(stub(sixSided(anchor[1]), anchor[2]), [-x, y + e * anchor[0], fz]));
    }
    for (const row of [FRONT, BACK]) steel.push(place(alongX(tube(c, bw, bw, bt, ups[row + 1]! - ups[row]! - w, r), -(ups[row + 1]! - w / 2)), [0, y, shelf[row]! - lt - s - bw / 2]));
  }
  for (const row of [FRONT, BACK]) {
    const x = -rows[row]!, z = shelf[row]!, gap = (ups[row + 1]! - ups[row]! - w) / 2 - s, [up, skin] = rail(c, long, 0);
    for (const v of a("carriers")) { steel.push(place(up, [x + v, 0, z - lt])); plastic.push(place(skin, [x + v, 0, z - lt])); }
    for (const way of [1, -1]) {      // the rails on the aisle's side look toward the wall, the others toward the aisle
      if (open && row === BACK && way < 0) continue;
      const q = side(c, x - way * gap, way, z); steel.push(q.rack_paint, q.tabs); plastic.push(q.liner); zinc.push(q.zinc, q.bolts);
    }
    if (open && row === BACK) steel.push(side(c, x + gap, -1, z, true).tabs);
    // the rails across the two ends, between the side rails
    const wide = 2 * gap - 2 * lt, [across, sheet] = rail(c, wide, 1), off = along(c, c.p("cell.in_row") - 1) + L / 2 + n("end_gap") + lt;
    for (const e of both) for (const v of a("side_up")) for (const [m, list] of [[across, steel], [sheet, plastic]] as const) list.push(place(rotate(m, [0, 0, 1], (-e * Math.PI) / 2), [x, e * off, z + v]));
    if (wide < W) throw new Error("the rails across the ends are narrower than the cells");
  }
  // crossed bars with their corner plates, in the plane of the uprights
  const [pw, pt, plate, short, hold] = a("brace") as [number, number, number, number, number], face = pt / 2 + pt;
  const crossed = (x: number, bay: number, [low, high]: number[]) => {
    const y0 = feet[bay]! + w / 2, y1 = feet[bay + 1]! - w / 2;
    steel.push(flat(c, x + pt, [y0 + short, low! + pw / 2], [y1 - short, high! - pw / 2], pw, pt), flat(c, x - pt, [y0 + short, high! - pw / 2], [y1 - short, low! + pw / 2], pw, pt));
    for (const [y, e] of [[y0, 1], [y1, -1]] as const) for (const z of [low!, high! - plate]) { steel.push(block(c, [x - pt / 2, x + pt / 2], e > 0 ? [y, y + plate] : [y - plate, y], [z, z + plate])); const top = z > low!, front = (e > 0) !== top; zinc.push(place(bolt(c, front ? 1 : -1), [x + (front ? face : -face), y + e * hold, z + plate / 2])); }
    zinc.push(place(bolt(c, 1), [x + face, (y0 + y1) / 2, (low! + high!) / 2]));
  };
  for (const bay of range(frames - 1)) { crossed(-ups[1]!, bay, a("brace_low")); crossed(-ups[2]!, bay, a("brace_low")); if (bay === 0 || bay === frames - 2) crossed(-ups[0]!, bay, a("brace_front")); }
  // where it is earthed: a plate with its bolt on the last rear upright
  const [ez, es, et, ef, eh] = a("earth") as [number, number, number, number, number], ye = feet[0]! - w / 2;
  zinc.push(block(c, [-ups[2]! - es / 2, -ups[2]! + es / 2], [ye - et, ye], [ez - es / 2, ez + es / 2], et / 6), place(rotate(stub(sixSided(ef), eh), [1, 0, 0], Math.PI / 2), [-ups[2]!, ye - et, ez]));
  return { rack_paint: merge(steel), liner: merge(plastic), zinc: merge(zinc) };
}

/** What comes off before the cell can: the two rails before the back row of the far rack. */
function loose(c: C) { const { a } = of(c), ups = a("uprights"), w = a("upright")[0]!, s = a("channel")[0]!; return side(c, -(ups[1]! + w / 2 + s), -1, a("shelf")[BACK]!, true); }
const made: GroupModule["components"] = {
  C_racks: (c) => { const far = rack(c, true), near = rack(c, false); return Object.keys(far).map((m) => c.kit.part(m, merge(toRack(c, FAR, far[m]!), toRack(c, NEAR, near[m]!)))); },
  C_rail_bolts: (c) => c.kit.part("zinc", toRack(c, FAR, loose(c).bolts)),
  C_loose_rails: (c) => { const q = loose(c); return (["rack_paint", "liner", "zinc"] as const).map((m) => c.kit.part(m, toRack(c, FAR, q[m]))); },
};
/** Made across and along the racks, used in the model's frame. */
export const components: GroupModule["components"] = Object.fromEntries(Object.entries(made).map(([id, f]) => [id, (c: C) => toModel(c, f(c) as Part | Part[])]));
