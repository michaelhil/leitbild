// The sweep's quick ways must find what the plain way finds: every point of one part against every triangle of the other.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { box, sphere, translate, type Mesh } from "../generator/kit.ts";
import type { Vec3 } from "../shared/math.ts";
import { clearance, dist2, pair, part, type CornerFinding } from "./clearance.ts";

const trisOf = (m: Mesh) => Array.from({ length: m.indices.length / 3 }, (_, t) => [0, 1, 2].map((k) => { const i = 3 * m.indices[3 * t + k]!; return [m.positions[i], m.positions[i + 1], m.positions[i + 2]] as Vec3; }) as [Vec3, Vec3, Vec3]);
const dir = mkdtempSync(join(tmpdir(), "clearance-")); afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("the gap between two parts is the one found by trying every point against every triangle", () => {
  for (const [d, reach] of [[0.302, 0.016], [0.31, 0.016], [0.31, 0.12], [0.35, 0.12], [0.5, 0.12]] as const) {
    const a = part("a", trisOf(sphere(0.1, { segments: 20 }))), b = part("b", trisOf(translate(sphere(0.2, { segments: 32 }), [d * 0.6, d * 0.8, 0]))), found = pair(a, b, reach); let least = reach * reach;
    for (const [x, y] of [[a, b], [b, a]] as const) for (const p of x.pts) for (const t of y.tris) least = Math.min(least, dist2(p, t));
    expect(found.depth).toBe(0); expect(found.gap).toBeCloseTo(Math.sqrt(least), 9);
  }
  const deep = pair(part("a", trisOf(sphere(0.1, { segments: 20 }))), part("b", trisOf(translate(sphere(0.2, { segments: 32 }), [0.28, 0, 0])))); expect(deep.gap).toBe(0); expect(Math.abs(deep.depth - 0.02)).toBeLessThan(0.003);
});

/** A model of blocks: one that stands, one that slides along x on it, one that slides along y. With `sometimes`: the standing one is there only while
 *  J_on is past its middle, with a cap that sits in it by design; another stands in its place until then, in the sliding one's way from the start. */
function model(sometimes = false): string {
  const parts: [string, Mesh, string?][] = [["C_still", translate(box(0.2, 0.2, 0.2), [0.5, 0, 0])], ["C_x", box(0.2, 0.2, 0.2), "J_x"], ["C_y", translate(box(0.1, 0.1, 0.1), [0, 0.5, 0]), "J_y"], ["C_far", translate(box(0.1, 0.1, 0.1), [0, 0, 5]), sometimes ? "J_on" : undefined],
    ...(sometimes ? [["C_cap", translate(box(0.1, 0.1, 0.1), [0.5, 0, 0.1])], ["C_stowed", translate(box(0.2, 0.2, 0.2), [0.5, 0, 0])]] as [string, Mesh][] : [])];
  const bytes: Buffer[] = [], views: object[] = [], accessors: object[] = [], meshes: object[] = [], nodes: any[] = [{ name: "root", children: [] }]; let at = 0;
  const put = (b: Buffer) => { views.push({ buffer: 0, byteOffset: at, byteLength: b.length }); bytes.push(b); at += b.length; return views.length - 1; };
  for (const [name, m, joint] of parts) {
    accessors.push({ bufferView: put(Buffer.from(new Float32Array(m.positions).buffer)), componentType: 5126, count: m.positions.length / 3, type: "VEC3" }, { bufferView: put(Buffer.from(new Uint32Array(m.indices).buffer)), componentType: 5125, count: m.indices.length, type: "SCALAR" });
    meshes.push({ primitives: [{ attributes: { POSITION: accessors.length - 2 }, indices: accessors.length - 1 }] }); nodes.push({ name, mesh: meshes.length - 1 }); let top = nodes.length - 1;
    if (joint) { nodes.push({ name: joint, children: [top] }); top = nodes.length - 1; } nodes[0].children.push(top);
  }
  let json = JSON.stringify({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes, meshes, accessors, bufferViews: views }); while (json.length % 4) json += " ";
  const head = Buffer.alloc(20), bin = Buffer.concat(bytes), chunk = Buffer.alloc(8); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + bin.length, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16); chunk.writeUInt32LE(bin.length, 0); chunk.writeUInt32LE(0x004e4942, 4);
  const name = sometimes ? "sometimes" : "blocks", part = (id: string, parent: string | null, seen?: object) => ({ id, parent, ...(seen ? { seen } : {}) }), on = { joint: "J_on", from: 0.2 };
  writeFileSync(join(dir, name + ".glb"), Buffer.concat([head, Buffer.from(json), chunk, bin]));
  const joint = (id: string, axis: Vec3) => ({ id, node: id, type: "prismatic", axis, lower: 0, upper: 0.4, neutral: 0, unit: "m", locked: false, rest: { t: [0, 0, 0], q: [0, 0, 0, 1] } });
  writeFileSync(join(dir, name + ".manifest.json"), JSON.stringify({ glb: { sha256: "0".repeat(64) }, joints: [joint("J_x", [1, 0, 0]), joint("J_y", [0, -1, 0]), ...(sometimes ? [joint("J_on", [0, 0, 1])] : [])],
    ...(sometimes ? { components: [part("root", null), part("C_still", "root", on), part("C_cap", "C_still"), part("C_x", "root"), part("C_y", "root"), part("C_far", "root"), part("C_stowed", "root", { joint: "J_on", to: 0.2 })], surfaces: [] } : {}) }));
  return dir;
}
test("named stages are told one after another, each with the pairs that came too near, once and at their worst", () => {
  const told: [string, CornerFinding[]][] = [], at = (id: string, ...v: number[]) => v.map((x) => ({ [id]: x }));
  const r = clearance(model(), "blocks", { min: 0.01, stages: [{ name: "x", poses: at("J_x", 0.1, 0.295, 0.2) }, { name: "y", poses: at("J_y", 0.2, 0.3) }, { name: "both", poses: [{ J_x: 0.1, J_y: 0.4 }, { J_x: 0.4, J_y: 0.1 }] }], done: (s, found) => told.push([s.name, found]) });
  expect(told.map(([name]) => name)).toEqual(["x", "y", "both"]);
  const [x, y, both] = told.map(([, found]) => found.map((f) => [f.a, f.b].sort().join("/")));
  expect(x).toEqual(["C_still/C_x"]); expect(told[0]![1][0]!.gap).toBeCloseTo(0.005, 6); expect(told[0]![1][0]!.pose).toEqual({ J_x: 0.295 });
  expect(y).toEqual([]); expect(both!.sort()).toEqual(["C_still/C_x", "C_x/C_y"]);
  expect(told[2]![1].every((f) => f.depth > 0.04)).toBe(true); expect(r.corners).toHaveLength(3); expect(r.findings).toHaveLength(0);
});
test("a part that is there only in some states is measured only in those, against the pose in which it first is", () => {
  const r = clearance(model(true), "sometimes", { min: 0.02, steps: 4 }), told = (f: { a: string; b: string }) => [f.a, f.b].sort().join("/");
  // one joint at a time, the others at rest: the block is not there, what stands in its place is
  expect(r.findings.map((f) => `${f.joint} ${f.end} ${told(f)}`).sort()).toEqual(["J_x upper C_stowed/C_x", "J_y upper C_x/C_y"]);
  // brought there and the slide run into it: found, with its cap; the cap sits in it by design and the two stand-ins are never there together
  const corners = r.corners.map((f) => `${told(f)} ${Object.keys(f.pose).sort().join("+")}`).sort();
  expect(corners).toEqual(["C_cap/C_x J_on+J_x", "C_still/C_x J_on+J_x"]);
  expect([...r.findings, ...r.corners].some((f) => ["C_cap/C_still", "C_still/C_stowed", "C_cap/C_stowed"].includes(told(f)))).toBe(false);
  expect(r.gapAt("C_still", "C_x", { J_x: 0.4 }).gap).toBe(Infinity);
  expect(r.gapAt("C_still", "C_x", { J_x: 0.4, J_on: 0.4 }).gap).toBeLessThan(0);
});
test("the three passes find what they found before the quick ways were there", () => {
  const r = clearance(model(), "blocks", { min: 0.02, steps: 4 });
  expect(r.findings.map((f) => `${f.joint} ${f.end} ${f.a}/${f.b} ${f.depth.toFixed(3)} ${f.gap.toFixed(3)}`)).toEqual(["J_x upper C_x/C_still 0.100 0.000", "J_y upper C_y/C_x 0.050 0.000"]);
  expect(r.corners).toEqual([]);
});
