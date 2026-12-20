// The fire extinguisher on its bracket, and the boxes for sharps and waste.
import type { Ctx } from "../../../../generator/assemble.ts";
import { box, cylinder, loft, part, rotate, translate, tubePath, type Mesh, type Part } from "../../../../generator/kit.ts";
import { dense, panel, softBox, softRect } from "../../../../generator/panels.ts";
import { TAU, aim, bezier, rounded, turned, type Corner } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { flat, round, webbing } from "./carried-soft.ts";

const list = (c: Ctx, thing: string) => (k: string) => c.arr(`${thing}.${k}`) as number[];

/** Its bracket on the lining at -y, the gauge toward the middle of the vehicle, the hose toward the front. */
export function fireExtinguisher(c: Ctx): Part[] {
  const a = list(c, "fire_extinguisher"), k = c.kit, [seg, few] = a("facets") as Vec2, [y0, foot] = a("stands") as Vec2, on = (m: Mesh) => translate(m, [0, y0, foot]);
  const [across, high] = a("size") as Vec2, R = across / 2, shell = rounded((c.arr("fire_extinguisher.shell") as Vec3[]).map(([inside, z, r]): Corner => [R - inside, z, r]), false), red = [turned(k, [[0, shell[0]![1]], ...shell, [0, shell.at(-1)![1]]], seg)], dark: Mesh[] = [];
  // valve: neck, block, gauge, the two levers with the pin between them
  const [nr, nh, vw, vl, vh, z0] = a("valve") as number[], [gr, gt] = a("gauge") as Vec2, z1 = z0! + nh!;
  const dial = (m: Mesh) => aim(k, m, [0, vl! / 2 - gt / 4, z1 + vh! / 2], [0, 1, 0]); dark.push(translate(cylinder(nr!, nh! * 3 / 2, { segments: few, bevel: nr! / 6 }), [0, 0, z0!]), translate(softBox(vw!, vl!, vh!, vw! / 5, 1), [0, 0, z1]), dial(turned(k, [[0, 0], [gr, 0], [gr, gt], [gr * 4 / 5, gt], [gr * 4 / 5, gt * 7 / 10], [0, gt * 7 / 10]], few)));
  red.push(dial(rotate(translate(box(gr * 11 / 10, gr / 6, gt * 5 / 6), [gr / 5, 0, 0]), [0, 0, 1], TAU / 8)));
  const [lw, lt] = a("lever") as Vec2; for (const line of [c.arr("fire_extinguisher.lower_lever") as Vec2[], (c.arr("fire_extinguisher.upper_lever") as Vec2[]).map(([x, down]): Vec2 => [x, high + down])]) dark.push(rotate(webbing(line, lt, lw), [1, 0, 0], TAU / 4));
  const [pr, pl, px, pz, ring] = a("pin") as number[]; red.push(aim(k, cylinder(pr!, pl!, { segments: 6 }), [px!, -pl! / 3, pz!], [0, 1, 0]), aim(k, turned(k, [[ring! - pr!, 0], [ring!, -pr!], [ring! + pr!, 0], [ring!, pr!]], few), [px!, (pl! * 2) / 3 + ring!, pz!], [1, 0, 0]));
  // hose from the valve down along the shell to its nozzle
  const [hr, nozzle, hn] = a("hose") as Vec3, line = c.arr("fire_extinguisher.hose_line") as Vec3[], flatLine = bezier(line.map(([x, , z]): Vec2 => [x, z]), hn).map(([x, z], i): Vec3 => [x, line[0]![1] + ((line[3]![1] - line[0]![1]) * i) / hn, z]), end = flatLine.at(-1)!;
  dark.push(tubePath(flatLine, hr, { segments: 8 }), translate(cylinder(hr * 11 / 10, nozzle, { segments: few, radiusTop: hr * 8 / 5, bevel: hr / 5 }), [end[0], end[1], end[2] - nozzle * 9 / 10]));
  // bracket: back plate on the lining, foot it stands on, strap with its clip
  const [bw, bt, bh, wall, shelf] = a("bracket") as number[], [sz, sw, st] = a("strap") as Vec3, circle = Array.from({ length: seg }, (_, i): Vec2 => [R * Math.cos((i / seg) * TAU), R * Math.sin((i / seg) * TAU)]);
  dark.push(translate(box(bw!, bt!, bh!, { bevel: bt! / 4 }), [0, wall! + bt! / 2, -shelf!]), translate(cylinder(R * 21 / 20, shelf!, { segments: seg, bevel: shelf! / 3 }), [0, 0, -shelf!]), translate(box(bw!, -wall!, shelf!, { bevel: shelf! / 4 }), [0, wall! / 2, -shelf!]));
  for (const z of [sz, sz * 5 / 2]) dark.push(round(circle, z, z + sw, st, st), translate(box(bw! / 2, -wall! - R, sw), [0, (wall! - R) / 2, z])); dark.push(translate(softBox(sw * 3 / 2, st * 5, sw * 6 / 5, st, 1), [0, R + st * 3 / 2, sz * 5 / 2 - sw / 10]));
  return [part("signal_red", red.map(on)), part("trim_dark", dark.map(on))];
}

/** The sharps box in front, within reach from the middle; behind it the bin, its bag turned over the rim. */
export function wasteAndSharps(c: Ctx): Part[] {
  const a = list(c, "waste"), [n, seg, b] = a("fineness") as Vec3, yellow: Mesh[] = [], light: Mesh[] = [];
  const [across, high] = a("sharps_size") as Vec2, [r0, r1, y] = a("sharps_box") as Vec3, [lh, lt] = a("sharps_lid") as Vec2, lr = across / 2, h = high - lh, [fw, ft, fx] = a("sharps_flap") as Vec3, wide = (z: number) => r0 + ((r1 - r0) * z) / h, stand = (m: Mesh, z = 0) => translate(m, [0, y, z]);
  yellow.push(stand(turned(c.kit, [[0, 0], [r0 - b, 0], [r0, b], ...a("sharps_ribs").flatMap((z): Vec2[] => [[wide(z) - b, z], [wide(z) + b / 2, z + b], [wide(z) + b / 2, z + 3 * b], [wide(z), z + 4 * b]]), [r1, h + b], [0, h + b]], seg)), stand(turned(c.kit, rounded([[0, h], [lr, h, b], [lr, h + lt, b], [lr - 2 * b, h + lt * 3 / 2, b], [lr - 4 * b, h + lh, b], [0, h + lh]], false), seg)));
  light.push(stand(translate(panel(softRect(-fw, -fw / 2, fw * 0.5, fw / 2, fw / 2 - b, n), flat, 0, ft, { bevel: ft / 3 }), [fx, 0, 0]), h + lh - b / 2), stand(translate(box(b * 3, fw * 4 / 5, ft * 2, { bevel: b / 3 }), [fx + fw * 2 / 5, 0, 0]), h + lh - b / 2));
  // the bin narrows downward; the bag hangs over its rim in folds and is open to a hand's depth
  const [bw, bd, br, bh, by, taper] = a("bin") as number[], [wall, hang, loose, folds, depth, step] = a("bag") as number[], ringAt = (grow: number, z: number, step: number) => dense(softRect(-bw! / 2 - grow, -bd! / 2 - grow, bw! / 2 + grow, bd! / 2 + grow, br! + grow, n), step).map(([p, q]): Vec3 => [p, q + by!, z]), narrow = (z: number) => -taper! * (1 - z / bh!);
  light.push(loft([ringAt(narrow(0) - b, 0, 1), ringAt(narrow(0), b, 1), ringAt(0, bh! - hang! / 2, 1)]));
  const skin: Vec3[] = [[2, hang!, 1], [3, hang! * 2 / 5, 0.5], [2, b, 0], [0, 0, 0], [-2, b, 0], [-3, depth! * 0.5, 0.5], [-6, depth!, 1]];
  light.push(loft(skin.map(([out, down, wavy]) => ringAt(out * wall!, bh! - down, step!).map((p, i, o): Vec3 => { const s = wavy * loose! * Math.sin((i / o.length) * TAU * folds!), l = Math.hypot(p[0], p[1] - by!); return [p[0] * (1 + s / l), by! + (p[1] - by!) * (1 + s / l), p[2] + (out > 0 ? s * 2 * wavy : 0)]; }))));
  return [part("box_yellow", yellow), part("case_light", light)];
}
