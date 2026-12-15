import { expect, test } from "bun:test";
import * as THREE from "three";
import { cutColour, shades } from "./component-cut.ts";

const srgb = (c: THREE.Color) => c.clone().convertLinearToSRGB(), warmth = (c: THREE.Color) => srgb(c).r - srgb(c).b;
const material = (hex: number, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: hex, ...more });
const COPPER = 0xb06a3f, STEEL = 0xa3a8ab, IRON = 0x565b60, CARBON = 0x33363a, PAINT = 0x6f8794;

test("what is cut is warm, whatever the material: steel and paint become a warm grey, plainly not their grey outside", () => {
  for (const hex of [STEEL, IRON, PAINT, CARBON]) expect(warmth(cutColour(material(hex))!)).toBeGreaterThan(warmth(new THREE.Color(hex)) + .1);
});
test("which material stays plain: copper warmer than steel, carbon darker than steel, two materials never one colour", () => {
  const cut = (hex: number) => srgb(cutColour(material(hex))!), copper = cut(COPPER), steel = cut(STEEL), carbon = cut(CARBON);
  expect(warmth(cutColour(material(COPPER))!)).toBeGreaterThan(warmth(cutColour(material(STEEL))!) + .2);
  expect(carbon.r + carbon.g + carbon.b).toBeLessThan(steel.r + steel.g + steel.b - .5);
  expect(new Set([COPPER, STEEL, IRON, CARBON, PAINT].map((h) => cutColour(material(h))!.getHexString())).size).toBe(5);
  expect(copper.equals(steel)).toBe(false);
});
test("the colour before a part was lit, not the lit one", () => {
  const m = material(COPPER); m.userData.plain = m.color.clone(); m.color.set(0x1d8f77);
  expect(cutColour(m)!.equals(cutColour(material(COPPER))!)).toBe(true);
});
test("a textured material's flat colour, without the swatch", () => {
  const m = material(0x808080, { map: new THREE.Texture() }), flat = material(0); m.userData.texture_gain = .5; flat.color.copy(m.color).multiplyScalar(.5);
  expect(cutColour(m)!.equals(cutColour(flat)!)).toBe(true);
});
test("a clear material is not filled", () => {
  expect(cutColour(material(0xdde8ee, { transparent: true, opacity: .3 }))).toBeUndefined();
});

// three rectangles in one plane: a wide one, one that touches it, one apart
const square = (x: number, y: number, w: number, h: number) => new Float32Array([[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]].flatMap(([a, b, c, d]) => [a!, b!, 0, c!, d!, 0]));
const face = (key: string, size: number, hex: number, rim: Float32Array) => ({ key, size, colour: cutColour(material(hex))!, rim });
const apart = (a: THREE.Color, b: THREE.Color) => { const [x, y] = [srgb(a), srgb(b)]; return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b); };
test("two steel parts that touch in the cut differ; the larger one and one that touches nothing keep their colour", () => {
  const steel = cutColour(material(STEEL))!, of = shades([face("small", .5, STEEL, square(1, 0, .5, .5)), face("wide", 1, STEEL, square(0, 0, 1, 1)), face("alone", .2, STEEL, square(3, 3, .2, .2))]);
  expect(apart(of.get("wide")!, steel)).toBeLessThan(.001); expect(apart(of.get("alone")!, steel)).toBeLessThan(.001);
  expect(apart(of.get("small")!, of.get("wide")!)).toBeGreaterThan(.12);
});
test("a part inside another, and four in a row: every two that touch differ, whatever order they come in", () => {
  const row = [0, 1, 2, 3].map((i) => face("r" + i, 1 - i / 10, STEEL, square(i, 0, 1, 1))), one = shades([...row, face("in", .1, IRON, square(.4, .995, .2, .5))]), two = shades([face("in", .1, IRON, square(.4, .995, .2, .5)), ...[...row].reverse()]);
  for (const of of [one, two]) { for (let i = 0; i < 3; i++) expect(apart(of.get("r" + i)!, of.get("r" + (i + 1))!)).toBeGreaterThan(.12); expect(apart(of.get("in")!, of.get("r0")!)).toBeGreaterThan(.12); }
  for (const k of one.keys()) expect(one.get(k)!.equals(two.get(k)!)).toBe(true);
});
test("copper beside steel keeps its own colour: they are told apart already", () => {
  const of = shades([face("body", 1, STEEL, square(0, 0, 1, 1)), face("bar", .5, COPPER, square(1, 0, 1, .5))]);
  expect(apart(of.get("bar")!, cutColour(material(COPPER))!)).toBeLessThan(.001);
});
test("a part drawn in pieces, a spring that can be pressed, gets one shade, and it differs from what the part touches", () => {
  const of = shades([face("plate", 1, STEEL, square(0, 0, 1, 1)), face("spring", .3, STEEL, square(1, 0, .3, .3)), face("spring", .4, STEEL, square(1.3, 0, .4, .3)), face("spring", .3, STEEL, square(1.7, 0, .3, .3))]);
  expect(of.size).toBe(2); expect(apart(of.get("spring")!, of.get("plate")!)).toBeGreaterThan(.12);
});
