// What every group needs: blocks and posts told from the transom, drawings made solid across the ship, and things laid on the hull's side.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { breadthAt, type Lines } from "./lines.ts";

/** The middle of the ship's length, where its frame has its origin, told from the transom. */
export const mid = (c: Ctx) => c.p("hull.length") / 2;
/** A place told from the transom, in the ship's frame. */
export const at = (c: Ctx, s: number, y: number, z: number): Vec3 => [s - mid(c), y, z];

export type Six = readonly [number, number, number, number, number, number];
/** A block: [from, to] along the ship from the transom, [from, to] to port, [from, to] up. */
export const block = (c: Ctx, [a, b, p, q, e, f]: Six, bevel = 0): Mesh => c.kit.translate(c.kit.box(b - a, q - p, f - e, { bevel }), at(c, (a + b) / 2, (p + q) / 2, e));
export const sixes = (c: Ctx, key: string) => c.arr(key) as unknown as Six[];
export const blocks = (c: Ctx, key: string, bevel = 0) => sixes(c, key).map((b) => block(c, b, bevel));
/** What stands to port, and the same to starboard. */
export const pair = (k: Kit, ...port: Mesh[]): Mesh[] => [...port, ...port.map((m) => k.mirrorY(m))];
/** What was built upward now points ahead. */
export const ahead = (k: Kit, m: Mesh): Mesh => k.rotate(m, [0, 1, 0], Math.PI / 2);
/** What was built upward now points to port. */
export const across = (k: Kit, m: Mesh): Mesh => k.rotate(m, [1, 0, 0], -Math.PI / 2);
/** A drawing [from the transom, up] made solid between two places across the ship. */
export const wide = (c: Ctx, outline: Vec2[], from: number, to: number): Mesh => { const k = c.kit, m = mid(c); return k.translate(k.rotate(k.extrude(outline.map(([s, z]) => [s - m, z] as Vec2), to - from), [1, 0, 0], Math.PI / 2), [0, to, 0]); };
/** A drawing [to port, up] made solid between two places along the ship. */
export const along = (c: Ctx, outline: Vec2[], from: number, to: number): Mesh => { const k = c.kit; return k.translate(k.rotate(k.extrude(outline, to - from), [1, 1, 1], 2 * Math.PI / 3), at(c, from, 0, 0)); };
/** Round posts, each [from the transom, to port, foot, head, radius]. */
export const posts = (c: Ctx, key: string, segments: number): Mesh[] => (c.arr(key) as number[][]).map(([s, y, foot, head, r]) => c.kit.translate(c.kit.cylinder(r!, head! - foot!, { segments }), at(c, s!, y!, foot!)));
/** A round bar across the ship: [from the transom, height, half its length, radius]. */
export const yards = (c: Ctx, key: string, segments: number): Mesh[] => (c.arr(key) as number[][]).map(([s, z, half, r]) => c.kit.translate(across(c.kit, c.kit.cylinder(r!, half! * 2, { segments })), at(c, s!, -half!, z!)));

/** A rail along a line on a deck, each corner [from the transom, to port, the deck's height]: posts, a top bar and one half way up, drawn square. */
export const rail = (c: Ctx, line: string, size: string): Mesh[] => railing(c, c.arr(line) as number[][], size);
export const railing = (c: Ctx, corners: number[][], size: string): Mesh[] => { const k = c.kit, [high, thick, apart] = c.arr(size) as number[];
  return corners.slice(1).flatMap((b, i) => { const a = corners[i]!, long = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!), n = Math.max(1, Math.round(long / apart!)), yaw = Math.atan2(b[1]! - a[1]!, b[0]! - a[0]!);
    const bar = (z: number) => k.translate(k.rotate(k.translate(k.box(long, thick!, thick!), [long / 2, 0, 0]), [0, 0, 1], yaw), at(c, a[0]!, a[1]!, a[2]! + z - thick!));
    return [bar(high!), bar(high! / 2), ...Array.from({ length: n }, (_, j) => k.translate(k.box(thick!, thick!, high!), at(c, a[0]! + (b[0]! - a[0]!) * j / n, a[1]! + (b[1]! - a[1]!) * j / n, a[2]!)))]; }); };

/** The way the hull's port side faces at a place, outward. `near` is how far apart the side is felt. */
export function outward(l: Lines, s: number, z: number, near: number): Vec3 {
  const along = (breadthAt(l, s + near, z) - breadthAt(l, s - near, z)) / (near * 2), up = (breadthAt(l, s, z + near) - breadthAt(l, s, z - near)) / (near * 2), n = Math.hypot(along, 1, up);
  return [-along / n, 1 / n, -up / n];
}
/** A flat thing, drawn lying with its face upward, laid on the hull's port side at a place: what was up faces outward, what was ahead lies level along the side, and what was to port points down. */
export function laid(c: Ctx, l: Lines, m: Mesh, s: number, z: number): Mesh {
  const k = c.kit, [nx, ny, nz] = outward(l, s, z, c.p("hull.near")), turn = Math.hypot(nx, ny);
  return k.translate(k.rotate(k.rotate(m, [1, 0, 0], -Math.atan2(turn, nz)), [0, 0, 1], Math.atan2(-nx, ny)), [s - l.mid, breadthAt(l, s, z), z]);
}
