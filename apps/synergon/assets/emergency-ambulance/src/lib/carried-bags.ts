// The soft things: emergency backpack, medicine bag, vacuum mattress in its bag, splint bag with neck collars.
import type { Ctx } from "../../../../generator/assemble.ts";
import { box, cylinder, loft, merge, part, recomputeNormals, rotate, translate, type Mesh, type Part } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import { dense, softBox, softRect, type Surface } from "../../../../generator/panels.ts";
import { TAU, aim, bezier, smooth } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { cushion, flat, padded, round, swell, upright, webbing, wrapped } from "./carried-soft.ts";

const list = (c: Ctx, thing: string) => (k: string) => c.arr(`${thing}.${k}`) as number[], rows = (c: Ctx, key: string) => c.arr(key) as number[][];
const both = (f: (side: 1 | -1) => Mesh | Mesh[]) => [f(1), f(-1)].flat(), up = (m: Mesh) => rotate(m, [1, 0, 0], -TAU / 4);
/** A grab handle: webbing from (a0, b) up and over to (a1, b), `rise` high. */
const arch = (a0: number, a1: number, b: number, rise: number, t: number, width: number) => { const top = b + ((rise - t) * 4) / 3; return webbing(bezier([[a1, b], [a1, top], [a0, top], [a0, b]], 8), -t, width); };
/** A zip round a bag at depth `at`, and the slider with its puller that stands on it. */
const zip = (c: Ctx, outline: Vec2[], at: number, part = 1) => { const [tape, proud] = c.arr("bags.zip") as Vec2; return round(outline, at - (tape * part) / 2, at + (tape * part) / 2, proud, proud); };
const slider = (c: Ctx) => { const [w, l, h] = c.arr("bags.slider") as Vec3; return merge(box(w, w, h), translate(box(l, w * 3 / 5, h / 3), [l / 2, 0, h / 2])); };
/** A buckle, lying on z = 0. */
const buckle = (w: number, l: number, h: number) => box(w, l, h, { bevel: h / 3 });

/** Pockets toward -x, straps toward the partition. */
export function backpack(c: Ctx): Part[] {
  const a = list(c, "backpack"), [width, depth, height] = a("size") as Vec3, [side, front, behind, above] = a("beyond") as [number, number, number, number], [low, top, rim] = a("corners") as Vec3, [step, n] = c.arr("bags.fineness") as Vec2, [t, narrow, wide] = a("webbing") as Vec3, [foot, skin] = a("trim") as Vec2;
  const W = width - 2 * side, D = depth - front - behind, H = height - above, face = dense(softRect(-W / 2, skin, W / 2, H, [low, low, top, top], n + 1), step), girth = dense(softRect(-W / 2, 0, W / 2, D, rim, n), step);
  const red = [cushion(face, D, rim, 3)], dark: Mesh[] = [], lip = (r: number, b: number) => (b >= r ? 0 : r - Math.sqrt(r * r - (r - b) ** 2));
  dark.push(loft([0, low / 9, low / 3, low, foot].map((b) => girth.map(([p, q]): Vec3 => [p * (1 + (2 * (skin - lip(low, b))) / W), b, D / 2 + (q - D / 2) * (1 + (2 * (skin - lip(rim, b))) / D)])), { crease: 60 }));
  const [at, ...pulls] = a("zip"); dark.push(zip(c, face, at! * D), ...pulls.map((p) => translate(up(slider(c)), [p, H, at! * D])));
  // pockets in front and at the sides, each with its zip
  const hang = (m: Mesh) => rotate(rotate(m, [0, 0, 1], -TAU / 4), [0, 1, 0], TAU / 4), pocket = (w: number, h: number, d: number, r: number, n: number): [Mesh, Mesh[]] => { const o = dense(softRect(-w / 2, 0, w / 2, h, r, n), step), sunk = rim / 4, m = (x: Mesh) => translate(swell(x, [-w / 2, 0, -d], [w / 2, h, d], [0, 0, d / 4]), [0, 0, -sunk]); return [m(cushion(o, d + sunk, d * 3 / 5, 2, 3, 0)), [zip(c, o, sunk + d * 3 / 10, 0.5), translate(hang(slider(c)), [w / 2, h * 4 / 5, sunk + d * 3 / 10])].map(m)]; };
  for (const [b, w, h, d, r] of rows(c, "backpack.front_pockets")) { const [body, zips] = pocket(w!, h!, d!, r!, 3), to = (m: Mesh) => translate(m, [0, b!, D]); red.push(to(body)); dark.push(...zips.map(to)); }
  const [b, w, h, deep, r] = a("side_pocket") as [number, number, number, number, number], [body, zips] = pocket(w, h, deep, r, 2), flank = (s: 1 | -1) => (m: Mesh) => translate(rotate(m, [0, 1, 0], (s * TAU) / 4), [(s * W) / 2, b, D / 2]);
  red.push(...both((s) => flank(s)(body))); dark.push(...both((s) => zips.map(flank(s))));
  // what it is carried by: pad on the back, shoulder straps, hip belt folded round the sides, handle
  const [pw, ph, pt, pb] = a("back_pad") as [number, number, number, number], rear: Surface = (p, q, d) => [p, q, -d], strap = (key: string, s: number, n: number) => padded(rows(c, key).map(([p, ...rest]) => [s * p!, ...rest]), rear, n);
  dark.push(translate(rotate(cushion(dense(softRect(-pw / 2, pb, pw / 2, pb + ph, 3 * pt, 2), step), 2 * pt, pt, 2, 2, 0), [0, 1, 0], TAU / 2), [0, 0, pt]), ...both((s) => [strap("backpack.shoulder", s, 3), strap("backpack.shoulder_web", s, 1)]));
  const [hb, hh, ht, reach] = a("hip_belt") as [number, number, number, number], first = girth.findIndex((p) => p[0] < 0 && p[1] > D / 2), on = wrapped([...girth.slice(first), ...girth.slice(0, first)]), far = W / 2 - rim + (rim * TAU) / 4 + D * reach - rim, mid = on.marks[girth.findIndex((p) => p[0] > -W / 2 + rim - 1e-6) + girth.length - first]! + W / 2 - rim, level: Surface = (p, q, d) => [p, d, q];
  const belt = [-far, hh / 2 - far, ...on.marks.map((m) => m - mid).filter((m) => Math.abs(m) < far - hh * 3 / 5), far - hh / 2, far].map((s) => [mid + s, hb, Math.abs(s) > far - hh / 3 ? narrow : hh, ht, ht / 2]), [strapAt, clip] = a("strap") as Vec2;
  dark.push(padded(belt, on.at, 2), ...[hb, strapAt].map((b) => round(girth, b - narrow / 2, b + narrow / 2, t, t, level)), translate(buckle(clip, narrow * 4 / 3, 4 * t), [0, strapAt - narrow * 2 / 3, D]), translate(arch(-wide, wide, H - t, above + t, t, narrow), [0, 0, D / 2]));
  const done = (m: Mesh) => upright(translate(swell(m, [-W / 2, 0, -D], [W / 2, H, D], a("swell") as Vec3), [0, (a("swell") as Vec3)[1]!, behind - depth / 2]), -TAU / 4);
  return [part("bag_red", red.map(done)), part("bag_dark", dark.map(done))];
}

/** A flat case, standing on its long edge with its back against the rack's back, the lid toward -x. */
export function medicineBag(c: Ctx): Part[] {
  const a = list(c, "medicine_bag"), [width, height, depth] = a("size") as Vec3, [corner, rim, gap, behind] = a("shape") as [number, number, number, number], [t, web] = a("webbing") as Vec2, [step, n] = c.arr("bags.fineness") as Vec2, half = depth / 2, face = dense(softRect(-width / 2, 0, width / 2, height, corner, n), step), shell = (rings: number) => cushion(face, half - gap, rim, 2, rings, 0), at = (m: Mesh, z: number) => translate(m, [0, 0, z]);
  const out = [at(rotate(shell(1), [0, 1, 0], TAU / 2), half - gap), at(shell(3), half + gap), round(face, half - 2 * gap, half + 2 * gap, -gap, 4 * gap), round(face, half - gap - t, half - gap, t / 2, t), round(face, half + gap, half + gap + t, t / 2, t)];
  // on the lid the window for the list of contents, below it a flat pocket; on top the handle, and the two sliders with the numbered seal
  const [ww, wh, wb, edge] = a("window") as [number, number, number, number], [pw, ph, pb, pd] = a("pocket") as [number, number, number, number], [hl, rise, grip] = a("handle") as Vec3, [sx, sw, sh] = a("seal") as Vec3;
  out.push(round(softRect(-ww / 2, wb, ww / 2, wb + wh, edge, 2), depth - t, depth + t, edge, 0), at(cushion(softRect(-pw / 2, pb, pw / 2, pb + ph, edge * 2, 2), pd + t, pd / 2, 1, 2, 0), depth - t), at(arch(-hl, hl, height - t, rise + t, t, web), half), translate(up(softBox(2 * grip, web * 6 / 5, 5 * t, 2 * t, 2)), [0, height + rise - 4 * t, half]));
  out.push(...[-1, 1].map((e) => translate(up(rotate(slider(c), [0, 0, 1], e < 0 ? 0 : TAU / 2)), [sx + e * sw, height - gap, half])), translate(rotate(webbing([[depth, height - sh], [depth, height - rim], [depth - rim * 3 / 10, height - rim * 3 / 10], [depth - rim, height], [half, height]], -t, sw), [0, 1, 0], -TAU / 4), [sx, 0, 0]));
  return [part("mattress_blue", out.map((m) => translate(upright(swell(m, [-width / 2, 0, 0], [width / 2, height, depth], a("swell") as Vec3), -TAU / 4), [behind, 0, a("swell")[1]! + t / 2])))];
}

/** Folded and standing in an open bag, the pump on top under two straps, which pinch the soft folds. Its valve looks to the middle of the vehicle. */
export function vacuumMattress(c: Ctx): Part[] {
  const a = list(c, "vacuum_mattress"), [long, high, hidden] = a("folded") as Vec3, [count, layer, top, end] = a("folds") as [number, number, number, number], [pinch, reach, thin] = a("softness") as Vec3, [bl, bt, bh, br] = a("bag") as [number, number, number, number], [t, web, hem] = a("webbing") as Vec3, straps = a("straps");
  const squeezed = (m: Mesh) => { const o = { ...m, positions: m.positions.slice() }, p = o.positions; for (let i = 0; i < p.length; i += 3) p[i + 1]! *= 1 - pinch * smooth(bh - br, bh + reach, p[i + 2]!) * Math.max(...straps.map((x) => Math.exp(-2 * ((p[i]! - x) / reach) ** 2))); return recomputeNormals(o, 60); };
  // a fold: flat sides and a round top, drawn across at every place along it where it changes; its ends thin out and sink
  const turn = (y: number, half: number, peak: number, k = 6) => Array.from({ length: k + 1 }, (_, i): Vec2 => { const g = (i / k) * (TAU / 2); return [y + half * Math.cos(g), peak - top + top * Math.sin(g)]; }), ends = [0, 1, 2, 3].map((i): Vec2 => { const g = (i * TAU) / 12; return [end * (1 - Math.cos(g)) - long / 2, 1 - thin * (1 - Math.sin(g))]; });
  const along = [...ends, ...straps.flatMap((x) => [x - reach, x - reach / 2, x, x + reach / 2, x + reach].map((q): Vec2 => [q, 1])), ...ends.map(([x, k]): Vec2 => [-x, k])].sort((p, q) => p[0] - q[0]);
  const fold = (y: number) => squeezed(loft(along.map(([x, k]) => { const half = (layer * 0.5) * k, peak = high - top * (1 - k); return [[y + half, hidden] as Vec2, [y + half, bh + reach] as Vec2, ...turn(y, half, peak), [y - half, bh + reach] as Vec2, [y - half, hidden] as Vec2].map(([p, z]): Vec3 => [x, p, z]); }), { crease: 60 })), outer = ((count - 1) * layer) / 2, blue = Array.from({ length: count }, (_, i) => fold(i * layer - outer));
  const dark = [translate(upright(cushion(softRect(-bl / 2, 0, bl / 2, bh, br, 2), bt, br, 2, 1)), [0, bt / 2, 0]), round(softRect(-bl / 2, -bt / 2, bl / 2, bt / 2, br, 2), bh - br - hem, bh - br, t, t)];
  // the pump: barrel, caps, rod and cross handle
  const [pr, pl, rod, out, grip] = a("pump") as [number, number, number, number, number], pz = high + pr, x1 = pl / 2, lie = (m: Mesh, x: number) => translate(rotate(m, [0, 1, 0], TAU / 4), [x, 0, pz]), cap = cylinder(pr * 8 / 7, pr * 7 / 10, { segments: 12, bevel: pr / 6 });
  dark.push(lie(cylinder(pr, pl, { segments: 12 }), -x1), lie(cap, -x1 - pr / 5), lie(cap, x1 - pr / 2), lie(cylinder(rod, out + rod, { segments: 6 }), x1), aim(c.kit, cylinder(2 * rod, grip, { segments: 8, bevel: rod / 2 }), [x1 + out, -grip / 2, pz], [0, 1, 0]));
  const over = Array.from({ length: 5 }, (_, i): Vec2 => { const g = (i * TAU) / 8; return [pr * Math.cos(g), pz + pr * Math.sin(g)]; }), side = [[bt / 2, bh - br] as Vec2, [bt / 2, bh] as Vec2, [outer + layer / 2, bh + reach] as Vec2, ...turn(outer, layer / 2, high, 4).slice(0, 3)], hull: Vec2[] = [...softRect(-bt / 2, 0, bt / 2, high, [br, br, 0, 0], 2).slice(0, 6), ...side, ...over, ...side.map(([y, z]): Vec2 => [-y, z]).reverse()];
  for (const x of straps) dark.push(squeezed(round(hull, x - web / 2, x + web / 2, t, t, (y, z, d) => [d, y, z])), translate(upright(buckle(web * 3 / 2, web * 6 / 5, 3 * t), TAU / 2), [x, bt / 2, bh * 5 / 9]));
  const [rise, half] = a("handle") as Vec2; dark.push(translate(rotate(upright(arch(-half, half, 0, rise, 2 * t, web), TAU / 4), [0, 1, 0], -TAU / 4), [t - bl / 2, 0, bh / 2]));
  const [vx, vz, vr, vh] = a("valve") as [number, number, number, number]; dark.push(translate(rotate(merge(cylinder(vr * 8 / 5, vh / 2, { segments: 12 }), cylinder(vr, vh, { segments: 10, bevel: vh / 6 })), [1, 0, 0], -TAU / 4), [vx, outer + layer / 2 - vh / 3, vz]));
  return [part("mattress_blue", blue.map((m) => translate(m, [0, 0, t]))), part("bag_dark", dark.map((m) => translate(m, [0, 0, t])))];
}

/** The bag stands on its long edge, before it the splints in their pocket and two collars, folded flat, chin to the middle of the vehicle. */
export function splintBag(c: Ctx): Part[] {
  const a = list(c, "splint_bag"), [long, high] = a("size") as Vec2, [deep, corner, rim, behind] = a("shape") as [number, number, number, number], [step, n] = c.arr("bags.fineness") as Vec2, [t, web] = a("webbing") as Vec2, face = dense(softRect(-long / 2, 0, long / 2, high, corner, n), step), [pw, ph, pb, pd] = a("pocket") as [number, number, number, number], po = dense(softRect(-pw / 2, pb, pw / 2, pb + ph, corner / 2, n), step), on = (m: Mesh) => translate(m, [0, 0, deep - pd / 4]);
  const out: Mesh[] = [cushion(face, deep, rim, 2, 2), zip(c, face, deep / 2), ...a("sliders").map((x) => translate(up(slider(c)), [x, high - t, deep / 2])), on(cushion(po, pd * 5 / 4, pd / 2, 2, 2, 0)), on(round(po, pd / 4, pd / 2, t, t))], light: Mesh[] = [], [sw, st, sr] = a("splint") as Vec3;
  for (const [x, l, top, d] of rows(c, "splint_bag.splints")) light.push(translate(cushion(softRect(x! - l! / 2, top! - sw, x! + l! / 2, top!, sr, 2), st, st / 3, 1, 2, 0), [0, 0, deep + d!]));
  const over = Math.max(...rows(c, "splint_bag.splints").map((s) => s[3]!)) + st + t;
  for (const x of a("straps")) out.push(padded([[x, pb, web, t, pd], [x, pb + ph, web, t, over], [x, high - rim * 3, web, t, over], [x, high - rim, web, t, 0]], (p, q, d) => [p, q, deep + d], 1));
  const [rise, half] = a("handle") as Vec2, loop = arch(-half, half, 0, rise, 2 * t, web); out.push(translate(rotate(loop, [0, 0, 1], -TAU / 4), [long / 2 - t, high / 2, deep / 2]));
  // a collar: a flattened ring, low in the neck, high and flared under the chin
  const [thick, seg, rx, ry, at, strapAt] = a("collar") as number[], profile = rows(c, "splint_bag.collar_profile"), front = deep + pd + 2 * ry!, places = rows(c, "splint_bag.collars");
  for (const [x, size] of places) light.push(lattice(seg!, profile.length - 1, (i, j, s) => { const g = (i / seg!) * TAU, chin = ((1 + Math.cos(g)) / 2) ** 2, [flare, low, up] = profile[j]! as Vec3, q = flare * chin + (s ? 0 : -thick!); return [x! + (rx! + q) * Math.sin(g), at! + size! * (low + (up - low) * chin), front - ry! + (ry! + q) * Math.cos(g)]; }, { wrap: true, open: (i, j) => j === 2 && (i === 0 || i === seg! - 1) }));
  const about = (k: number, from: number) => Array.from({ length: 4 }, (_, i): Vec2 => { const g = from + (i * TAU) / 12, q = 2 * t; return [places[k]![0]! + (rx! + q) * Math.sin(g), front - ry! + (ry! + q) * Math.cos(g)]; }), path = [...about(0, -TAU / 4), ...about(places.length - 1, 0)], foot = deep + pd / 2;
  out.push(translate(rotate(webbing([[path[0]![0] - t, foot], ...path, [path.at(-1)![0] + t, foot]], t, web), [1, 0, 0], TAU / 4), [0, strapAt!, 0]));
  const done = (m: Mesh) => upright(translate(swell(m, [-long / 2, 0, -deep], [long / 2, high, deep], a("swell") as Vec3), [0, c.arr("bags.zip")[1]! + a("swell")[1]!, -behind]), TAU / 2);
  return [part("bag_dark", out.map(done)), part("case_light", light.map(done))];
}
