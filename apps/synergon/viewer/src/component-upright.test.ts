import { expect, test } from "bun:test";
import * as THREE from "three";
import { upright } from "./component-upright.ts";

const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const built = (roll: number, pitch: number, yaw: number) => flat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, pitch, yaw, "ZYX")));
const axis = (q: THREE.Quaternion, v: [number, number, number]) => new THREE.Vector3(...v).applyQuaternion(q).toArray().map((x) => +x.toFixed(9) + 0);

test("a part that leans two ways stands, and faces as before", () => {
  const q = built(.2, .37, 0), s = upright(q).multiply(q);
  expect(axis(s, [0, 0, 1])).toEqual([0, 1, 0]); expect(axis(s, [1, 0, 0])).toEqual([1, 0, 0]);
});
test("a part that only faces another way is left as it is", () => {
  const s = upright(built(0, 0, Math.PI / 2)); expect(Math.abs(s.w)).toBeCloseTo(1, 12);
});
