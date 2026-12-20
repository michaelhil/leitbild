// The carrying chair, folded, and the scoop stretcher: frames of light tube with what the patient sits or lies on.
import type { Ctx } from "../../../../generator/assemble.ts";
import { cylinder, mirrorY, part, rotate, translate, tubePath, type Mesh, type Part } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import { dense, frame, softRect } from "../../../../generator/panels.ts";
import { TAU, aim, bends, turned } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { cushion, flat, round, swell } from "./carried-soft.ts";

const list = (c: Ctx, thing: string) => (k: string) => c.arr(`${thing}.${k}`) as number[];
const pair = (m: Mesh) => [m, mirrorY(m)];

/** Drawn as it stands, folded: x to its front, z up. It is laid on its long side, its head to the rear and its seat to the middle. */
export function carryingChair(c: Ctx): Part[] {
  const a = list(c, "carrying_chair"), k = c.kit, [high, wide] = a("size") as Vec3, [tr, bend, seg] = a("tube") as Vec3, half = wide / 2 - tr, tube = (points: Vec3[], r = tr) => tubePath(bends(points, bend, 3), r, { segments: seg }), steel: Mesh[] = [], dark: Mesh[] = [];
  const across = (m: Mesh, p: Vec3) => aim(k, m, p, [0, 1, 0]), rail = (x: number, z: number, y: number, r = tr) => across(cylinder(r, 2 * y, { segments: seg }), [x, -y, z]);
  // the back's frame with the telescopic head handle in it, the folded seat's frame, the legs folded up behind it
  const [bx, b0, b1, inner, hz] = a("back") as number[], [sx, sy, s0, s1] = a("seat") as [number, number, number, number], [lx, ly, l0, l1] = a("legs") as [number, number, number, number], top = high - tr * 3 / 2;
  steel.push(...pair(tube([[bx!, half, b0!], [bx!, half, b1!]])), tube([[bx!, half, hz!], [bx!, half, top], [bx!, -half, top], [bx!, -half, hz!]], inner!), ...a("rails").map((z) => rail(bx!, z, half)), tube([[sx, sy, s0], [sx, sy, s1], [sx, -sy, s1], [sx, -sy, s0]]), rail(sx, s0, half), ...pair(tube([[lx, ly, l1], [lx, ly, l0]])), rail(lx, l1, half), rail(lx, l0, ly), ...pair(translate(k.box(sx - bx! + 2 * tr, tr / 2, s0 - l1 + 3 * tr, { bevel: tr / 9 }), [(sx + bx!) / 2, half + tr / 4, l1 - tr * 3 / 2])));
  for (const [y, z] of c.arr("carrying_chair.collars") as number[][]) steel.push(...pair(translate(cylinder(tr * 3 / 2, tr * 3, { segments: seg }), [bx!, y! * half, z!])));
  // fabric of back and seat, laced round the frame
  const [ft, fr, sag] = a("fabric") as Vec3, sheet = (x: number, y: number, z0: number, z1: number, out: number) => { const o = dense(softRect(-y, z0, y, z1, fr, 2), (z1 - z0) / 3); return translate(rotate(rotate(swell(translate(cushion(o, ft, ft / 2, 1, 2), [0, 0, -ft / 2]), [-y, z0, -ft / 2], [y, z1, ft / 2], [0, 0, sag * out]), [1, 0, 0], TAU / 4), [0, 0, 1], TAU / 4), [x, 0, 0]); };
  dark.push(sheet(bx!, half + tr, a("rails")[1]!, b1!, 0), sheet(sx, sy + tr * 6 / 5, s0 + 2 * tr, s1 + tr * 6 / 5, 1));
  // grips of the head handle and of the two foot handles that swing out of the legs
  const [gr, gl, gx, gy, g0] = a("grips") as [number, number, number, number, number], grip = cylinder(gr, gl, { segments: seg + 1, bevel: gr / 4 });
  dark.push(...pair(across(grip, [bx!, bend, top])), ...pair(translate(grip, [gx, gy, g0]))); steel.push(...pair(tube([[lx, gy, g0 + 2 * gl], [gx, gy, g0 + 2 * gl], [gx, gy, g0 + gl / 2]], inner!)), rail(lx, g0 + 2 * gl, gy, inner!));
  // wheels: tyre and disc
  const wheel = (r: number, w: number, y: number, x: number) => { const on = (m: Mesh) => pair(across(m, [x, y - w / 2, r])); dark.push(...on(turned(k, [[r * 7 / 10, w / 10], [r * 9 / 10, 0], [r, w / 4], [r, w * 3 / 4], [r * 9 / 10, w], [r * 7 / 10, w * 9 / 10]], 14))); steel.push(...on(turned(k, [[0, w / 10], [r * 3 / 4, w * 3 / 10], [r * 3 / 4, w * 7 / 10], [0, w * 9 / 10]], 12))); };
  const [R, rw, rx, r2, fw, fx, fy] = a("wheels") as number[]; wheel(R!, rw!, half - tr - rw! * 3 / 5, rx!); wheel(r2!, fw!, fy!, fx!); steel.push(rail(rx!, R!, half, inner!));
  // the two belt tracks that run down the stairs: rail, belt with its ribs, arms to the frame
  const [tx, ty, t0, t1, tw, th, belt, ribs] = a("tracks") as number[], loop = (grow: number) => dense(softRect(tx! - th! / 2 - grow, t0! - grow, tx! + th! / 2 + grow, t1! + grow, th! / 2 + grow, 3), 1), standing = (m: Mesh) => rotate(m, [1, 0, 0], TAU / 4);
  dark.push(...pair(translate(standing(frame(loop(belt!), loop(0), flat, -tw! / 2, tw! / 2)), [0, ty!, 0])), ...Array.from({ length: ribs! }, (_, i) => t0! + th! / 2 + ((t1! - t0! - th!) * (i + 0.5)) / ribs!).flatMap((z) => pair(translate(k.box(belt!, tw!, belt!), [tx! - th! / 2 - belt! * 5 / 4, ty!, z]))));
  steel.push(...pair(translate(standing(translate(k.extrude(loop(-belt! / 4), tw! * 7 / 10), [0, 0, (-tw! * 7 / 10) / 2])), [0, ty!, 0])), ...a("track_arms").flatMap((z) => [rail(tx!, z, half, inner!), ...pair(aim(k, cylinder(inner!, bx! - tx!, { segments: seg }), [tx!, half, z], [1, 0, 0]))]));
  // belts round the folded chair, with their buckles
  const [bt, bw, reach] = a("belt") as Vec3, girth = softRect(bx! - tr, -half - tr, sx + tr + sag, half + tr, reach, 2);
  for (const z of a("belts")) dark.push(round(girth, z - bw / 2, z + bw / 2, bt, bt), translate(k.box(4 * bt, bw * 3 / 2, bw * 4 / 3, { bevel: bt }), [sx + tr + sag + bt, half / 3, z - bw * 2 / 3]));
  const lay = (m: Mesh) => translate(rotate(rotate(m, [0, 1, 0], -TAU / 4), [1, 0, 0], -TAU / 4), [high / 2, 0, half + tr * 3 / 2]);
  return [part("tube_steel", steel.map(lay)), part("bag_dark", dark.map(lay))];
}

/** Standing on its foot end, shortened: z along it, x across, the side that takes the patient toward +y. Drawn as its left half and mirrored. */
export function scoopStretcher(c: Ctx): Part[] {
  const a = list(c, "scoop_stretcher"), k = c.kit, [long, wide] = a("size") as Vec2, [tr, bend, seg] = a("tube") as Vec3, [thick] = a("sheet") as [number], out: Mesh[] = [], halves = (m: Mesh) => [m, rotate(mirrorY(rotate(m, [0, 0, 1], TAU / 4)), [0, 0, 1], -TAU / 4)];
  const ease = (points: number[][], z: number) => { const past = points.findIndex((p) => p[0]! >= z), i = past < 0 ? points.length - 1 : Math.max(1, past), [z0, v0] = points[i - 1]! as Vec2, [z1, v1] = points[i]! as Vec2; return v0 + ((v1 - v0) * (z - z0)) / (z1 - z0); };
  // each half: an upper and a lower blade. Across: from the tube down the slope to the thin inner edge
  for (const name of ["upper", "lower"]) {
    const given = c.arr(`scoop_stretcher.${name}_edge`) as number[][], line = name === "upper" ? given.map(([below, inside]) => [long - tr - below!, wide / 2 - tr - inside!]) : given, cols = c.arr(`scoop_stretcher.${name}_lines`) as number[], across = c.arr("scoop_stretcher.slope") as number[][], [back, gap] = a(`${name}_place`) as Vec2;
    const at = (i: number, j: number, s: 0 | 1): Vec3 => { const z = cols[i]!, [t, y] = across[j]! as Vec2, x1 = ease(line, z), end = j === across.length - 1 ? ease(c.arr("scoop_stretcher.inner_edge") as number[][], z) : 0; return [x1 + (gap - x1) * t + end, back + y + (s ? thick : 0), z]; };
    out.push(...halves(lattice(cols.length - 1, across.length - 1, at, { open: (i, j) => j === 1 && i % 2 === 1, crease: 35 })));
    const rim: Vec3[] = line.map(([z, x]): Vec3 => [x!, back + across[0]![1]!, z!]); out.push(...halves(tubePath(bends(rim, bend, 3), tr, { segments: seg })));
  }
  // the couplings at head and foot, where the halves come apart, the locks of the sliding foot part, and cross ribs under the blades
  for (const [x, y, z, sx, sy, sz, r] of c.arr("scoop_stretcher.blocks") as number[][]) out.push(...(x ? halves : (m: Mesh) => [m])(translate(k.box(sx!, sy!, sz!, { bevel: r! }), [x!, y!, z!])));
  for (const [x0, x1, y0, y1, z] of c.arr("scoop_stretcher.ribs") as number[][]) out.push(...halves(tubePath([[x0!, y0!, z!], [x1!, y1!, z!]], tr / 2, { segments: 5 })));
  return [part("box_yellow", out)];
}
