// Which pieces stand, as the far land's shader and the water's ask it (horizon.ts).
import { expect, test } from "bun:test"; import * as THREE from "three"; import { farLand, type Far } from "./far.ts"; import { Horizon } from "./horizon.ts"; import { SIDE } from "./squares.ts";
const FAR: Far = { at: [297_100, 6_552_300], round: 1, pos: new Float32Array(9), nor: new Int8Array(12), col: new Uint8Array(12), idx: new Uint32Array(3) } as unknown as Far;
/** A horizon in a country whose middle is square `m`, and what its shader finds at a place of the scene. */
const made = (m: [number, number]) => { const into = (e: number, n: number): [number, number] => [e - (m[0] + .5) * 1000, (m[1] + .5) * 1000 - n], h = new Horizon(new THREE.Scene(), into), own = h.look.userData.own as { stands: { value: THREE.DataTexture }; base: { value: THREE.Vector2 } };
  const stands = (x: number, z: number) => { const { data, width: N } = own.stands.value.image as { data: Uint8Array; width: number }, cell = (v: number) => (Math.floor(v / SIDE) % N + N) % N; return data[cell(z + own.base.value.y) * N + cell(x + own.base.value.x)]! > 127; }; return { h, m, stands }; };

test("a piece that stood before the far land came is cut out of it, and its water drawn, where it stands", () => {
  const { h, stands } = made([297, 6552]); h.piece(60, -190, true); expect(stands(60, -190)).toBe(true); h.take(FAR); expect(stands(60, -190)).toBe(true); expect(stands(60 + SIDE, -190)).toBe(false);
  h.piece(60, -190, false); expect(stands(60, -190)).toBe(false);
});
test("the marks stay on their ground when the country moves its middle", () => {
  const { h, m, stands } = made([297, 6552]); h.piece(60, -190, true); m[0] += 3; m[1] -= 2; h.lay(); expect(stands(60 - 3000, -190 - 2000)).toBe(true); expect(stands(60, -190)).toBe(false);
});
test("the foot of what stands on the far land lies in it: never above its surface, wherever under the foot one looks, and never deep; and as the eye sees it, the earth's round and all", async () => {
  // hills with a steep side and a shore, as the ground of a fjord is
  const E = 300_000, N = 6_600_000, up = (e: number, n: number) => Math.max(-1, 60 * Math.sin((e - E) / 170) + 40 * Math.sin((n - N) / 230) + 20), h = new Horizon(new THREE.Scene(), (e, n) => [e - E, N - n]); expect(h.under(E + 1500, N, 10, { x: 0, z: 0 })).toBeUndefined();
  const land = await farLand({ over: () => Promise.resolve(up) }, [E, N], 6000); h.take(land); const mesh = (h as unknown as { mesh: THREE.Mesh }).mesh, ray = new THREE.Raycaster(); mesh.updateMatrixWorld(true); (mesh.material as THREE.Material).side = THREE.DoubleSide;
  const real = (x: number, z: number) => { ray.set(new THREE.Vector3(x, 5000, z), new THREE.Vector3(0, -1, 0)); return ray.intersectObject(mesh)[0]!.point.y; }; let deepest = 0;
  for (let k = 0; k < 14; k++) { const r = 1000 + k * 310, w = k * 2.399, x = Math.cos(w) * r, z = Math.sin(w) * r, foot = h.under(E + x, N - z, 10, { x, z })!; for (const [dx, dz] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9], [6, 6], [-6, -6]] as const) expect(foot).toBeLessThan(real(x + dx, z + dz)); deepest = Math.max(deepest, real(x, z) - foot); }
  expect(deepest).toBeLessThan(10); const here = h.under(E + 4000, N, 10, { x: 4000, z: 0 })!; expect(here - h.under(E + 4000, N, 10, { x: 0, z: 0 })!).toBeCloseTo(1.09, 1); expect(h.under(E + 7000, N, 10, { x: 0, z: 0 })).toBeUndefined();
}, 20_000);
