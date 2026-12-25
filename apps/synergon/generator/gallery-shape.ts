// What a gallery picture shows, as numbers beside it: viewer/components/<component>.shape.json, written with the picture (tools/component-pictures.ts).
// Two computers build the same sources into files that differ in the last digit, and where two parts graze in a few triangles, so the model's digest
// cannot say whether a picture is of this model. Its shape can: held against the model as it is built now, within what no picture shows.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { nodesFromGlb, worldFrames } from "../shared/kinematics.ts";
import { quatRotate } from "../shared/math.ts";
import { ROOT } from "../tools/timeline.ts";

export const PICTURES = join(ROOT, "viewer", "components");
/** `parts`: for each node and material its area (m²), the middle of that area and its spread about it (metres: xx, yy, zz, xy, yz, zx, each over
 *  the root of xx + yy + zz), in the model's frame and the pose the page first shows. `materials`: the digest of each one's looks, its images among them. */
export interface Shape { parts: Record<string, number[]>; materials: Record<string, string> }

const digest = (x: string | Uint8Array) => createHash("sha256").update(x).digest("hex").slice(0, 12);
/** The dots of a PNG rather than its bytes: how tightly it is packed is the computer's own affair. */
function dots(image: Uint8Array): Uint8Array {
  if (image[0] !== 0x89 || image[1] !== 0x50) return image; const dv = new DataView(image.buffer, image.byteOffset, image.byteLength), packed: Uint8Array[] = [];
  for (let at = 8; at < image.length; at += 12 + dv.getUint32(at)) if (dv.getUint32(at + 4) === 0x49444154) packed.push(image.subarray(at + 8, at + 8 + dv.getUint32(at)));
  return inflateSync(Buffer.concat(packed));
}

/** The shape of a model (the plain GLB generator/glb.ts writes); of one node and what is under it with `root`. */
export function shapeOf(glb: Uint8Array, root?: string): Shape {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), json = dv.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + json))), data = 28 + json;
  const start = (a: { bufferView: number; byteOffset?: number }) => data + (g.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
  type Node = { name: string; mesh?: number; children?: number[]; extras?: { joint?: { shown?: number } } }; const nodes = g.nodes as Node[];
  const shown = Object.fromEntries(nodes.flatMap((n) => n.extras?.joint?.shown === undefined ? [] : [[n.name, n.extras.joint.shown]])), frames = worldFrames(nodesFromGlb(glb), root ? {} : shown);
  const under = (i: number): Node[] => [nodes[i]!, ...(nodes[i]!.children ?? []).flatMap(under)], from = root ? nodes.findIndex((n) => n.name === root) : g.scenes[0].nodes[0]; if (from < 0) throw new Error(`the model has no node ${root}`);
  const parts: Shape["parts"] = {}, used = new Set<number>();
  for (const n of under(from)) for (const { attributes, indices, material } of n.mesh === undefined ? [] : g.meshes[n.mesh].primitives) {
    const ix = g.accessors[indices], po = start(g.accessors[attributes.POSITION]), io = start(ix), wide = ix.componentType === 5125, { t, q } = frames[n.name]!; used.add(material);
    const at = (i: number) => { const k = po + 12 * (wide ? dv.getUint32(io + i * 4, true) : dv.getUint16(io + i * 2, true)), p = quatRotate(q, [dv.getFloat32(k, true), dv.getFloat32(k + 4, true), dv.getFloat32(k + 8, true)]); return [p[0] + t[0], p[1] + t[1], p[2] + t[2]]; };
    let area = 0; const m = [0, 0, 0], s = [0, 0, 0, 0, 0, 0], first = at(0);   // counted from the first corner, so that a part far out loses no digits
    for (let i = 0; i < ix.count; i += 3) {
      const c = [at(i), at(i + 1), at(i + 2)].map((p) => p.map((x, k) => x - first[k]!)), [u, v] = [1, 2].map((j) => c[j]!.map((x, k) => x - c[0]![k]!)) as [number[], number[]];
      const w = Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2, sum = [0, 1, 2].map((k) => c[0]![k]! + c[1]![k]! + c[2]![k]!); area += w;
      for (let k = 0; k < 3; k++) m[k]! += w * sum[k]! / 3;
      for (let k = 0; k < 6; k++) { const a = k % 3, b = k < 3 ? a : (k + 1) % 3; s[k]! += w * (sum[a]! * sum[b]! + c.reduce((x, p) => x + p[a]! * p[b]!, 0)) / 12; }
    }
    if (!area) continue; const mid = m.map((x) => x / area), about = s.map((x, k) => x / area - mid[k % 3]! * mid[k < 3 ? k : (k + 1) % 3]!), size = Math.sqrt(about[0]! + about[1]! + about[2]!);
    const mm = (x: number) => Math.round(x * 1e4) / 1e4 || 0;
    parts[`${n.name} ${g.materials[material].name}`] = [Number(area.toPrecision(5)), ...mid.map((x, k) => mm(x + first[k]!)), ...about.map((x) => mm(x / size))];
  }
  const image = (i: number) => { const v = g.bufferViews[g.images[g.textures[i].source].bufferView]; return digest(dots(glb.subarray(data + (v.byteOffset ?? 0), data + (v.byteOffset ?? 0) + v.byteLength))); };
  const looks = (i: number) => digest(JSON.stringify(g.materials[i], (key, x) => /Texture$/.test(key) ? image(x.index) : x));
  return { parts, materials: Object.fromEntries([...used].map((i) => [g.materials[i].name, looks(i)])) };
}

/** What two computers' builds of one model differ by was at most 0.06 % (16 of 52 models, a Mac and the Windows PC, December 2026: parts that graze). */
const SHARE = .002, METRES = .0003;
/** What of a model is no longer as it was: its parts and materials by name; none when it looks the same. */
export function changes(was: Shape, now: Shape): string[] {
  const off = (a?: number[], b?: number[]) => { if (!a || !b) return true; const size = a[4]! + a[5]! + a[6]!; return Math.abs(a[0]! - b[0]!) > SHARE * a[0]! || a.some((x, i) => i > 0 && Math.abs(x - b[i]!) > SHARE * size + METRES); };
  const names = (a: object, b: object) => [...new Set([...Object.keys(a), ...Object.keys(b)])];
  return [...names(was.parts, now.parts).filter((k) => off(was.parts[k], now.parts[k])), ...names(was.materials, now.materials).filter((k) => was.materials[k] !== now.materials[k])];
}

const fileOf = (id: string) => join(PICTURES, id + ".shape.json");
/** What the component's picture shows; none when it has no picture yet. */
export const drawn = (id: string): Shape | undefined => existsSync(fileOf(id)) ? JSON.parse(readFileSync(fileOf(id), "utf8")) : undefined;
/** The picture's name, <component>.<shape>.webp: another shape has another address, so a browser never shows the old one. */
export const pictureOf = (id: string, shape: Shape): string => `${id}.${digest(JSON.stringify(shape))}.webp`;
export const shapeFile = (id: string, { parts, materials }: Shape): [path: string, text: string] => [fileOf(id), `{"parts":{\n${Object.entries(parts).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}},\n"materials":${JSON.stringify(materials)}}\n`];
