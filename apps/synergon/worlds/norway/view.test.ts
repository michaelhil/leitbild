// Which piece a builder has to make next, as the squares wait for it (view.ts `next`, country.ts).
import { expect, test } from "bun:test"; import * as THREE from "three"; import { ACROSS, EDGE, SIDE, type Level, type Square } from "./squares.ts"; import { Pieces, type Ground, type Mats } from "./view.ts";
const m = () => new THREE.MeshBasicMaterial(), mats = { solid: m, glass: m, decal: m, wire: m(), far: m, near: m, fading: m, car: m, bodies: [], blend: m, nearest: m, grass: m(), tuft: new THREE.BufferGeometry() } as unknown as Mats;
/** A piece as a builder answers, with nothing on it. */ const piece = (k: number, level: Level) => ({ i: k % ACROSS, j: Math.floor(k / ACROSS), level, parts: {}, tufts: new Float32Array(0), ms: 0 }) as unknown as Square;
test("a builder's next piece is the nearest that is missing or coarser than its distance calls for; with everything at its detail there is none", () => {
  const asked: number[] = [], pieces = new Pieces(new THREE.Scene(), (_, by) => { asked.push(by); }, mats, 2), eye = new THREE.PerspectiveCamera(), all = ACROSS * ACROSS, mid = -(EDGE + SIDE / 2); pieces.unseen = true;
  pieces.add({ i: 0, j: 0, by: 0, mid: new THREE.Vector2(mid, mid), wide: 0, at: 0, relief: 0 } as unknown as Ground);   // the eye stands in the middle of the first piece
  expect(pieces.next(0, eye.position)).toBe(0); expect(pieces.next(1, eye.position)).toBe(Infinity);
  for (let k = 0; k < all; k++) pieces.take(piece(k, 0), 0, 0, 0); pieces.update(eye); expect(pieces.have).toBe(all); expect(pieces.next(0, eye.position)).toBe(0);   // all stand, those close by too coarse
  for (let k = 0; k < all; k++) if (k !== 1) pieces.take(piece(k, 2), 0, 0, 0); pieces.update(eye); expect(pieces.next(0, eye.position)).toBe(SIDE / 2);
  pieces.take(piece(1, 2), 0, 0, 0); expect(pieces.next(0, eye.position)).toBe(Infinity); expect(asked.every((by) => by === 0)).toBe(true);
});
