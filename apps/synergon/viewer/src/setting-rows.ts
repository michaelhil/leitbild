// A model whose settings change how many pieces it has (simulations/layouts/, shared/copies.ts): its parts are set anew for another setting, in the same meshes, so
// that picking, cutting, fading and shadows go on as with any model.
import * as THREE from "three";
import { LAYOUTS } from "../../simulations/layouts/index.ts";
import { pieceOf, standing, undone, type Copies, type Layout, type Standing } from "../../shared/copies.ts";
import { matMul, type Mat4 } from "../../shared/math.ts";
import type { PlacedAsset } from "./room-assets-renderer.ts";

export const layoutOf = async (asset: string): Promise<Layout | undefined> => (await LAYOUTS[asset]?.load())?.layout;
/** Row by row, as the model's own frame has it. */
const plain = (m: THREE.Matrix4): Mat4 => m.clone().transpose().toArray() as Mat4;

export interface SettingRows { /** Sets every part for these settings; the meshes that are now other than they were. */ set(at: Readonly<Record<string, number>>): THREE.Mesh[]; dispose(): void }
/** `p` as it was built; `ids`: the joints that are its settings. */
export function settingRows(p: PlacedAsset, layout: Layout, ids: ReadonlySet<string>): SettingRows {
  const { manifest } = p.asset, size = (key: string) => { const r = manifest.parameters[key]; if (!r) throw new Error(`${manifest.asset}: its layout asks for "${key}", which is no parameter of it`); return r.value; };
  const settings = manifest.joints.filter((j) => ids.has(j.id)), built = Object.fromEntries(settings.map((j) => [j.id, j.neutral as number])), first = layout(built, size), root = manifest.components.find((c) => !c.parent)!.id;
  p.holder.updateMatrixWorld(true); const back = p.objects.get(root)!.matrixWorld.clone().invert();
  type Row = { mesh: THREE.Mesh; node: string; into: Mat4; whole: THREE.BufferGeometry; piece?: Standing; now: string; own?: THREE.BufferGeometry };
  const rows: Row[] = p.parts.flatMap((mesh) => { const node = String(mesh.userData.roomMember), places = first[node]; return places ? [{ mesh, node, into: undone(plain(back.clone().multiply(mesh.matrixWorld))), whole: mesh.geometry, now: JSON.stringify(places) }] : []; });
  const here = (r: Row, at: Copies) => at[r.node]!.map((m) => matMul(r.into, m));
  return {
    set(at) {
      const copies = layout({ ...built, ...Object.fromEntries(settings.flatMap((j) => at[j.id] === undefined ? [] : [[j.id, at[j.id]!]])) }, size), words = new Map(Object.entries(copies).map(([node, places]) => [node, JSON.stringify(places)]));
      return rows.filter((r) => {
        const now = words.get(r.node)!; if (now === r.now) return false; r.now = now;
        const w = r.whole, piece = r.piece ??= pieceOf({ positions: w.attributes.position!.array, normals: w.attributes.normal!.array, indices: w.index!.array }, here(r, first)), made = standing(piece, here(r, copies)), g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(made.positions, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(made.normals, 3)); g.setIndex(made.indices);
        r.own?.dispose(); r.mesh.geometry = r.own = g; return true;
      }).map((r) => r.mesh);
    },
    dispose() { for (const r of rows) r.own?.dispose(); },
  };
}
