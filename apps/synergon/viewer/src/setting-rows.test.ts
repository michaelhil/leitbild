// A setting changes a part's row in the mesh it had, and going back gives the row as it was built.
import { expect, test } from "bun:test";
import * as THREE from "three";
import type { Layout } from "../../shared/copies.ts";
import type { Mat4 } from "../../shared/math.ts";
import type { PlacedAsset } from "./room-assets-renderer.ts";
import { settingRows } from "./setting-rows.ts";

const at = (x: number): Mat4 => [1, 0, 0, x, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** A post every metre, and a lid that is there or not. */
const layout: Layout = (v) => ({ C_posts: Array.from({ length: v.J_length! }, (_, i) => at(i)), C_lid: v.J_lid! > .5 ? [at(0)] : [] });
/** A model with these rows: every part under the model's root, which stands turned and elsewhere, as in a scene. */
function model() {
  const holder = new THREE.Group(), root = new THREE.Group(); holder.position.set(3, 1, -2); holder.rotation.set(-Math.PI / 2, 0, 1); holder.add(root);
  const row = (node: string, places: number) => { const one = new THREE.BoxGeometry(.2, .2, .2), n = one.attributes.position!.count, g = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], index: number[] = []; for (let i = 0; i < places; i++) { for (let k = 0; k < n; k++) { pos.push(one.attributes.position!.getX(k) + i, one.attributes.position!.getY(k), one.attributes.position!.getZ(k)); nor.push(...[0, 1, 2].map((q) => one.attributes.normal!.getComponent(k, q))); } index.push(...[...one.index!.array].map((k) => k + i * n)); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(index); const m = new THREE.Mesh(g); m.userData.roomMember = node; root.add(m); return m; };
  const posts = row("C_posts", 3), lid = row("C_lid", 1), manifest = { asset: "t", parameters: {}, components: [{ id: "C_all" }], joints: [{ id: "J_length", neutral: 3, setting: { step: 1 } }, { id: "J_lid", neutral: 1, setting: { choices: [] } }] };
  return { posts, lid, rows: settingRows({ asset: { manifest }, holder, objects: new Map([["C_all", root]]), parts: [posts, lid] } as unknown as PlacedAsset, layout) };
}
const far = (m: THREE.Mesh) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.max.x; };

test("a longer row has more copies in the same mesh; what the setting does not touch keeps its shape", () => {
  const { posts, lid, rows } = model(), whole = lid.geometry; expect(rows.set({ J_length: 7 })).toEqual([posts]);
  expect(posts.geometry.attributes.position!.count).toBe(7 * 24); expect(posts.geometry.index!.count).toBe(7 * 36); expect(far(posts)).toBeCloseTo(6.1, 5); expect(lid.geometry).toBe(whole); expect(rows.set({ J_length: 7 })).toEqual([]);
});
test("back at the settings it was built with, the row is the one that was built", () => {
  const { posts, rows } = model(), was = [...posts.geometry.attributes.position!.array]; rows.set({ J_length: 1 }); expect(far(posts)).toBeCloseTo(.1, 5); rows.set({});
  const now = posts.geometry.attributes.position!.array; expect(now.length).toBe(was.length); was.forEach((v, i) => expect(now[i]!).toBeCloseTo(v, 5));
});
test("a part that is set away is empty, and comes back", () => { const { lid, rows } = model(); expect(rows.set({ J_lid: 0 })).toEqual([lid]); expect(lid.geometry.attributes.position!.count).toBe(0); rows.set({ J_lid: 1 }); expect(far(lid)).toBeCloseTo(.1, 5); });
