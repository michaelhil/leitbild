// The engine: block, head, cover, sump; on its left the exhaust side with the turbocharger, on its right the filters; behind it the belt; across in front of and over it the two drums.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { TAU, around, bends, pierced } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { ahead, block, both, round } from "./plain.ts";
import { hollow, inside, lying, rod, seen } from "./drive-line.ts";

/** The outline whose left half is given [aside, height]. */
const whole = (c: Ctx, key: string): Vec2[] => { const half = c.arr(key) as Vec2[]; return [...half, ...half.slice().reverse().map((p): Vec2 => [-p[0], p[1]])]; };
/** The castings, in the block's colour. */
export function castings(c: Ctx): Mesh[] {
  const part = (key: string) => { const [x0, x1] = (c.arr(`engine.${key}_length`) as Vec2).map((x) => ahead(c, x)) as Vec2, [wall, bevel] = c.arr(`engine.${key}_wall`) as Vec2, o = whole(c, `engine.${key}`); return hollow(c, o, x0, x1, wall, bevel); };
  const [x0, dx, w, y0, y1, z0, z1] = c.arr("engine.ribs") as number[], fly = c.arr("engine.flywheel") as Vec2[], [fx, fz] = c.arr("engine.flywheel_at") as Vec2, m = c.arr("engine.mount") as number[], case_ = c.arr("engine.gear_case") as number[];
  return [part("block"), part("head"), part("sump"), lying(c, fly, c.p("engine.flywheel_faces"), [ahead(c, fx), 0, fz], [1, 0, 0]), block(c, ahead(c, case_[0]!), ahead(c, case_[1]!), -case_[2]!, case_[2]!, case_[3]!, case_[4]!, case_[5]!),
    ...both(c, ...Array.from({ length: c.p("engine.rib_count") }, (_, i) => { const x = ahead(c, x0!) + i * dx!; return block(c, x, x + w!, y0!, y1!, z0!, z1!); }), ...[m[0]!, m[1]!].map((x) => block(c, ahead(c, x), ahead(c, x) + m[2]!, m[3]!, m[4]!, m[5]!, m[6]!)))];
}

/** Everything bolted on to it: steel, dark. */
export function fittings(c: Ctx): Mesh[] {
  const k = c.kit, X = (p: Vec3): Vec3 => [ahead(c, p[0]), p[1], p[2]], n = c.p("engine.pipe_faces"), steps = c.p("engine.bend_steps"), [cx0, cx1] = (c.arr("engine.cover_length") as Vec2).map((x) => ahead(c, x)) as Vec2, [wall, bevel] = c.arr("engine.cover_wall") as Vec2;
  const pipe = (key: string) => { const [r, bend, faces] = c.arr(`engine.${key}_radius`) as Vec3, line = (c.arr(`engine.${key}`) as Vec3[]).map(X); return k.tubePath(line.length > 2 ? bends(line, bend, steps) : line, r, { segments: faces }); };
  const log = c.arr("engine.manifold") as number[], stubs = c.arr("engine.manifold_stubs") as number[], turbo = X(c.arr("engine.turbo_at") as unknown as Vec3), faces = c.p("engine.turbo_faces");
  const belt = (c.arr("engine.pulleys") as Vec3[]), [bx, bw, bt, reach] = c.arr("engine.belt") as number[], alt = c.arr("engine.alternator") as number[], out = round(belt, n), cans = c.arr("engine.filters") as number[], rail = c.arr("engine.filter_rail") as number[], start = c.arr("engine.starter") as number[], drive = c.arr("engine.drive_shaft") as Vec3[], [dr, df, dt] = c.arr("engine.drive_shaft_size") as Vec3;
  const drum = (key: string) => { const p = X(c.arr(`engine.${key}_at`) as unknown as Vec3), [from, l, r] = c.arr(`engine.${key}_hollow`) as Vec3; return k.merge(lying(c, c.arr(`engine.${key}`) as Vec2[], c.p("engine.drum_faces"), p, [0, 1, 0]), inside(rod(c, [p[0], p[1] + from, p[2]], [0, 1, 0], l, r, n + 2))); };
  const clip = c.arr("engine.cleaner_clip") as number[], at = X(c.arr("engine.air_cleaner_at") as unknown as Vec3);
  const [from, to] = drive.map(X) as [Vec3, Vec3], way: Vec3 = [to[0] - from[0] - dt, to[1] - from[1], to[2] - from[2]];
  return [hollow(c, whole(c, "engine.cover"), cx0, cx1, wall, bevel),
    rod(c, [ahead(c, log[0]!), log[2]!, log[3]!], [1, 0, 0], log[1]! - log[0]!, log[4]!, n), ...Array.from({ length: 6 }, (_, i) => rod(c, [ahead(c, stubs[0]!) + i * stubs[1]!, stubs[2]!, log[3]!], [0, 1, 0], log[2]! - stubs[2]!, stubs[3]!, 4)), rod(c, [turbo[0] + stubs[4]!, turbo[1] + (log[2]! - turbo[1]) / 2, turbo[2]], [0, (log[2]! - turbo[1]) / 2, log[3]! - turbo[2]], log[3]! - turbo[2], stubs[5]!, n),
    ...["turbine", "compressor"].map((q) => lying(c, c.arr(`engine.${q}`) as Vec2[], faces, turbo, [1, 0, 0])), ...["exhaust", "intake", "charge", "stack_pipe", "coolant_top", "coolant_low"].map(pipe),
    drum("exhaust_cleaner"), drum("air_cleaner"), k.translate(k.rotate(around(k, block(c, clip[0]!, clip[1]!, -clip[2]!, clip[2]!, clip[3]!, clip[4]!), 4, TAU / 8), [1, 0, 0], -TAU / 4), at),
    ...belt.map(([y, z, r]) => rod(c, [ahead(c, bx!) - bw! / 2, y, z], [1, 0, 0], reach!, r - bt!, FACES(r, c))), k.translate(k.rotate(pierced(k, out, [k.offsetOutline(out, bt!)], bw!), [1, 1, 1], TAU / 3), [ahead(c, bx!) - bw! / 2, 0, 0]), rod(c, [ahead(c, alt[0]!), alt[2]!, alt[3]!], [1, 0, 0], alt[1]! - alt[0]!, alt[4]!, FACES(alt[4]!, c)),
    ...Array.from({ length: cans[6]! }, (_, i) => rod(c, [ahead(c, cans[0]!) + i * cans[1]!, cans[2]!, cans[3]!], [0, 0, 1], cans[4]!, cans[5]!, FACES(cans[5]!, c))), block(c, ahead(c, rail[0]!), ahead(c, rail[1]!), rail[2]!, rail[3]!, rail[4]!, rail[5]!), rod(c, [ahead(c, start[0]!), start[2]!, start[3]!], [1, 0, 0], start[1]! - start[0]!, start[4]!, n),
    rod(c, [from[0] + dt / 2, from[1], from[2]], way, Math.hypot(...way), dr, n), rod(c, from, [1, 0, 0], dt, df, n + 2), rod(c, to, [-1, 0, 0], dt, df, n + 2)];
}
/** More faces for what is wide. */
const FACES = (r: number, c: Ctx) => c.p("engine.pipe_faces") + (r > c.p("engine.small") ? 5 : 0);
