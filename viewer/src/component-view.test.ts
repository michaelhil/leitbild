import { expect, test } from "bun:test";
import * as THREE from "three";
import { cutColour } from "./component-view.ts";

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
