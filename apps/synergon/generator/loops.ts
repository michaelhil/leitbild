// Linkages: pins that stay together while one or two joints lead (the spec's [loops]). The build finds where every other joint of the
// loop stands over the leaders' range and writes it as a table (shared/pose.ts Follows), so that page, scene, checks and runs all move one
// and the same linkage without solving anything. The build stops where a pin would be more than TOGETHER off between the table's lines.
//
//   [loops.tilt]
//   leaders = ["J_lift", "J_tilt"]                 # one or two joints that somebody sets, or one that another loop moves
//   moves   = ["J_crank", "J_tilt_barrel"]         # their `neutral` says roughly where they stand when the leaders are neutral
//   pins    = [["D_tilt_rod_eye", "D_crank_low"]]  # each pair of frames is one point in every pose
//
// Stops: a moved joint that states `lower` and `upper` goes no further, and then the joint that leads it goes no further either. With one
// leader that is its own limit; with two the second is held at the table's end, wherever it was set (withFollowers).
import { composeTrs, jointTransform, trsFromPose, withFollowers, type Follows, type Trs } from "../shared/pose.ts";
import { norm, type Vec3 } from "../shared/math.ts";
import type { JointSpec, Spec } from "./assemble.ts";

export interface LoopSpec { leaders: string[]; moves: string[]; pins: [string, string][] }
/** What the build uses instead of what the spec states for a joint. `follows` is missing for a leader whose limits a stop narrowed. */
export interface Solved { neutral?: number; lower: number; upper: number; follows?: Follows }
type Values = Record<string, number>;
const TOGETHER = 0.001, LINES = [8, 16, 32, 64], r6 = (v: number) => Math.round(v * 1e6) / 1e6 || 0;

/** The joints that lead this one, by its own table or by a loop. */
export const leadersOf = (spec: Spec, id: string): string[] => { const f = spec.joints[id]?.follows; return f ? [f.joint] : Object.values(spec.loops ?? {}).find((l) => l.moves?.includes(id))?.leaders ?? []; };

/** Every problem of the [loops], and of joints that lead each other in a circle, as messages. */
export function loopProblems(spec: Spec): string[] {
  const errs: string[] = [], seen = new Map<string, string>();
  for (const [name, l] of Object.entries(spec.loops ?? {})) {
    const say = (text: string) => errs.push(`[loops.${name}]: ${text}`), list = (x: unknown) => Array.isArray(x) && x.length > 0;
    if (!list(l.leaders) || l.leaders.length > 2 || !list(l.moves) || !list(l.pins) || l.pins.some((p) => !Array.isArray(p) || p.length !== 2)) { say("it needs one or two leaders, what it moves, and pairs of pins"); continue; }
    for (const id of [...l.leaders, ...l.moves]) if (!spec.joints[id] || spec.joints[id].type === "ball") say(`'${id}' is not a joint with one value`);
    for (const id of l.pins.flat()) if (!spec.nodes[id]) say(`pin '${id}' is not a node`);
    if (l.leaders.length === 2) for (const id of l.leaders) if (leadersOf(spec, id).length) say(`'${id}' is one of two leaders, so nothing else may move it`);
    for (const id of l.moves) {
      const j = spec.joints[id]; if (!j) continue;
      if (j.follows || seen.has(id)) say(`'${id}' is moved twice: here and by ${j.follows ? "its own follows" : `[loops.${seen.get(id)}]`}`); seen.set(id, name);
      if (!j.locked) say(`it moves '${id}', so that is locked`);
      if ((j.lower === undefined) !== (j.upper === undefined)) say(`'${id}' states both its stops or none`);
    }
  }
  for (const id of Object.keys(spec.joints)) { let on = [id]; for (let i = 0; on.length && i <= Object.keys(spec.joints).length; i++) { on = [...new Set(on.flatMap((x) => leadersOf(spec, x)))]; if (on.includes(id)) { errs.push(`joint '${id}': it leads itself in a circle`); break; } } }
  return errs;
}

/** Solve the loops, those first whose stops limit another's leader. `ev` evaluates an expression of the spec. */
export function closeLoops(spec: Spec, ev: (e: string | number | undefined) => number): Record<string, Solved> {
  const out: Record<string, Solved> = {}, left = new Map(Object.entries(spec.loops ?? {}));
  if (!left.size) return out;
  const ev3 = (p?: (string | number)[]): Vec3 => [ev(p?.[0]), ev(p?.[1]), ev(p?.[2])], known = new Map<string, Follows>();
  for (const [id, j] of Object.entries(spec.joints)) if (j.follows) known.set(id, { joint: j.follows.joint, points: j.follows.points.map((p) => p.map(ev) as [number, number]) });
  const neutral = (id: string) => ev(spec.joints[id]!.neutral as string | number), joints = () => Object.keys(spec.joints).filter((id) => spec.joints[id]!.type !== "ball").map((id) => ({ id, neutral: out[id]?.neutral ?? neutral(id), follows: known.get(id) }));
  const limits = (id: string): [number, number] | undefined => { const j = spec.joints[id]!; return out[id] ? [out[id]!.lower, out[id]!.upper] : j.lower === undefined ? undefined : [ev(j.lower), ev(j.upper)]; };
  // the way from the root to a pin: fixed steps and joints
  type Step = { mount: Trs; id?: string; joint?: Pick<JointSpec, "type"> & { axis: number[] } };
  const way = (node: string): Step[] => { const n = spec.nodes[node]!; return [...(n.parent ? way(n.parent) : []), ...(n.joints ?? []).map((id) => { const j = spec.joints[id]!; return { mount: trsFromPose(ev3(j.pos), ev3(j.rpy)), ...(j.type === "ball" ? {} : { id, joint: { type: j.type, axis: norm(j.axis as Vec3) as number[] } }) }; }), { mount: trsFromPose(ev3(n.pos), ev3(n.rpy)) }]; };
  const place = (steps: Step[], v: Values) => steps.reduce<Trs>((T, s) => composeTrs(T, s.joint ? jointTransform(s.mount, s.joint, v[s.id!] ?? 0) : s.mount), { t: [0, 0, 0], q: [0, 0, 0, 1] }).t;

  while (left.size) {
    const ways = (l: LoopSpec) => l.pins.map((p) => p.map(way) as [Step[], Step[]]), others = (l: LoopSpec) => [...left.values()].filter((o) => o !== l);
    const next = [...left].find(([, l]) => !others(l).some((o) => o.leaders.some((id) => l.moves.includes(id)) || ways(l).flat(2).some((s) => s.id && o.moves.includes(s.id) && !l.leaders.includes(s.id))));
    if (!next) throw new Error(`loops ${[...left.keys()].join(", ")} wait for each other`);
    const [name, l] = next, pins = ways(l), [a, b] = l.leaders.length === 2 ? l.leaders as [string, string] : [undefined, l.leaders[0]!], fail = (text: string): never => { throw new Error(`loop ${name}: ${text}`); };
    const all = joints(), stand = Object.fromEntries(all.map((j) => [j.id, j.neutral]));
    const missed = (v: Values) => pins.flatMap(([p, q]) => { const x = place(p, v), y = place(q, v); return [x[0] - y[0], x[1] - y[1], x[2] - y[2]]; }), off = (v: Values) => Math.max(...pins.map(([p, q]) => Math.hypot(...place(p, v).map((x, k) => x - place(q, v)[k]!))));
    /** the pose where the leaders stand so, found from a pose nearby; undefined where the pins do not meet or a stop is passed */
    const close = (lead: Values, near: Values, past = 1e-9): Values | undefined => {
      const v = { ...stand, ...withFollowers(all, lead) as Values, ...Object.fromEntries(l.moves.map((id) => [id, near[id]!])) };
      for (let turn = 0; turn < 40; turn++) {
        const r = missed(v); if (Math.max(...r.map(Math.abs)) < 1e-10) break;
        const J = l.moves.map((id) => { const at = v[id]!; v[id] = at + 1e-6; const s = missed(v); v[id] = at; return s.map((x, i) => (x - r[i]!) / 1e-6); });
        const step = leastSquares(J, r); l.moves.forEach((id, i) => { v[id]! -= Math.max(-0.2, Math.min(0.2, step[i]!)); });
      }
      return off(v) < 1e-7 && l.moves.every((id) => { const s = limits(id); return !s || (v[id]! > s[0] - past && v[id]! < s[1] + past); }) ? v : undefined;
    };
    const leads = (v: Values): Values => Object.fromEntries(l.leaders.map((id) => [id, v[id]!]));
    /** as far as leader `id` goes toward `to`: there, or where something it moves stands on its stop */
    const far = (from: Values, id: string, to: number): Values => {
      let good = from; const start = from[id]!;
      for (let k = 1; k <= 48; k++) {
        const t = close({ ...leads(from), [id]: start + (to - start) * k / 48 }, good); if (t) { good = t; continue; }
        let bad = start + (to - start) * k / 48; for (let i = 0; i < 40; i++) { const mid = (good[id]! + bad) / 2, m = close({ ...leads(from), [id]: mid }, good); if (m) good = m; else bad = mid; }
        if (!l.moves.some((m) => { const s = limits(m); return s && Math.min(Math.abs(good[m]! - s[0]), Math.abs(good[m]! - s[1])) < 1e-5; })) fail(`its pins come apart where ${l.leaders.map((x) => `${x} is ${r6(good[x]!)}`).join(" and ")}, before anything it moves is on a stop`);
        break;
      }
      return good;
    };
    const guess = Object.fromEntries(l.moves.map((id) => [id, neutral(id)])), rest = close(Object.fromEntries(l.leaders.map((id) => [id, neutral(id)])), guess) ?? fail("its pins do not meet, or a stop is passed, where the leaders are neutral");
    const free = limits(b) ?? (spec.joints[b]!.type === "revolute" ? [rest[b]! - Math.PI, rest[b]! + Math.PI] : fail(`state the limits of '${b}'`)), first = a ? limits(a) ?? fail(`state the limits of '${a}'`) : undefined;
    if (!a) { // a stop of what it moves narrows its range, which the loop that moves it then keeps to; a joint that somebody sets states the right one
      const ends = free.map((to) => far(rest, b, to)[b]!) as [number, number];
      if (!leadersOf(spec, b).length && ends.some((e, i) => Math.abs(e - free[i]!) > 1e-6)) fail(`'${b}' gets only from ${r6(ends[0])} to ${r6(ends[1])} before something it moves is on its stop: state that as its limits`);
      if (leadersOf(spec, b).length) out[b] = { lower: ends[0], upper: ends[1] };
      free.splice(0, 2, ...ends);
    }
    let worst = 0;
    const done = LINES.some((n) => {
      const even = (from: number, to: number) => Array.from({ length: n + 1 }, (_, i) => r6(from + (to - from) * i / n));
      /** what it moves, at even steps of the last leader between two values */
      const line = (from: Values, lo: number, hi: number) => { let v = from; const walk = Array.from({ length: 4 }, (_, i) => v[b]! + (lo - v[b]!) * (i + 1) / 4); for (const x of walk) v = close({ ...leads(v), [b]: x }, v) ?? v; return even(lo, hi).map((x) => (v = close({ ...leads(v), [b]: Math.max(lo, Math.min(hi, x)) }, v, 1e-6) ?? fail(`it does not close at ${b} = ${x}`))); };
      if (!a) { const at = line(rest, free[0]!, free[1]!); for (const id of l.moves) known.set(id, { joint: b, points: at.map((v) => [r6(v[b]!), r6(v[id]!)]) }); }
      else {
        const at = even(first![0], first![1]), ends: [number, number][] = [], rows: Values[][] = [], above = at.findIndex((x) => x >= rest[a]!);
        /** from one line to the next, from the middle of the last leader's range there */
        const row = (i: number, from: Values) => { let v = from; for (let k = 1; k <= 4; k++) v = close({ [a]: from[a]! + (at[i]! - from[a]!) * k / 4, [b]: from[b]! }, v) ?? fail(`it does not close at ${a} = ${at[i]}, ${b} = ${r6(from[b]!)}`);
          const lo = far(v, b, free[0]!)[b]!, hi = far(v, b, free[1]!)[b]!; ends[i] = [r6(lo), r6(hi)]; rows[i] = line(v, lo, hi); return rows[i]![n / 2]!; };
        for (let i = above, v = rest; i <= n; i++) v = row(i, v); for (let i = above - 1, v = rest; i >= 0; i--) v = row(i, v);
        for (const id of l.moves) known.set(id, { joints: [a, b], at, ends, values: rows.map((r) => r.map((v) => r6(v[id]!))) });
      }
      // the tables themselves, also halfway between their lines
      worst = 0; const half = (lo: number, hi: number, i: number) => lo + (hi - lo) * i / (2 * n), now = joints();
      for (let i = 0; i <= (a ? 2 * n : 0); i++) for (let k = 0; k <= 2 * n; k++) worst = Math.max(worst, off({ ...stand, ...withFollowers(now, { ...(a ? { [a]: half(first![0], first![1], i) } : {}), [b]: half(free[0]!, free[1]!, k) }) as Values }));
      return worst <= TOGETHER;
    });
    if (!done) fail(`between ${LINES.at(-1)} lines a pin is still ${(worst * 1000).toFixed(1)} mm off`);
    for (const id of l.moves) {
      const f = known.get(id)!, own = "joint" in f ? f.points.map((p) => p[1]) : f.values.flat(), s = limits(id) ?? [Math.min(...own), Math.max(...own)];
      out[id] = { neutral: r6(withFollowers(joints(), Object.fromEntries(l.leaders.map((x) => [x, neutral(x)])))[id] as number), lower: r6(s[0]), upper: r6(s[1]), follows: f };
    }
    left.delete(name);
  }
  return out;
}

/** The x with the least |J x - r|, J given by columns (normal equations, Gauss with pivots). */
function leastSquares(J: number[][], r: number[]): number[] {
  const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0), n = J.length, M = J.map((c, i) => [...J.map((d, k) => dot(c, d) + (i === k ? 1e-12 : 0)), dot(c, r)]);
  for (let i = 0; i < n; i++) {
    const p = M.slice(i).reduce((best, row, k) => (Math.abs(row[i]!) > Math.abs(M[best]![i]!) ? i + k : best), i); [M[i], M[p]] = [M[p]!, M[i]!];
    for (let k = 0; k < n; k++) if (k !== i) { const f = M[k]![i]! / M[i]![i]!; for (let c = i; c <= n; c++) M[k]![c]! -= f * M[i]![c]!; }
  }
  return M.map((row, i) => row[n]! / row[i]!);
}
