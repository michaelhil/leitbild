// A building that things stand in: an asset of the kind "building". It stands in a scene as any other thing, and the things in
// it stand beside it in the scene, each at its own height; neither names the other. What the building's own spec says by name:
//   D_storey_1, D_storey_2 …   a floor, at its height, with its label; numbered from the lowest up
//   C_storey_1, C_storey_2 …   what stands between that floor and the next one: the slab, the walls, the stairs
//   D_inside_low, D_inside_high   two corners of the box that its walls and roof close (the model may bring some ground round it)
//   C_roof                     what closes it at the top
//   C_…_front                  under each of these, the part that is taken off so that one sees in
//   D_near_low, D_near_high    if it has them: two corners of what one comes to see in it, by the label of the first; a close view of its own.
//                              Turned, the X of the first points to where one looks from
//   D_front                    where that front ends, its x axis pointing out of the building: what stands beyond it goes with it
// How far it is open is a choice of whoever looks, never an edit of the scene.
import type { AssetPlace, RoomPoint, RoomRelease } from "./room.ts";
import { outline } from "./room-geometry.ts";
import { compose, relative } from "@shared/components/place";

/** A floor of a building: its number (1 is the lowest), what people call it, and its height over the building's own floor anchor. */
export interface Storey { n: number; label: string; z: number }
/** Shut; cut open from bottom to top; or everything above one floor taken off. */
export type Opening = "closed" | "cut" | number;

const FLOOR_OF = /^D_storey_(\d+)$/, PART_OF = /^C_storey_(\d+)$/;
/** The floors a model states, from the lowest up. */
export function storeysOf(datums: readonly { id: string; label: string; origin: readonly number[] }[], anchor: readonly number[]): Storey[] {
  const out = datums.flatMap((d) => { const m = FLOOR_OF.exec(d.id); return m ? [{ n: Number(m[1]), label: d.label, z: d.origin[2]! - anchor[2]! }] : []; }).sort((a, b) => a.n - b.n);
  if (out.some((s, k) => s.n !== k + 1 || (k > 0 && s.z <= out[k - 1]!.z))) throw new Error("A building's floors are D_storey_1, D_storey_2 … from the lowest up, each higher than the one before");
  return out;
}
/** The parts of a building that are taken off while it is open so far. */
export function takenOff(members: readonly { id: string }[], opening: Opening): string[] {
  if (opening === "closed") return [];
  return members.map((m) => m.id).filter((id) => opening === "cut" ? /^C_.*_front$/.test(id) : id === "C_roof" || Number(PART_OF.exec(id)?.[1] ?? 0) > opening);
}
/** What a building's model says of itself, over its own floor anchor: its floors, the box it closes, where its front ends. */
export function buildingOf(datums: readonly { id: string; label: string; origin: readonly number[]; x_axis: readonly number[] }[], members: readonly { id: string }[], anchor: readonly number[]): Pick<RoomRelease, "storeys" | "inside" | "front" | "near"> {
  const at = (id: string) => { const d = datums.find((x) => x.id === id); if (!d) throw new Error("A building states " + id); return [0, 1, 2].map((k) => d.origin[k]! - anchor[k]!) as RoomPoint; };
  const cut = takenOff(members, "cut").length > 0, d = datums.find((x) => x.id === "D_front"), storeys = storeysOf(datums, anchor);
  if (!storeys.length || !members.some((m) => m.id === "C_roof") || cut !== !!d) throw new Error("A building has floors (D_storey_1 …) and a roof (C_roof), and D_front if some of it is taken off as its front");
  const near = datums.find((x) => x.id === "D_near_low");
  return { storeys, inside: { min: at("D_inside_low"), max: at("D_inside_high") }, ...(near && { near: { label: near.label, min: at("D_near_low"), max: at("D_near_high"), ...(near.x_axis[0]! < 0.9999 && { from: near.x_axis.slice(0, 3) as RoomPoint }) } }), ...(d && { front: { at: [d.origin[0]! - anchor[0]!, d.origin[1]! - anchor[1]!], out: [d.x_axis[0]!, d.x_axis[1]!] } }) };
}
/** From where one sees best into a building that is open so far, as a direction east, north and up: into the cut from a little to the
 *  side, onto a floor from high up. Near to what one comes to see, almost straight: a deep room's side wall would hide its far end;
 *  or from where the building says (X of a turned D_near_low), when what one comes to see hangs on a side wall. */
export function lookFrom({ asset, release }: Placed, opening: Opening, close = false): RoomPoint | undefined {
  if (opening === "closed") return undefined;
  if (close && release.near?.from) return relative({ pos: [0, 0, 0], turn: -asset.yaw }, { pos: release.near.from, turn: 0 }).pos as RoomPoint;
  const [x, y] = release.front?.out ?? [0, -1], cut = opening === "cut", [e, n] = relative({ pos: [0, 0, 0], turn: -asset.yaw - (close ? 11 : cut ? 32 : 24) }, { pos: [x, y, 0], turn: 0 }).pos;
  return [e, n, cut ? 0.36 : 1.5];
}
type Placed = { asset: Pick<AssetPlace, "id" | "x" | "y" | "z" | "yaw"> & Partial<Pick<AssetPlace, "pose">>; release: Pick<RoomRelease, "asset" | "joints" | "kind" | "footprint" | "height" | "low" | "storeys" | "inside" | "front" | "near"> };
/** The corners of what one comes to see in a building, in the scene. */
export function nearIn({ asset: b, release: { near } }: Placed): RoomPoint[] {
  if (!near) return [];
  const ends = [near.min, near.max];
  return ends.flatMap(([x]) => ends.flatMap(([, y]) => ends.map(([, , z]) => compose({ pos: [b.x, b.y, b.z ?? 0], turn: b.yaw }, { pos: [x, y, z] }).pos as RoomPoint)));
}
/** The buildings of a scene. */
export const buildings = <P extends Placed>(all: readonly P[]) => all.filter((p) => p.release.kind === "building");
/** A spot in a building's own metres. */
const within = ({ asset: b }: Placed, x: number, y: number, z: number) => relative({ pos: [b.x, b.y, b.z ?? 0], turn: b.yaw }, { pos: [x, y, z], turn: 0 }).pos;
/** The building a spot is in. */
export function buildingAt<P extends Placed>(all: readonly P[], x: number, y: number, z: number): P | undefined {
  return buildings(all).find((b) => { const p = within(b, x, y, z), { min, max } = b.release.inside!; return p.every((v, k) => v > min[k]! - 0.01 && v < max[k]!); });
}
/** More than this apart in height, two things stand on two floors, metres. */
const FLOORS_APART = 2;
export const sameHeight = (a: Pick<AssetPlace, "z">, b: Pick<AssetPlace, "z">) => Math.abs((a.z ?? 0) - (b.z ?? 0)) < FLOORS_APART;
/** Whether something that reaches down to the height z is seen in this building while it is open so far: nothing in a shut one, and
 *  below a floor that is taken off whatever begins below it. */
export function seenIn(building: Placed, z: number, opening: Opening): boolean {
  if (typeof opening !== "number") return opening === "cut";
  const next = building.release.storeys?.find((s) => s.n === opening + 1);
  return !next || z < (building.asset.z ?? 0) + next.z - 0.01;
}
/** The things of a scene that are not seen while its buildings are open so far, by id. */
export function unseen(all: readonly Placed[], opening: Opening): Set<string> {
  const out = new Set<string>();
  if (!buildings(all).length) return out;
  for (const { asset: a, release: r } of all) {
    if (r.kind === "building") continue;
    const { min, max } = outline(a, r), [x, y] = compose({ pos: [a.x, a.y, 0], turn: a.yaw }, { pos: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, 0] }).pos, z = (a.z ?? 0) - (r.low ?? 0);
    const b = buildingAt(all, x, y, z);
    // the cut takes what stands in front of it too: in the building, or on the ground its model brings
    if ((b && !seenIn(b, z, opening)) || (opening === "cut" && buildings(all).some((h) => {
      const f = h.release.front, [px, py] = within(h, a.x, a.y, 0), box = h.release.footprint;
      return !!f && (px - f.at[0]) * f.out[0] + (py - f.at[1]) * f.out[1] > 0 && px > box.min[0] && px < box.max[0] && py > box.min[1] && py < box.max[1];
    }))) out.add(a.id);
  }
  return out;
}
