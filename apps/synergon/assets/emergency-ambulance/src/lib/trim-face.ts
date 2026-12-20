// The vehicle's face: lower bumper, intakes, grille, headlamps, number plate. Everything is drawn round the nose (trim-fit.ts): metres
// from the middle along the body, and height.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { dense, drawnIn, frame, ribbon, type Surface } from "../../../../generator/panels.ts";
import { archEnd, block, both, circle, fill, follow, levelOut, of, places, ringOn, roundOn, skirt, soft, steps, strip, type Level } from "./trim-fit.ts";

/** An opening with a frame round it, a dark field in it and bars across; `bars` gives their number and width, how far out their lower and upper edge are,
 *  and how far out their back is: in front of the field by more than a straight piece may leave the body's bend (`sag`), so that a dark slot stays between
 *  them. Field and bars stand out level (levelOut, over a chord of `chord`), so that the bars are straight and of even depth; the field is drawn in pieces
 *  `piece` high. */
function slatted(at: Surface, line: Vec2[], rim: number, lift: number, out: number[], bars: number[], chord: number, piece: number, sag: number): Mesh[] {
  const flat = levelOut(at, chord), inner = drawnIn(line, rim), zs = inner.map((p) => p[1]), z0 = Math.min(...zs), z1 = Math.max(...zs), [count, wide, d0, d1] = bars as [number, number, number, number];
  const reach = (z: number) => { const xs = inner.flatMap((p, i) => { const q = inner[(i + 1) % inner.length]!; return (p[1] - z) * (q[1] - z) <= 0 && p[1] !== q[1] ? [p[0] + ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1])] : []; }); return [Math.min(...xs) - rim / 2, Math.max(...xs) + rim / 2] as const; };
  const slats = steps(z0, z1, count + 1).slice(1, -1).map((z) => { const [a, b] = reach(z); return strip(flat, places(at, a, b, z, sag), [[z - wide / 2, d0], [z + wide / 2, d1]], bars[4]!); });
  return [frame(line, inner, at, lift, out[1]!), ...slats, fill(flat, drawnIn(line, rim / 2), out[0]! / 2, out[0]!, Math.ceil((z1 - z0) / piece), sag)];
}

/** `lit`: the lamps that light by themselves, drawn on the left. */
export function face(c: Ctx, front: Level): { parts: Part[]; lit: { head: Mesh[]; indicator: Mesh[] } } {
  const k = c.kit, { n, a, l } = of(c, "trim"), at = front.at, fine = n("outline_step"), turn = n("turn_step"), lift = n("lift"), dark: Mesh[] = [], clear: Mesh[] = [], mirrored = (o: number[][]) => [...o, ...o.map(([s, z, r]) => [-s!, z!, r!]).reverse()];
  // the skirt, from wheel arch to wheel arch; in the middle it bulges to a flat field for the number plate
  const section = l("bumper"), [half, p0, p1, px, pt, slope] = a("front_plate") as [number, number, number, number, number, number], pad = half + n("plate_border"), end = archEnd(c, front, 1), half0 = a("bumper_places"), sides = [...half0.map((v) => -v).reverse(), 0, ...half0];
  dark.push(skirt(at, sides, half0.at(-2)!, end, section, lift, n("bumper_crease"), (p, s, d) => { const q = at(s, p[2], d), z = p[2], flat = px - pt - slope * Math.max(0, Math.abs(q[1]) - pad); return z > section[0]![0]! && z < section.at(-1)![0]! && q[0] < flat ? [flat, q[1], z] : q; }));
  const tray = n("tray"), floor = sides.map((s): Vec2 => { const p = at(Math.sign(s) * Math.min(Math.abs(s), end(section[1]![0]!)), section[1]![0]!, 0); return [p[0], p[1]]; }); dark.push(k.translate(k.extrude(floor, tray), [0, 0, section[0]![0]!]));
  clear.push(block(k, [px - pt, px], [-half, half], [p0, p1]));
  for (const [line, bars] of [[l("grille"), a("grille_bars")], [l("intake"), a("intake_bars")]] as const) dark.push(...slatted(at, dense(soft(mirrored(line), turn), fine), n("grille_rim"), lift, a("grille_out"), bars, fine / 2, n("field_piece"), n("sag")));
  // fog lamps in a dark field beside the lower intake; the lens stands clear of field and ring
  const fog = dense(soft(l("fog_field"), turn), fine), [fs, fz, fr, fo, fd] = a("fog") as [number, number, number, number, number], out = a("grille_out")[0]!;
  dark.push(both(k, fill(at, drawnIn(fog, n("grille_rim") / 2), out / 2, out, 2, n("sag")), frame(fog, drawnIn(fog, n("grille_rim")), at, lift, a("grille_out")[1]!), frame(circle(fs, fz, fr + fo, n("lens_faces")), circle(fs, fz, fr, n("lens_faces")), at, 0, fd)));
  clear.push(both(k, roundOn(at, fs, fz, [[0, out / 2], [fr, out / 2], [fr, fd], [(fr * 2) / 3, fd + lift / 2], [0, fd + lift]], n("lens_faces"))));
  // headlamps: no cover (the part has no clear material); a dark pan with a sloping bezel; in it two projectors, each a dark sloping ring round a bowl
  // that falls to a domed lens below the ring's face (their backs and those of the lights lie on the floor's face: far enough from its back,
  // which the curve would otherwise let them cross); the running light along the lower edge; the indicator at the outer end, its fields ridged
  const [floorAt, top, wide, edge] = a("headlamp_pan") as [number, number, number, number], sag = n("sag"), lamp = follow(at, dense(soft(l("headlamp"), turn), fine), sag), [ring, inset, lens, foot, dome] = a("projector"), cap = l("lens_dome"), faces = n("lamp_faces"), light = n("lamp_proud"), run = l("running_light") as Vec2[], inner = drawnIn(lamp, wide);
  dark.push(both(k, fill(at, drawnIn(lamp, wide / 2), lift, floorAt, 3, sag), lattice(lamp.length, 1, (i, j, s) => at(...(j ? inner : lamp)[i]!, s ? (j ? top : edge) : lift), { wrap: true }),
    ...l("lamps").map(([s, z, r]) => ringOn(at, s!, z!, [[r!, floorAt], [r! - ring!, top], [r! - ring!, floorAt]], faces, n("lamp_crease")))));
  const seat = n("seat"), head = l("lamps").map(([s, z, r]) => { const ri = r! - ring!, rl = ri * lens!, base = floorAt + foot!; return roundOn(at, s!, z!, [[0, floorAt + seat], [ri - seat, floorAt + seat], [ri - seat, top - inset!], [rl, base], ...cap.map(([u, v]) => [rl * u!, base + dome! * v!]), [0, base + dome!]], faces, n("lamp_crease")); });
  clear.push(both(k, ribbon(run.flatMap((q, i): Vec2[] => { const p = run[i - 1]; return p ? places(at, p[0], q[0], (p[1] + q[1]) / 2, sag / 2).slice(1).map((v): Vec2 => [v, p[1] + ((q[1] - p[1]) * (v - p[0])) / (q[0] - p[0])]) : [q]; }), n("running_light_width"), at, floorAt, floorAt + light)));
  const indicator = l("indicator").map(([s0, z0, s1, z1]) => strip(at, places(at, s0!, s1!, z0!, sag / 2), [[z0!, floorAt + light / 2], [(z0! + z1!) / 2, floorAt + light], [z1!, floorAt + light / 2]], floorAt + seat));
  return { parts: [k.part("trim_dark", ...dark), k.part("lamp_clear", ...clear)], lit: { head, indicator } };
}
