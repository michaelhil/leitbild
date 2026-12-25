// THE definition of how a joint value becomes a node transform. The generator (when it writes the
// GLB at the neutral pose) and the viewer (when it poses joints) both import this file, so there is
// one convention. The independent checker (tools/glb_inspect.py) has its own implementation and
// `bun run check` compares the two on a set of test poses.
//
//   joint node transform = mount · motion(value)
//
//   mount          pose(pos, rpy) of the joint frame in its parent, from the spec
//   motion(value)  revolute:  rotation about `axis` by value (radians, right-hand rule)
//                  prismatic: translation along `axis` by value (metres)
//                  ball:      rotation Rz(yaw) · Ry(pitch) · Rx(roll) with value = [roll, pitch, yaw] (radians)
//   `axis` is a unit vector expressed in the joint frame.
//
// The GLB stores the node at value = neutral ("rest"). To pose a loaded GLB:
//   transform(value) = rest · motion(neutral)^-1 · motion(value)
// Limits: lower <= value <= upper; for a ball joint each of roll/pitch/yaw may deviate from its
// neutral by lower..upper.
import { type Vec3, type Quat, quatFromAxisAngle, quatFromRpy, quatMul, quatConj, quatRotate, norm } from "./math.ts";

export type JointType = "revolute" | "prismatic" | "ball";
export type JointValue = number | number[];
export interface JointKinematics { type: JointType; axis: number[] | null; lower: number; upper: number; neutral: JointValue }
/** A rigid transform: translation then rotation (unit quaternion x, y, z, w). */
export interface Trs { t: Vec3; q: Quat }


/** a · b : apply b first, then a. */
export function composeTrs(a: Trs, b: Trs): Trs {
  const r = quatRotate(a.q, b.t);
  return { t: [a.t[0] + r[0], a.t[1] + r[1], a.t[2] + r[2]], q: quatMul(a.q, b.q) };
}
export function invertTrs(a: Trs): Trs {
  const q = quatConj(a.q), r = quatRotate(q, a.t);
  return { t: [-r[0], -r[1], -r[2]], q };
}
export const trsFromPose = (pos: Vec3, rpy: Vec3): Trs => ({ t: [pos[0], pos[1], pos[2]], q: quatFromRpy(rpy) });

/** The motion a joint contributes at a value (see the header). */
export function jointMotion(j: Pick<JointKinematics, "type" | "axis">, value: JointValue): Trs {
  if (j.type === "ball") {
    if (!Array.isArray(value) || value.length !== 3) throw new Error("a ball joint value is [roll, pitch, yaw]");
    return { t: [0, 0, 0], q: quatFromRpy(value as Vec3) };
  }
  if (typeof value !== "number" || !j.axis) throw new Error(`a ${j.type} joint needs a numeric value and an axis`);
  const a = norm(j.axis as Vec3);
  if (j.type === "revolute") return { t: [0, 0, 0], q: quatFromAxisAngle(a, value) };
  return { t: [a[0] * value, a[1] * value, a[2] * value], q: [0, 0, 0, 1] };
}

/** Joint node transform from its mount frame: mount · motion(value). Used when the GLB is written. */
export const jointTransform = (mount: Trs, j: Pick<JointKinematics, "type" | "axis">, value: JointValue): Trs => composeTrs(mount, jointMotion(j, value));

/** Joint node transform from the stored rest transform (at neutral). Used when a loaded GLB is posed. */
export function poseFromRest(rest: Trs, j: JointKinematics, value: JointValue): Trs {
  return composeTrs(composeTrs(rest, invertTrs(jointMotion(j, j.neutral))), jointMotion(j, value));
}

/** A joint that another one moves by a mechanism (a shutter by the breaker, a pointer by its shaft): [the other's value, its own] pairs, straight
 *  lines between them and the end values beyond them. Or a grid, where two others move it (a loader's crank by its lift and tilt cylinders). */
export type Follows = { joint: string; points: [number, number][] } | Grid;
/** `at`: values of the first of the two, rising; for each of them `ends`: from where to where the second one goes there, and `values`: where
 *  this joint then stands, at even steps of the second between those ends. Written by generator/loops.ts. */
export interface Grid { joints: [string, string]; at: number[]; ends: [number, number][]; values: number[][] }
const line = (a: number, b: number, share: number) => a + (b - a) * share;
/** The line of `at` below a value, and how far it is on to the next. */
function between(at: number[], x: number): [number, number] { let i = 0; while (i < at.length - 2 && at[i + 1]! < x) i++; return [i, Math.max(0, Math.min(1, (x - at[i]!) / (at[i + 1]! - at[i]!)))]; }
/** How far the second of two leaders goes where the first stands at `a`. */
export function ends(f: Grid, a: number): [number, number] { const [i, s] = between(f.at, a); return [line(f.ends[i]![0], f.ends[i + 1]![0], s), line(f.ends[i]![1], f.ends[i + 1]![1], s)]; }
function onGrid(f: Grid, a: number, b: number): number {
  const [i, s] = between(f.at, a), [lo, hi] = ends(f, a), n = f.values[i]!.length - 1, u = Math.max(0, Math.min(n, hi > lo ? ((b - lo) / (hi - lo)) * n : 0)), k = Math.min(n - 1, Math.floor(u));
  const row = (r: number[]) => line(r[k]!, r[k + 1]!, u - k); return line(row(f.values[i]!), row(f.values[i + 1]!), s);
}
/** The joints a following one follows. */
export const leaders = (f: Follows): string[] => ("joint" in f ? [f.joint] : f.joints);
export function followed(points: [number, number][], at: number): number {
  const i = points.findIndex((p) => p[0] >= at); if (i <= 0) return (i ? points.at(-1)! : points[0]!)[1];
  const [a, x] = points[i - 1]!, [b, y] = points[i]!; return x + ((y - x) * (at - a)) / (b - a);
}
/** The values of a pose, with those of the joints that follow others worked out (a follower may lead another); what is given for such a joint
 *  itself is not used. A cylinder cannot push on where what it moves stands on its stop: the second leader of a grid is held at the grid's end. */
export function withFollowers(joints: readonly { id: string; neutral: JointValue; follows?: Follows }[], values: Record<string, JointValue>): Record<string, JointValue> {
  const out = { ...values }, all = new Map(joints.map((j) => [j.id, j])), done = new Set<string>();
  const value = (id: string): number => {
    const { neutral, follows: f } = all.get(id)!;
    if (f && !done.has(id)) { done.add(id); out[id] = "joint" in f ? followed(f.points, value(f.joint)) : onGrid(f, value(f.joints[0]), value(f.joints[1])); }
    return (out[id] ?? neutral) as number;
  };
  for (const { follows: f } of joints) if (f && "joints" in f) { const b = value(f.joints[1]), [lo, hi] = ends(f, value(f.joints[0])); if (b < lo || b > hi) out[f.joints[1]] = Math.max(lo, Math.min(hi, b)); }
  for (const { id, follows: f } of joints) if (f) value(id);
  return out;
}

/** A part that is there only in some states (the spec's `seen`): while that joint stands at `from` or beyond it and short of `to`; one of the
 *  two may be left out. A furled sail and the set one, a stack of boxes that is aboard or not. Two parts that share one number, the one's `to`
 *  and the other's `from`, are never there together and never both away. */
export interface Seen { joint: string; from?: number; to?: number }
/** Whether a part with this `seen` is there where its joint stands at `value`. The numbers are written rounded to 6 decimals, as a joint's limits
 *  are, so the line between there and not lies 1e-6 before the number written: a joint on its limit is on it. */
export const isSeen = (s: Seen, value: number) => (s.from === undefined || value >= s.from - 1e-6) && (s.to === undefined || value < s.to - 1e-6);
/** The parts that are not there in a pose (joint id -> value; a joint left out stands neutral): those whose `seen` says so, and all that hang
 *  under them. Whoever draws a model, or tests its parts against each other, leaves these out. */
export function unseen(parts: readonly { id: string; parent: string | null; seen?: Seen }[], joints: readonly { id: string; neutral: JointValue; follows?: Follows }[], values: Record<string, JointValue>): Set<string> {
  const out = new Set<string>(); if (!parts.some((p) => p.seen)) return out;
  const now = withFollowers(joints, values), stands = new Map(joints.map((j) => [j.id, j.neutral])), all = new Map(parts.map((p) => [p.id, p])), known = new Map<string, boolean>();
  const gone = (id: string | null): boolean => {
    const p = id === null ? undefined : all.get(id); if (!p) return false;
    if (!known.has(p.id)) { known.set(p.id, false); const v = p.seen ? Number(now[p.seen.joint] ?? stands.get(p.seen.joint)) : 0; known.set(p.id, (!!p.seen && !isSeen(p.seen, v)) || gone(p.parent)); }
    return known.get(p.id)!;
  };
  for (const p of parts) if (gone(p.id)) out.add(p.id);
  return out;
}

/** null when the value is inside the limits, otherwise a message. The description file writes limits
 *  rounded to 6 decimals (15° = 0.2617994 rad is written 0.261799), so a value exactly at a stated limit
 *  may lie up to 5e-7 beyond the written one; the tolerance of 1e-6 (rad or m) accepts it. */
export function limitViolation(j: JointKinematics, value: JointValue): string | null {
  const eps = 1e-6;
  if (j.type === "ball") {
    const v = value as number[], n = j.neutral as number[];
    for (let i = 0; i < 3; i++) if (!(v[i] - n[i] >= j.lower - eps && v[i] - n[i] <= j.upper + eps)) return `component ${i} is ${v[i] - n[i]} from neutral, outside [${j.lower}, ${j.upper}]`;
    return null;
  }
  const v = value as number;
  return v >= j.lower - eps && v <= j.upper + eps ? null : `${v} is outside [${j.lower}, ${j.upper}]`;
}
