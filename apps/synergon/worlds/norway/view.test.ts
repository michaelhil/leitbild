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
test("a piece of which nothing stands comes coarse first unless it is close by; hands wait for it standing, not for its detail; whoever draws the far land is told where it stands", () => {
  const asked: number[][] = [], told: [number, number, boolean][] = [], pieces = new Pieces(new THREE.Scene(), (m) => { asked.push((m as { piece: number[] }).piece); }, mats, 1), eye = new THREE.PerspectiveCamera(), all = ACROSS * ACROSS, mid = -(EDGE + SIDE / 2); pieces.unseen = true; pieces.onStand = (...a) => { told.push(a); };
  pieces.add({ i: 0, j: 0, by: 0, mid: new THREE.Vector2(mid, mid), wide: 0, at: 0, relief: 0 } as unknown as Ground); pieces.update(eye); expect(asked[0]).toEqual([0, 0, 0, 0, 2]); expect(pieces.stand(eye.position, 150)).toBe(false);
  pieces.take(piece(0, 2), 0, 0, 0); pieces.update(eye); expect(asked[1]!.at(-1)).toBe(0);   // 62 m off: coarse
  for (let k = 1; k < all; k++) pieces.take(piece(k, 0), 0, 0, 0); pieces.update(eye); expect(pieces.stand(eye.position, 150)).toBe(true); expect(pieces.framed(eye.position, 150)).toBe(false); expect(pieces.under(0, 0, eye.position)).toBe(true); expect(asked.at(-1)!.at(-1)).toBe(2);
  expect(told).toHaveLength(all); expect(told[0]).toEqual([0, 0, true]); expect(told[1]).toEqual([SIDE, 0, true]); pieces.remove(0, 0); expect(told.slice(all).every(([, , on]) => !on)).toBe(true); expect(told).toHaveLength(2 * all);
});
