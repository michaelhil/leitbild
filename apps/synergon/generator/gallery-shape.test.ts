// Whether a picture is of this model (gallery-shape.ts): another computer's build of it is, and a changed one is not.
import { expect, test } from "bun:test";
import { deflateSync } from "node:zlib";
import { changes, pictureOf, shapeFile, shapeOf } from "./gallery-shape.ts";
import { writeGlb, type OutNode } from "./glb.ts";
import { box, cylinder, type Mesh } from "./kit.ts";
import type { Material } from "./materials.ts";
import { encodePng } from "./textures.ts";

const steel: Material = { color: [.5, .5, .5], metallic: 1, roughness: .4, note: "" }, looks = { steel, red: { ...steel, color: [.8, .1, .1] } } as Record<string, Material>;
const node = (name: string, x: number, mesh?: Mesh, children: OutNode[] = [], extras = {}): OutNode => ({ name, translation: [x, 0, 0], rotation: [0, 0, 0, 1], extras, children, ...(mesh ? { parts: [{ material: "steel", mesh }] } : {}) });
/** A box with a drum 0.2 m wide on a joint beside it, far from the origin. */
const model = ({ drum = cylinder(.1, .3, { segments: 48 }), x = 40, palette = looks, material = "steel", shown = 0 } = {}) => {
  const d = node("C_drum", 0, drum); d.parts![0]!.material = material; const joint = { type: "prismatic", axis: [0, 0, 1], lower: 0, upper: 1, neutral: 0, locked: false, ...(shown ? { shown } : {}) };
  return writeGlb(node("C_thing", 0, undefined, [node("C_box", x, box(1, .5, .2)), node("J_drum", x + 1, undefined, [d], { joint })]), palette, {}, {}).bytes;
};
const was = shapeOf(model());

test("another computer's build is the same model: other last digits, and a face cut into other triangles", () => {
  const m = cylinder(.1, .3, { segments: 48 }), [a, b, c] = m.indices as [number, number, number], mid = [0, 1, 2].map((k) => (m.positions[3 * a + k]! + m.positions[3 * b + k]!) / 2), n = m.positions.length / 3;
  const other: Mesh = { positions: [...m.positions.map((x, i) => x + (i % 2 ? 2e-6 : -2e-6)), ...mid], normals: [...m.normals, ...m.normals.slice(3 * a, 3 * a + 3)], indices: [a, n, c, n, b, c, ...m.indices.slice(3)] }, glb = model({ drum: other });
  expect(Buffer.from(glb).equals(Buffer.from(model()))).toBe(false); expect(changes(was, shapeOf(glb))).toEqual([]);
});
test("a changed model is another one, and the part is named: its size, its place, its material, that material's looks, the pose it is shown in, a part more or fewer", () => {
  const of = (o: Parameters<typeof model>[0]) => changes(was, shapeOf(model(o)));
  expect(of({ drum: cylinder(.101, .3, { segments: 48 }) })).toEqual(["C_drum steel"]); expect(of({ drum: cylinder(.1, .3, { segments: 12 }) })).toEqual(["C_drum steel"]);
  expect(of({ x: 40.002 })).toEqual(["C_box steel", "C_drum steel"]); expect(of({ shown: .5 })).toEqual(["C_drum steel"]);
  expect(of({ material: "red" })).toEqual(["C_drum steel", "C_drum red", "red"]); expect(of({ palette: { ...looks, steel: { ...steel, roughness: .5 } } })).toEqual(["steel"]);
  expect(changes(was, shapeOf(model(), "C_drum"))).toEqual(["C_box steel"]);
});
test("a screen's picture counts by its dots, not by how a computer packs them", () => {
  const dots = (v: number) => encodePng(4, 4, new Uint8Array(48).fill(v)), screen = { lit: { ...steel, emissiveTexture: "lit" } } as unknown as Record<string, Material>;
  const shown = (png: Uint8Array) => { const n = node("C_screen", 0, box(1, .1, 1)); n.parts![0]!.material = "lit"; return shapeOf(writeGlb(n, screen, { lit: { png } } as never, {}).bytes); };
  const raw = new Uint8Array(52); for (let y = 0; y < 4; y++) raw.fill(9, y * 13 + 1, y * 13 + 13); const png = Buffer.from(dots(9)), size = png.readUInt32BE(33), loose = deflateSync(raw, { level: 0 }), length = Buffer.alloc(4); length.writeUInt32BE(loose.length);
  const other = Buffer.concat([png.subarray(0, 33), length, png.subarray(37, 41), loose, png.subarray(41 + size)]); expect(other.equals(png)).toBe(false);
  expect(changes(shown(dots(9)), shown(other))).toEqual([]); expect(changes(shown(dots(9)), shown(dots(10)))).toEqual(["lit"]);
});
test("a picture's name comes from the shape as committed, with a Mac's line ends or with Windows'", () => {
  const [, text] = shapeFile("thing", was); expect(JSON.parse(text)).toEqual(was);
  for (const t of [text, text.replaceAll("\n", "\r\n")]) expect(pictureOf("thing", JSON.parse(t))).toBe(pictureOf("thing", was));
});
