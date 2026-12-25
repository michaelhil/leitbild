// The two ferry berths: one drawing code, the side quay on the left or on the right. The library has no way to state shared parameters once, so this holds them together.
import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { assemble, loadSpec, paletteOf } from "./assemble.ts";
import type { OutNode } from "./glb.ts";
import { loadParams } from "./params.ts";

const folder = (asset: string) => join(import.meta.dir, "..", "assets", asset);
const load = (asset: string) => { const dir = folder(asset), spec = loadSpec(join(dir, "spec")); return { dir, spec, params: loadParams(join(dir, "params"), spec.groups) }; };
const left = load("ferry-berth"), right = load("ferry-berth-right");
/** What the two may state differently: the side itself, and the places that the ferry's far end asks for. */
const OWN = ["walkway.side", "berth.mooring", "berth.charger"];

test("the parameters are the same, but for the side and the places kept on the quay", () => {
  expect(readdirSync(join(right.dir, "params")).sort()).toEqual(readdirSync(join(left.dir, "params")).sort());
  expect([...right.params.records.keys()]).toEqual([...left.params.records.keys()]);
  for (const [key, r] of right.params.records) if (!OWN.includes(key)) expect(r, key).toEqual(left.params.records.get(key)!);
  expect(right.params.records.get("walkway.side")!.value).toBe(-1); expect(left.params.records.get("walkway.side")!.value).toBe(1);
});

test("every part is the other's mirror, right side out; frames, joints, names and lamps are the same", async () => {
  const build = async ({ dir, spec, params }: typeof left) => (await assemble(spec, params, { srcDir: join(dir, "src"), palette: paletteOf(spec) })).root;
  const flat = (n: OutNode): OutNode[] => [n, ...n.children.flatMap(flat)], a = flat(await build(left)), b = flat(await build(right));
  expect(b.map((n) => n.name)).toEqual(a.map((n) => n.name));
  /** Signed volume and box of a node's meshes: a mirror turned inside out has a negative volume. */
  const size = (n: OutNode) => {
    let volume = 0; const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (const { mesh: { positions: p, indices } } of n.parts ?? []) {
      for (let i = 0; i < p.length; i++) { low[i % 3] = Math.min(low[i % 3]!, p[i]!); high[i % 3] = Math.max(high[i % 3]!, p[i]!); }
      for (let i = 0; i < indices.length; i += 3) { const [u, v, w] = [0, 1, 2].map((k) => { const at = indices[i + k]! * 3; return [p[at]!, p[at + 1]!, p[at + 2]!]; }) as [number[], number[], number[]]; volume += (u[0]! * (v[1]! * w[2]! - v[2]! * w[1]!) + u[1]! * (v[2]! * w[0]! - v[0]! * w[2]!) + u[2]! * (v[0]! * w[1]! - v[1]! * w[0]!)) / 6; }
    }
    return { volume, low, high };
  };
  let drawn = 0;
  for (const [i, l] of a.entries()) {
    const r = b[i]!, places = /^D_(mooring|charger)/.test(l.name);
    expect((r.parts ?? []).map((p) => p.material)).toEqual((l.parts ?? []).map((p) => p.material));
    if (!places) { const [x, y, z] = l.translation ?? [0, 0, 0], at = r.translation ?? [0, 0, 0]; expect(at[0]).toBeCloseTo(x, 9); expect(at[1]).toBeCloseTo(-y, 9); expect(at[2]).toBeCloseTo(z, 9); }
    if (!l.parts?.length) continue; drawn++;
    const p = size(l), q = size(r); expect(q.volume).toBeGreaterThan(0); expect(Math.abs(q.volume / p.volume - 1)).toBeLessThan(1e-4);
    for (const k of [0, 2]) { expect(q.low[k]).toBeCloseTo(p.low[k]!, 5); expect(q.high[k]).toBeCloseTo(p.high[k]!, 5); }
    expect(q.low[1]).toBeCloseTo(-p.high[1]!, 5); expect(q.high[1]).toBeCloseTo(-p.low[1]!, 5);
  }
  expect(drawn).toBeGreaterThan(25);
  const plain = (s: typeof left.spec) => Object.fromEntries(Object.entries(s.joints).map(([id, { evidence: _, ...j }]) => [id, j])); expect(plain(right.spec)).toEqual(plain(left.spec));
  const lamps = (s: typeof left.spec) => Object.entries(s.nodes).flatMap(([id, n]) => n.lit ? [[id, n.lit, n.lamp]] : []); expect(lamps(right.spec)).toEqual(lamps(left.spec)); expect(lamps(left.spec).length).toBe(6);
});

test("the places for neighbours lie on the quay's side", () => {
  const place = (key: string) => right.params.records.get(key)!.value as number[], panels = place("panel.at"), half = right.params.records.get("panel.wide")!.value as number / 2;
  expect(place("berth.charger")[0]).toBe(-75);
  // each stands in a gap of the fender wall, with room beside it
  for (const x of [...place("berth.mooring"), place("berth.charger")[0]!]) expect(Math.min(...panels.map((p) => Math.abs(p - x))) - half).toBeGreaterThan(2);
});
