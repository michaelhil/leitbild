// Which pieces stand, as the far land's shader and the water's ask it (horizon.ts).
import { expect, test } from "bun:test"; import * as THREE from "three"; import type { Far } from "./far.ts"; import { Horizon } from "./horizon.ts"; import { SIDE } from "./squares.ts";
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
