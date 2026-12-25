// The sailing yacht (assets/cruising-sailing-yacht): what its sails, sheet, rudders and lamps must keep, and what no general check looks at.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { COMMON, read, resolve } from "@shared/components";
import { assemble, loadSpec, paletteOf } from "./assemble.ts";
import type { OutNode } from "./glb.ts";
import { loadParams } from "./params.ts";
import { composeTrs, poseFromRest, unseen, withFollowers, type Trs } from "../shared/pose.ts";

const dir = join(import.meta.dir, "..", "assets", "cruising-sailing-yacht"), spec = loadSpec(join(dir, "spec")), params = loadParams(join(dir, "params"), spec.groups);
const built = await assemble(spec, params, { srcDir: join(dir, "src"), palette: paletteOf(spec) }), joint = (id: string) => built.joints.find((j) => j.id === id)!, led = (id: string) => Object.entries(spec.joints).find(([, j]) => j.signal === id)![0];
/** Where a node's own point stands in the boat's frame (x ahead, y to port, z up) in a pose. */
function at(id: string, pose: Record<string, number>, own: [number, number, number] = [0, 0, 0]) {
  const now = withFollowers(built.joints, pose); let found: Trs | undefined;
  const walk = (n: OutNode, up: Trs) => {
    const j = built.joints.find((x) => x.id === n.name), rest: Trs = { t: n.translation, q: n.rotation }, here = composeTrs(up, j ? poseFromRest(rest, j, now[j.id] ?? j.neutral) : rest);
    if (n.name === id) found = composeTrs(here, { t: own, q: [0, 0, 0, 1] }); for (const c of n.children) walk(c, here);
  };
  for (const c of built.root.children) walk(c, { t: [0, 0, 0], q: [0, 0, 0, 1] }); return found!.t;
}
const steps = (id: string, n: number) => Array.from({ length: n + 1 }, (_, i) => joint(id).lower + (joint(id).upper - joint(id).lower) * i / n);

test("it builds without an error", () => expect(built.errors).toEqual([]));
test("each sail is there in exactly one form, wherever its joint stands", () => {
  for (const [signal, forms] of [["main-hoist", ["C_mainsail_set", "C_mainsail_stowed"]], ["jib-furl", ["C_headsail_set", "C_headsail_rolled"]]] as const)
    for (const v of steps(led(signal), 40)) { const gone = unseen(built.components, built.joints, { [led(signal)]: v }); expect(forms.filter((f) => !gone.has(f)).length).toBe(1); }
  const gone = (pose: Record<string, number>) => unseen(built.components, built.joints, pose);
  expect(gone({}).has("C_mainsail_stowed")).toBe(true); expect(gone({ [led("main-hoist")]: 0 }).has("C_mainsail_aft")).toBe(true);
  expect(gone({}).has("C_cone")).toBe(true); expect(gone({ [led("cone")]: joint(led("cone")).upper }).has("C_cone")).toBe(false);
});
test("the wheel turns as far from side to side as the component states", () => expect(params.num("wheel.turns")).toBe(resolve(read([COMMON]), "cruising-sailing-yacht", "wheel-turns").value as number));
test("each signal is on one joint", () => {
  const signals = Object.values(spec.joints).flatMap((j) => j.signal ?? []); expect(signals.sort()).toEqual(["cone", "jib-furl", "jib-sheet", "jib-slack", "main-hoist", "main-sheet", "main-slack", "steer"]);
});
test("+ is to port: the boom and the headsail's corner go there, and the rudders' aft edges with the bow", () => {
  const boom = led("main-sheet"), jib = led("jib-sheet"), wheel = led("steer");
  expect(at("D_boom_sheet", { [boom]: 0.5 })[1]).toBeGreaterThan(1); expect(at("D_boom_sheet", { [boom]: -0.5 })[1]).toBeLessThan(-1);
  expect(at("C_headsail_set", { [jib]: 0.5 }, [-2, 0, 0])[1]).toBeGreaterThan(0.5);
  for (const id of ["C_rudder_port", "C_rudder_starboard"]) { const y = (v: number) => at(id, { [wheel]: v }, [-0.4, 0, 0])[1]; expect(y(joint(wheel).upper) - y(0)).toBeGreaterThan(0.1); expect(y(joint(wheel).lower) - y(0)).toBeLessThan(-0.1); }
});
test("the mainsheet's upper end stays at the boom's eye, and its three rods leave no gap", () => {
  const boom = led("main-sheet"), long = (params.arr("sheet.part") as number[])[0]!; let most = 0;
  for (const v of steps(boom, 280)) {
    const pose = { [boom]: v }, a = at("D_sheet_end", pose), b = at("D_boom_sheet", pose), now = withFollowers(built.joints, pose), out = now.J_sheet_slide as number, half = now.J_sheet_middle as number;
    most = Math.max(most, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); expect(half).toBeLessThan(long); expect(out - half).toBeLessThan(long);
  }
  expect(most).toBeLessThan(0.015);
});
/** How far a sail's fold stands to port of the straight line from its front to its aft corner. */
function belly(sail: "main" | "jib", pose: Record<string, number>) {
  const fold = params.num("cloth.fold"), rake = params.num("mast.rake"), foot = params.num("main.foot"), [behind, up] = params.arr("jib.clew") as [number, number];
  const main = sail === "main", clew = main ? [-foot * Math.cos(rake), foot * Math.sin(rake)] : [-behind, up], top = main ? [-params.num("main.head"), params.num("main.luff")] : [0, params.num("stays.long") - 2 * params.num("jib.tack")];
  const meet = clew.map((v) => v! * fold), run = [top[0]! - meet[0]!, top[1]! - meet[1]!], l = Math.hypot(run[0]!, run[1]!), d = [clew[0]! - meet[0]!, clew[1]! - meet[1]!], id = main ? "C_mainsail" : "C_headsail";
  const front = at(main ? id : "C_headsail_set", pose), hinge = at(`${id}_aft`, pose), end = at(`${id}_aft`, pose, [(d[0]! * run[1]! - d[1]! * run[0]!) / l, 0, (d[0]! * run[0]! + d[1]! * run[1]!) / l]);
  const x = end[0] - front[0], y = end[1] - front[1], far = Math.hypot(x, y); return { out: ((hinge[0] - front[0]) * y - (hinge[1] - front[1]) * x) / far, end };
}
test("a sail draws to the side its sheet is let out to; its slack takes the belly away and over to the other side, and its aft corner stays on the sheet's line", () => {
  const full = params.num("cloth.fill");
  for (const [sail, sheet, slack] of [["main", "main-sheet", "main-slack"], ["jib", "jib-sheet", "jib-slack"]] as const) for (const side of [1, -1]) for (const angle of [0.1, 0.3, 0.6]) {
    const pose = (share: number) => ({ [led(sheet)]: side * angle, [led(slack)]: -side * full * share }), draws = belly(sail, pose(0)), flat = belly(sail, pose(1)), over = belly(sail, pose(2));
    expect(draws.out * side).toBeGreaterThan(0.2); expect(Math.abs(flat.out)).toBeLessThan(0.001); expect(over.out * side).toBeLessThan(-0.2);
    if (sail === "main") for (const s of [draws, over]) { const b = at("D_boom_sheet", pose(0)), p = at("C_boom", pose(0)), dx = b[0] - p[0], dy = b[1] - p[1]; expect(Math.abs((s.end[0] - p[0]) * dy - (s.end[1] - p[1]) * dx) / Math.hypot(dx, dy)).toBeLessThan(0.03); }
  }
});
test("the red sidelight is to port, the green one to starboard, and the lamps stand in the order the rules want", () => {
  const lit = (id: string) => spec.nodes[id] as { lit?: string; lamp?: string }, box = (id: string) => built.components.find((c) => c.id === id)!;
  expect([lit("C_lamp_port").lamp, lit("C_lamp_starboard").lamp, lit("C_lamp_stern").lamp, lit("C_lamp_mast").lamp, lit("C_lamp_anchor").lamp]).toEqual(["side", "side", "stern", "mast", "anchor"]);
  const red = (id: string) => { const h = lit(id).lit!; return parseInt(h.slice(1, 3), 16) > parseInt(h.slice(3, 5), 16); }; expect([red("C_lamp_port"), red("C_lamp_starboard")]).toEqual([true, false]);
  const at = (id: string) => { const b = box(id).bbox!; return b.min.map((v, k) => (v + b.max[k]!) / 2) as [number, number, number]; }, [port, starboard, stern, mast, anchor] = ["C_lamp_port", "C_lamp_starboard", "C_lamp_stern", "C_lamp_mast", "C_lamp_anchor"].map(at) as [number, number, number][];
  expect(port![1]).toBeGreaterThan(0.1); expect(starboard![1]).toBeCloseTo(-port![1], 3); expect(stern![0]).toBeLessThan(-4); expect(port![0]).toBeGreaterThan(3);
  expect(mast![2] - port![2]).toBeGreaterThan(1); expect(anchor![2]).toBeGreaterThan(mast![2] + 1); expect(mast![0]).toBeGreaterThan(at("C_mast")[0]);
});
