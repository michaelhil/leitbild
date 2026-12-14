// The vehicle's face: lower bumper, intakes, grille, headlamps, number plate. Everything is drawn round the nose (trim-fit.ts): metres
// from the middle along the body, and height.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { dense, drawnIn, frame, ribbon, type Surface } from "../../../../generator/panels.ts";
import { archEnd, block, both, circle, dome, fill, of, places, skirt, soft, steps, strip, tile, type Level } from "./trim-fit.ts";

/** An opening with a frame round it and bars across; `bars` gives their number and width, how far out their lower and upper edge are, and how far a straight piece may leave the body's bend. */
function slatted(at: Surface, line: Vec2[], rim: number, lift: number, out: number[], bars: number[]): [Mesh[], Mesh] {
  const inner = drawnIn(line, rim), zs = inner.map((p) => p[1]), z0 = Math.min(...zs), z1 = Math.max(...zs), [count, wide, d0, d1] = bars as [number, number, number, number];
  const reach = (z: number) => { const xs = inner.flatMap((p, i) => { const q = inner[(i + 1) % inner.length]!; return (p[1] - z) * (q[1] - z) <= 0 && p[1] !== q[1] ? [p[0] + ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1])] : []; }); return [Math.min(...xs) - rim / 2, Math.max(...xs) + rim / 2] as const; };
  const slats = steps(z0, z1, count + 1).slice(1, -1).map((z) => { const [a, b] = reach(z); return strip(at, places(at, a, b, z, bars[4]!), [[z - wide / 2, d0], [z + wide / 2, d1]], bars[4]!); });
  return [[frame(line, inner, at, lift, out[1]!), ...slats], fill(at, drawnIn(line, rim / 2), out[0]! / 2, out[0]!, Math.ceil((z1 - z0) / out[2]!), out[3]!)];
}

export function face(c: Ctx, front: Level): Part[] {
  const k = c.kit, { n, a, l } = of(c, "trim"), at = front.at, fine = n("outline_step"), turn = n("turn_step"), dark: Mesh[] = [], glass: Mesh[] = [], clear: Mesh[] = [], mirrored = (o: number[][]) => [...o, ...o.map(([s, z, r]) => [-s!, z!, r!]).reverse()];
  // the skirt, from wheel arch to wheel arch; in the middle it bulges to a flat field for the number plate
  const section = l("bumper"), [half, p0, p1, px, pt, slope] = a("front_plate") as [number, number, number, number, number, number], pad = half + n("plate_border"), end = archEnd(c, front, 1), half0 = a("bumper_places"), sides = [...half0.map((v) => -v).reverse(), 0, ...half0];
  dark.push(skirt(at, sides, half0.at(-2)!, end, section, n("lift"), n("bumper_crease"), (p, s, d) => { const q = at(s, p[2], d), z = p[2], flat = px - pt - slope * Math.max(0, Math.abs(q[1]) - pad); return z > section[0]![0]! && z < section.at(-1)![0]! && q[0] < flat ? [flat, q[1], z] : q; }));
  const tray = n("tray"), floor = sides.map((s): Vec2 => { const p = at(Math.sign(s) * Math.min(Math.abs(s), end(section[1]![0]!)), section[1]![0]!, 0); return [p[0], p[1]]; }); dark.push(k.translate(k.extrude(floor, tray), [0, 0, section[0]![0]!]));
  clear.push(block(k, [px - pt, px], [-half, half], [p0, p1]));
  for (const [line, bars] of [[l("grille"), a("grille_bars")], [l("intake"), a("intake_bars")]] as const) { const [m, field] = slatted(at, dense(soft(mirrored(line), turn), fine), n("grille_rim"), n("lift"), a("grille_out"), bars); dark.push(...m); glass.push(field); }
  // fog lamps in a dark field beside the lower intake
  const fog = dense(soft(l("fog_field"), turn), fine), [fs, fz, fr, fo, fd] = a("fog") as [number, number, number, number, number];
  glass.push(both(k, fill(at, drawnIn(fog, n("grille_rim") / 2), a("grille_out")[0]! / 2, a("grille_out")[0]!, 2, a("grille_out")[3]!))); dark.push(both(k, frame(fog, drawnIn(fog, n("grille_rim")), at, n("lift"), a("grille_out")[1]!), frame(circle(fs, fz, fr + fo, n("lens_faces")), circle(fs, fz, fr, n("lens_faces")), at, 0, fd)));
  clear.push(both(k, dome(at, fs, fz, fr, 0, fd / 2, fd / 2, n("lens_faces"))));
  // headlamps: a glossy cover, under it two round lamps with their rings, the running light along the lower edge, the indicator at the outer end
  const lamp = dense(soft(l("headlamp"), turn), fine), [cover, edge, sag] = a("headlamp_out") as [number, number, number], light = n("lamp_proud"), ring = a("lamp_ring"), run = l("running_light") as Vec2[];
  glass.push(both(k, fill(at, lamp, n("lift"), cover, 3, sag, edge)));
  clear.push(both(k, ...l("lamps").flatMap(([s, z, r]) => [frame(circle(s!, z!, r!, n("lens_faces")), circle(s!, z!, r! - ring[0]!, n("lens_faces")), at, cover - light, cover + light), dome(at, s!, z!, r! - ring[1]!, cover - light, cover, light + ring[2]!, n("lens_faces"))]),
    ribbon(run.flatMap((q, i): Vec2[] => { const p = run[i - 1]; return p ? places(at, p[0], q[0], (p[1] + q[1]) / 2, sag).slice(1).map((v): Vec2 => [v, p[1] + ((q[1] - p[1]) * (v - p[0])) / (q[0] - p[0])]) : [q]; }), n("running_light_width"), at, cover - light, cover + light), ...l("indicator").map(([s0, z0, s1, z1]) => tile(at, places(at, s0!, s1!, z0!, sag), [z0!, z1!], cover - light, cover + light, light))));
  return [k.part("trim_dark", ...dark), k.part("glass_dark", ...glass), k.part("lamp_clear", ...clear)];
}
