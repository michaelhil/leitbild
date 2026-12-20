// Linkages (generator/loops.ts): an arm on a cylinder, on the arm a lever on a second cylinder, and on the lever a scoop on a link with stops.
import { describe, expect, test } from "bun:test";
import { composeTrs, jointTransform, trsFromPose, withFollowers, type JointValue, type Trs } from "../shared/pose.ts";
import type { Vec3 } from "../shared/math.ts";
import type { JointSpec, Spec } from "./assemble.ts";
import { closeLoops, loopProblems } from "./loops.ts";

const turn = (neutral = 0, rest: Partial<JointSpec> = {}) => ({ type: "revolute", axis: [0, -1, 0], neutral, kind: "adjustment", evidence: "assumed", locked: true, ...rest }) as JointSpec;
const rod = (lower: number, upper: number, neutral: number, rest: Partial<JointSpec> = {}) => ({ type: "prismatic", axis: [1, 0, 0], lower, upper, neutral, kind: "adjustment", evidence: "assumed", locked: false, ...rest }) as JointSpec;
const at = (parent: string, x: number, z: number, joint?: Partial<JointSpec> & { name: string }) => ({ parent, ...(joint ? { joints: [joint.name] } : {}), pos: joint ? undefined : [x, 0, z] });
/** Everything drawn where it stands at rest: arm along x, its cylinder steep below it, the lever up from the arm's middle, the scoop at its end. */
const machine = (): Spec => ({
  asset: "x", title: "x", groups: [], motion: {},
  nodes: {
    C_base: {}, C_arm: { parent: "C_base", joints: ["J_arm"] }, C_barrel: { parent: "C_base", joints: ["J_barrel"] }, C_rod: { parent: "C_barrel", joints: ["J_lift"] }, D_rod: at("C_rod", 1, 0), D_arm: at("C_arm", 1, -0.1),
    C_lever: { parent: "C_arm", joints: ["J_lever"] }, C_barrel2: { parent: "C_base", joints: ["J_barrel2"] }, C_rod2: { parent: "C_barrel2", joints: ["J_tilt"] }, D_rod2: at("C_rod2", 0.9, 0), D_lever: at("C_lever", 0, 0.5),
    C_scoop: { parent: "C_arm", joints: ["J_scoop"] }, C_link: { parent: "C_lever", joints: ["J_link"] }, D_link: at("C_link", 1, 0), D_scoop: at("C_scoop", 0, 0.4),
  },
  joints: {
    J_arm: turn(), J_barrel: turn(0, { pos: [0.2, 0, -1], rpy: [0, "-atan2(0.9, 0.8)", 0] }), J_lift: rod(0, 0.6, "sqrt(0.9 * 0.9 + 0.8 * 0.8) - 1" as unknown as number),
    J_lever: turn(0, { pos: [1, 0, 0.2] }), J_barrel2: turn(0, { pos: [0, 0, 0.4], rpy: [0, "-atan2(0.3, 1)", 0] }), J_tilt: rod(0, 0.35, "sqrt(1 + 0.3 * 0.3) - 0.9" as unknown as number),
    J_scoop: turn(0, { pos: [2, 0, 0], lower: "-60 * pi / 180", upper: "35 * pi / 180" }), J_link: turn(0, { pos: [0, 0, 0.5], rpy: [0, "atan2(0.3, 1)", 0] }),
  },
  loops: {
    tilt: { leaders: ["J_lift", "J_tilt"], moves: ["J_lever", "J_barrel2"], pins: [["D_rod2", "D_lever"]] },
    scoop: { leaders: ["J_lever"], moves: ["J_link", "J_scoop"], pins: [["D_link", "D_scoop"]] },
    lift: { leaders: ["J_lift"], moves: ["J_arm", "J_barrel"], pins: [["D_rod", "D_arm"]] },
  },
});
const ev = (e: string | number | undefined) => e === undefined ? 0 : typeof e === "number" ? e : Function("const {sqrt, atan2, PI: pi} = Math; return " + e)() as number;
/** The link is as long as it has to be at rest. */
const fitted = () => { const s = machine(); s.nodes.D_link!.pos = [Math.hypot(1, 0.3), 0, 0]; return s; };
function posed(s: Spec, solved: ReturnType<typeof closeLoops>, given: Record<string, number>) {
  const joints = Object.entries(s.joints).map(([id, j]) => ({ id, neutral: (solved[id]?.neutral ?? ev(j.neutral as string)) as JointValue, follows: solved[id]?.follows }));
  const v = { ...Object.fromEntries(joints.map((j) => [j.id, j.neutral])), ...withFollowers(joints, given) }, v3 = (p?: (string | number)[]) => [0, 1, 2].map((i) => ev(p?.[i])) as Vec3;
  const frame = (id: string): Trs => { const n = s.nodes[id]!; let T = n.parent ? frame(n.parent) : trsFromPose([0, 0, 0], [0, 0, 0]); for (const j of n.joints ?? []) T = composeTrs(T, jointTransform(trsFromPose(v3(s.joints[j]!.pos), v3(s.joints[j]!.rpy)), { type: s.joints[j]!.type, axis: s.joints[j]!.axis! }, v[j]!)); return composeTrs(T, trsFromPose(v3(n.pos), v3(n.rpy))); };
  return { v: v as Record<string, number>, off: (a: string, b: string) => { const p = frame(a).t, q = frame(b).t; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 1000; } };
}

describe("linkages", () => {
  test("every pin within a millimetre wherever the two leaders are set, and the arm where the law of cosines puts it", () => {
    const s = fitted(), solved = closeLoops(s, ev); expect(Object.keys(solved).sort()).toEqual(["J_arm", "J_barrel", "J_barrel2", "J_lever", "J_link", "J_scoop"]);
    for (let i = 0; i <= 13; i++) for (let k = 0; k <= 13; k++) {
      const p = posed(s, solved, { J_lift: 0.6 * i / 13, J_tilt: 0.35 * k / 13 });
      for (const [a, b] of [["D_rod", "D_arm"], ["D_rod2", "D_lever"], ["D_link", "D_scoop"]] as const) expect(p.off(a, b)).toBeLessThan(1);
      const c = 1 + 0.6 * i / 13, a = Math.hypot(0.2, 1), r = Math.hypot(1, 0.1), arm = Math.acos((a * a + r * r - c * c) / (2 * a * r)) + Math.atan2(-1, 0.2) - Math.atan2(-0.1, 1);
      expect(Math.abs(p.v.J_arm! - arm)).toBeLessThan(0.001);
    }
  });
  test("where the scoop stands on its stop, its cylinder is held, and goes on being held as the arm moves", () => {
    const s = fitted(), solved = closeLoops(s, ev), low = posed(s, solved, { J_lift: 0.5, J_tilt: 0.35 }), high = posed(s, solved, { J_lift: 0.6, J_tilt: 0.35 });
    for (const p of [low, high]) { expect(p.v.J_scoop! * 180 / Math.PI).toBeCloseTo(-60, 1); expect(p.v.J_tilt).toBeLessThan(0.349); expect(p.off("D_rod2", "D_lever")).toBeLessThan(1); }
    expect(Math.abs(low.v.J_tilt! - high.v.J_tilt!)).toBeGreaterThan(0.005);
    expect(posed(s, solved, { J_lift: 0.1, J_tilt: 0.15 }).v.J_tilt).toBe(0.15);
    expect(solved.J_scoop!.lower).toBeCloseTo(-Math.PI / 3, 5); expect(solved.J_lever!.upper).toBeGreaterThan(solved.J_lever!.lower);
  });
  test("with one leader that somebody sets, the stop is its limit, and has to be stated", () => {
    const s = fitted(); delete s.loops!.tilt; delete s.loops!.scoop; s.joints.J_arm!.lower = -0.5; s.joints.J_arm!.upper = 0.2;
    expect(() => closeLoops(s, ev)).toThrow(/'J_lift' gets only from 0 to 0\.\d+ before something it moves is on its stop/);
  });
  test("pins that do not meet, at rest or on the way, stop the build", () => {
    const s = fitted(); s.nodes.D_link!.pos = [3, 0, 0]; expect(() => closeLoops(s, ev)).toThrow("loop scoop: its pins do not meet");
    const t = fitted(); t.joints.J_lift!.upper = 1.5; expect(() => closeLoops(t, ev)).toThrow(/loop lift: its pins come apart where J_lift is 1\.0/);
  });
  test("what a spec may not say", () => {
    const bad = (change: (s: Spec) => void) => { const s = fitted(); change(s); return loopProblems(s).join("\n"); };
    expect(bad(() => {})).toBe("");
    expect(bad((s) => { s.joints.J_arm!.follows = { joint: "J_tilt", points: [[0, 0], [1, 1]] }; })).toContain("'J_arm' is moved twice: here and by its own follows");
    expect(bad((s) => { s.joints.J_scoop!.locked = false; })).toContain("it moves 'J_scoop', so that is locked");
    expect(bad((s) => { s.loops!.tilt!.leaders = ["J_arm", "J_tilt"]; })).toContain("'J_arm' is one of two leaders, so nothing else may move it");
    expect(bad((s) => { s.loops!.lift!.leaders = ["J_lever"]; s.loops!.tilt!.leaders = ["J_arm"]; })).toContain("joint 'J_arm': it leads itself in a circle");
    expect(bad((s) => { s.loops!.lift!.pins = [["D_rod", "D_nothing"]]; })).toContain("pin 'D_nothing' is not a node");
  });
});

