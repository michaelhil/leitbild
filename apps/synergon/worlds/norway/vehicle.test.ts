// A vehicle's two models (./lighter.ts): the renderer's choice by distance, and that what turns on the one turns on the other.
import { expect, test } from "bun:test"; import * as THREE from "three";
import { LIGHT_FROM } from "./lighter.ts"; import { Vehicle } from "./vehicle.ts";

// a vehicle asks the browser whether somebody wants less movement; there is none here, and nobody does
Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
const model = () => { const g = new THREE.Group(), wheel = new THREE.Group(), lamp = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); wheel.name = "J_wheel"; wheel.position.set(0, .5, 0); lamp.userData = { id: "C_lamp", kind: "component" }; g.add(wheel, lamp); return { g, wheel, lamp }; };
const manifest = { joints: [{ id: "J_wheel", type: "revolute" as const, axis: [0, 1, 0] as [number, number, number], lower: -7, upper: 7, neutral: 0, origin: [0, 0, .5] }], datums: [], components: [{ id: "C_lamp", lamp: "brake", lit: "#ff0000" }] };
const release = { id: "x", asset: "x", modelUrl: "", manifestUrl: "", footprint: { min: [-1, -1] as [number, number], max: [3, 1] as [number, number] } };

test("near the eye the full model, far away the lighter one, and never both", () => {
  const a = model(), b = model(), v = new Vehicle(release, manifest, a.g, 4, undefined, undefined, b.g), eye = new THREE.PerspectiveCamera(), lod = v.root.children[0] as THREE.LOD;
  const seen = (m: number) => { eye.position.set(m, 0, 0); eye.updateMatrixWorld(); v.root.updateMatrixWorld(true); lod.update(eye); return [a.g.visible, b.g.visible]; };
  expect(seen(8)).toEqual([true, false]); expect(seen(LIGHT_FROM + 5)).toEqual([false, true]); expect(seen(LIGHT_FROM - 2)).toEqual([false, true]); expect(seen(LIGHT_FROM * .8)).toEqual([true, false]);
});
test("wheels turn and lamps light on both", () => {
  const a = model(), b = model(), v = new Vehicle(release, manifest, a.g, 4, undefined, undefined, b.g); v.move(.1, 2, 0, new Set(["brake"]));
  expect(a.wheel.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(.4, 5); expect(b.wheel.quaternion.toArray()).toEqual(a.wheel.quaternion.toArray());
  for (const x of [a, b]) expect((x.lamp.material as THREE.MeshStandardMaterial).emissive.getHexString()).toBe("ff0000");
});
test("a vehicle without a lighter version is drawn as it is", () => { const a = model(); expect(new Vehicle(release, manifest, a.g, 4).root.children).toEqual([a.g]); });
