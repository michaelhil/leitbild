// bun assets/reactor-coolant-pump/src/lib/pump-check.ts [--build <name>] [--only <id part>]
// Reads the built GLB back and checks what the viewer's cut relies on: per part its closed shells, open edges, volume and mass in
// steel, and how deep any shell reaches into another (of the same part or of a neighbour).
import { readFileSync } from "node:fs";
import { join } from "node:path";
const arg = (n: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const root = join(import.meta.dir, "../../../.."), asset = "reactor-coolant-pump", file = arg("--build") ? join(root, "work", arg("--build")!, "build", asset + ".glb") : join(root, "assets", asset, "build", asset + ".glb");
const buf = readFileSync(file), dv = new DataView(buf.buffer, buf.byteOffset), jl = dv.getUint32(12, true), g = JSON.parse(buf.subarray(20, 20 + jl).toString()), bin = buf.byteOffset + 20 + jl + 8;
const read = (a: number) => { const x = g.accessors[a], v = g.bufferViews[x.bufferView], n = x.count * (x.type === "VEC3" ? 3 : 1), T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[x.componentType as 5126]!; return new T(buf.buffer.slice(bin + (v.byteOffset ?? 0), bin + (v.byteOffset ?? 0) + n * T.BYTES_PER_ELEMENT)); };
type V = [number, number, number];
interface Shell { part: string; tris: V[][]; vol: number; open: number; box: [V, V]; mats: string }
const shells: Shell[] = [], table: Record<string, any>[] = [];
const walk = (i: number, at: V) => {
  const n = g.nodes[i], t = n.translation ?? [0, 0, 0], p: V = i === g.scenes[0].nodes[0] ? [0, 0, 0] : [at[0] + t[0], at[1] + t[1], at[2] + t[2]];   // no part of this pump is turned against another
  if (n.mesh !== undefined) {
    const mine: Shell[] = []; let bytes = 0;
    for (const prim of g.meshes[n.mesh].primitives) {
      const P = read(prim.attributes.POSITION), I = read(prim.indices), id = new Map<string, number>(), pts: V[] = [], w: number[] = [];
      bytes += P.byteLength * 2 + I.byteLength;
      for (let v = 0; v < P.length; v += 3) { const key = [0, 1, 2].map((k) => Math.round(P[v + k] * 1e5)).join(); if (!id.has(key)) { id.set(key, pts.length); pts.push([P[v] + p[0], P[v + 1] + p[1], P[v + 2] + p[2]]); } w.push(id.get(key)!); }
      const T: number[][] = []; for (let q = 0; q < I.length; q += 3) T.push([w[I[q]], w[I[q + 1]], w[I[q + 2]]]);
      const edge = new Map<string, number[]>(); T.forEach((q, j) => { for (let e = 0; e < 3; e++) { const k = `${q[e]},${q[(e + 1) % 3]}`; edge.set(k, [...(edge.get(k) ?? []), j]); } });
      const seen = new Uint8Array(T.length);
      for (let s = 0; s < T.length; s++) if (!seen[s]) {
        const list = [s]; seen[s] = 1; let open = 0;
        for (let q = 0; q < list.length; q++) for (let e = 0; e < 3; e++) { const [a, b] = [T[list[q]][e], T[list[q]][(e + 1) % 3]], o = edge.get(`${b},${a}`) ?? []; if (o.length !== 1 || edge.get(`${a},${b}`)!.length !== 1) open++; for (const j of o) if (!seen[j]) { seen[j] = 1; list.push(j); } }
        const tris = list.map((j) => T[j].map((v) => pts[v])), box: [V, V] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]; let vol = 0;
        for (const [a, b, c] of tris) { vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) { box[0][k] = Math.min(box[0][k], v[k]); box[1][k] = Math.max(box[1][k], v[k]); } }
        mine.push({ part: n.name, tris, vol, open, box, mats: g.materials[prim.material].name });
      }
    }
    shells.push(...mine);
    const vol = mine.reduce((v, s) => v + s.vol, 0);
    table.push({ part: n.name, triangles: mine.reduce((v, s) => v + s.tris.length, 0), kB: Math.round(bytes / 1e3), draws: g.meshes[n.mesh].primitives.length, shells: mine.length, "open edges": mine.reduce((v, s) => v + s.open, 0), "inside out": mine.filter((s) => s.vol <= 0).length, "volume m3": +vol.toFixed(4), "steel t": +(vol * 7.85).toFixed(3) });
  }
  for (const c of n.children ?? []) walk(c, p);
};
walk(g.scenes[0].nodes[0], [0, 0, 0]);
console.table(table);
const sum = (k: string) => table.reduce((v, r) => v + r[k], 0);
console.log(`${sum("triangles")} triangles, ${sum("kB")} kB of mesh data, ${sum("draws")} draws, ${sum("shells")} closed shells, ${sum("open edges")} open edges, file ${buf.length} bytes`);

// ---- how deep one shell reaches into another: its corners and the middles of its edges and faces, tested against the other's solid
const near = (p: V, [a, b, c]: V[]) => {   // squared distance from a point to a triangle
  const s = (u: V, v: V): V => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], d = (u: V, v: V) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = s(b, a), ac = s(c, a), ap = s(p, a), d1 = d(ab, ap), d2 = d(ac, ap), at = (q: V) => d(s(p, q), s(p, q)), on = (o: V, e: V, t: number): V => [o[0] + e[0] * t, o[1] + e[1] * t, o[2] + e[2] * t];
  if (d1 <= 0 && d2 <= 0) return at(a); const bp = s(p, b), d3 = d(ab, bp), d4 = d(ac, bp); if (d3 >= 0 && d4 <= d3) return at(b);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(on(a, ab, d1 / (d1 - d3)));
  const cp = s(p, c), d5 = d(ab, cp), d6 = d(ac, cp); if (d6 >= 0 && d5 <= d6) return at(c);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(on(a, ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return at(on(b, s(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const m = 1 / (va + vb + vc); return at(on(on(a, ab, vb * m), ac, vc * m));
};
const CELL = 0.05, grids = new Map<Shell, Map<string, V[][]>>();   // triangles by their column in x and y, for the upward ray
const grid = (s: Shell) => { let m = grids.get(s); if (!m) { m = new Map(); for (const t of s.tris) { const lo = [0, 1].map((k) => Math.floor(Math.min(t[0][k], t[1][k], t[2][k]) / CELL)), hi = [0, 1].map((k) => Math.floor(Math.max(t[0][k], t[1][k], t[2][k]) / CELL)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) { const k = `${x},${y}`, l = m.get(k); if (l) l.push(t); else m.set(k, [t]); } } grids.set(s, m); } return m; };
const inside = (p: V, s: Shell) => { let n = 0; const x = p[0] + 1.37e-6, y = p[1] + 2.11e-6; for (const [a, b, c] of grid(s).get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []) { const D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(D) < 1e-14) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / D, v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / D; if (u >= 0 && v >= 0 && u + v <= 1 && a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) > p[2]) n++; } return n % 2 === 1; };
const worst = new Map<string, { depth: number; at: V }>(), SLACK = 0.0005;
for (const a of shells) for (const b of shells) {
  if (a === b || [0, 1, 2].some((k) => a.box[0][k] > b.box[1][k] - SLACK || a.box[1][k] < b.box[0][k] + SLACK)) continue;
  const seen = new Set<string>();
  for (const t of a.tris) for (const p of [...t, ...t.map((q, i): V => [0, 1, 2].map((k) => (q[k] + t[(i + 1) % 3][k]) / 2) as V), [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3) as V]) {
    if ([0, 1, 2].some((k) => p[k] < b.box[0][k] + SLACK || p[k] > b.box[1][k] - SLACK)) continue;
    const key = p.map((v) => Math.round(v * 1e5)).join(); if (seen.has(key)) continue; seen.add(key);
    if (!inside(p, b)) continue;
    const depth = Math.sqrt(b.tris.reduce((m, q) => Math.min(m, near(p, q)), Infinity)), name = a.part === b.part ? `${a.part} (${a.mats}) into itself (${b.mats})` : `${a.part} into ${b.part}`;
    if (depth > SLACK && depth > (worst.get(name)?.depth ?? 0)) worst.set(name, { depth, at: p });
  }
}
console.log(worst.size ? "deepest overlaps:" : "no shell reaches more than 0.5 mm into another");
for (const [n, w] of [...worst].sort((x, y) => y[1].depth - x[1].depth)) console.log(`  ${(w.depth * 1e3).toFixed(1).padStart(6)} mm  ${n}  at ${w.at.map((v) => v.toFixed(3)).join(" ")}`);
