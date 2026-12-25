// The body with its shutters and its marking, the ladder on it and the hatch behind.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { faced } from "../../../generator/road-fittings.ts";
import { pierced } from "../../../generator/skin.ts";
import { stripes, words } from "./lib/marks.ts";
import { across, arc, bars, block, blocks, facing, from, numberPlates, pair, six, sixes, wide } from "../../../generator/lorry-cab.ts";

type Four = readonly [number, number, number, number];
const four = (c: Ctx, key: string) => c.arr(key) as unknown as Four, fours = (c: Ctx, key: string) => c.arr(key) as unknown as Four[], rect = ([a, b, low, high]: Four): Vec2[] => [[a, low], [b, low], [b, high], [a, high]];
/** A shutter's section [aside, up] on the left: flat behind, a groove between two slats before. */
function slats(c: Ctx, half: number, low: number, high: number): Vec2[] {
  const n = c.p("body.slats"), [deep, back] = c.arr("body.deep") as Vec2, [in_, wide] = c.arr("body.slat") as Vec2, s = (high - low) / n, y = half - deep;
  return [[half - back, high], [half - back, low], ...(n < 2 ? [[y, low], [y, high]] : Array.from({ length: n }, (_, i): Vec2[] => { const z = low + i * s; return [[y - in_, z], [y, z + wide], [y, z + s - wide / 4]]; }).flat().concat([[y - in_, high]])) as Vec2[]];
}
/** The round red reflectors on the tail, each in a dark rim. */
const reflectors = (c: Ctx) => (c.arr("body.reflectors") as unknown as [number, number, number, number, number][]).map(([x, y, up, wide, thick]) => { const on = faced(c.kit, [x, y, up], [-1, 0, 0]), round = (r: number, high: number) => on(c.kit.cylinder(r, high, { segments: c.p("cab.corners") })); return { rim: round(wide + thick, thick / 2), glass: round(wide, thick) }; });
export const components: GroupModule["components"] = {
  C_body(c) {
    const k = c.kit, e = c.p("body.edge"), [a, b] = c.arr("body.ends") as Vec2, half = c.p("body.half"), top = c.p("body.high"), sheet = c.p("body.sheet"), [low, tail, rises] = c.arr("body.low") as Vec3, [r, lip, lipIn] = c.arr("body.arch") as Vec3, z = c.p("axles.height"), n = c.p("body.arch_steps"), [m, letter] = c.arr("body.mark") as Vec2, [deep] = c.arr("body.deep") as Vec2, shutters = fours(c, "body.shutters");
    // the side in one piece: round the wheel, and with a hole for each shutter
    const q = Math.asin((z - low) / r), bow = Array.from({ length: n + 1 }, (_, i): Vec2 => { const t = Math.PI + q - i / n * (Math.PI + 2 * q); return [r * Math.cos(t), z + r * Math.sin(t)]; }), outline: Vec2[] = [[a, tail], [rises, low], ...bow, [b, low], [b, top], [a, top]];
    const side = k.translate(k.rotate(pierced(k, outline, shutters.map(rect), sheet), [1, 0, 0], Math.PI / 2), [0, half, 0]), hole = four(c, "body.hatch_hole"), rear = facing2(k, [[-half + sheet, tail], [half - sheet, tail], [half - sheet, top], [-half + sheet, top]], rect(hole), a, a + sheet);
    // a yellow field goes over side and shutter alike: on the shutter it lies as deep as that does
    const fields = fours(c, "body.chequers").flatMap(([x0, x1, low, high]): Mesh[] => { const cuts = [x0, x1, ...shutters.flatMap(([p, q]) => [p, q]).filter((x) => x > x0 && x < x1)].sort((p, q) => p - q); return cuts.slice(1).map((x, i) => { const w = cuts[i]!, y = shutters.some(([p, q]) => (w + x) / 2 > p && (w + x) / 2 < q) ? half - deep : half; return block(k, [w, x, y, y + m, low, high]); }); });
    const [ra, rb, rc, rd, re, rf] = six(c, "body.rims"), [la, lb, lc, ld] = four(c, "body.line"), [p0, p1, out] = c.arr("body.pull") as Vec3, field = four(c, "body.text_field"), lines = c.p("stripes.lift"), pitch = c.p("stripes.pitch");
    const [sx, sz, sh] = c.arr("words.side") as Vec3, [nx, nz, nh] = c.arr("words.number") as Vec3, [wz, wh] = c.arr("words.rear") as Vec2, sides = [1, -1].flatMap((s) => [...words(c, "BRANN OG REDNING", sh, [sx, s * (half + m), sz], [0, s, 0]), ...words(c, "110", nh, [nx, s * (half - deep), nz], [0, s, 0])]);
    return [
      k.part("fire_red", ...pair(k, side, block(k, [ra, rb, rc, rd, re, rf])), rear, ...blocks(c, "body.walls"), ...sides, ...words(c, "BRANN OG REDNING", wh, [a - m, 0, wz], [-1, 0, 0])),
      k.part("mark_yellow", ...pair(k, ...fields, block(k, [la, lb, half, half + m, lc, ld]), ...fours(c, "stripes.fields").flatMap((f) => stripes(f, pitch)).map((o) => facing(k, o, a - lines, a))), block(k, [a - m, a, field[0], field[1], field[2], field[3]])),
      k.part("body_steel", ...pair(k, ...shutters.flatMap(([x0, x1, z0, z1]) => [facing(k, slats(c, half, z0, z1), x0, x1), block(k, [x0 + .1, x1 - .1, half - deep, half - deep + out, z0 + p0, z0 + p1], e / 2)]), ...bars(c, "body.rails")), block(k, [a, b, -half, half, top, top + c.p("body.roof")]), block(k, six(c, "body.box"), 2 * e), ...blocks(c, "body.house")),
      k.part("lamp_red", ...pair(k, ...reflectors(c).map((r) => r.glass))),
      k.part("trim_dark", ...pair(k, ...reflectors(c).map((r) => r.rim), wide(k, arc([0, z], lip, r + .012, -q / 2, Math.PI + q / 2, n), lipIn, half + .008), ...sixes(c, "body.inner").slice(1).map((s) => block(k, s)), ...blocks(c, "body.lamp_back")), ...(c.p("cab.close") ? blocks(c, "body.hatch_seal") : []), block(k, sixes(c, "body.inner")[0]!), block(k, six(c, "body.camera"))),
    ];
  },
  C_number_plates: (c) => { const p = numberPlates(c); return [c.kit.part("trim_dark", ...p.holders), c.kit.part("plate_white", ...p.fields)]; },
  C_rear_hatch(c) {
    const k = c.kit, e = c.p("body.edge"), at: Vec3 = [(c.arr("body.ends") as number[])[0]!, 0, (c.arr("hatch.panel") as number[])[5]!], p = six(c, "hatch.panel"), lift = c.p("stripes.lift");
    return [k.part("fire_red", ...from(k, at, [block(k, p, e / 2)])), k.part("mark_yellow", ...from(k, at, pair(k, ...stripes(four(c, "stripes.hatch"), c.p("stripes.pitch")).map((o) => facing(k, o, p[0] - lift, p[0]))))), k.part("trim_dark", ...from(k, at, [block(k, six(c, "hatch.handle"), e / 2)]))];
  },
  C_roof_ladder(c) {
    const k = c.kit, [a, b, thick, high] = four(c, "ladder.rails"), rails = c.arr("ladder.at") as unknown as Vec2[], [n, r] = c.arr("ladder.rungs") as Vec2;
    return k.part("rim_grey", ...rails.map(([y, z]) => block(k, [a, b, y - thick / 2, y + thick / 2, z, z + high])), ...[0, 2].flatMap((i) => { const [y0, z] = rails[i]!, y1 = rails[i + 1]![0]; return Array.from({ length: n }, (_, j) => k.translate(across(k, k.cylinder(r, y1 - y0, { segments: 6 })), [a + (j + .5) * (b - a) / n, y0, z + high / 2])); }), ...blocks(c, "ladder.feet"));
  },
};
/** A drawing [aside, up] with a hole in it, made solid between two places ahead. */
function facing2(k: Ctx["kit"], outline: Vec2[], hole: Vec2[], x0: number, x1: number): Mesh { return k.translate(k.rotate(k.rotate(pierced(k, outline, [hole], x1 - x0), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [x0, 0, 0]); }
