import { expect, test } from "bun:test";
import { buildingAt, buildingOf, lookFrom, nearIn, storeysOf, takenOff, unseen } from "./building.ts";
import type { AssetPlace, RoomRelease } from "./room.ts";

const box = (a: number, b: number) => ({ min: [-a, -b] as [number, number], max: [a, b] as [number, number] });
const house = { asset: { id: "house", x: 100, y: 0, yaw: 90 }, release: { asset: "house", joints: [], kind: "building" as const, footprint: box(12, 7), inside: { min: [-10, -5, -8] as [number, number, number], max: [10, 5, 20] as [number, number, number] }, storeys: [{ n: 1, label: "Pit", z: -8 }, { n: 2, label: "Ground floor", z: 0 }, { n: 3, label: "Hall", z: 6 }] } };
const thing = (id: string, x: number, y: number, z?: number, low?: number) => ({ asset: { id, x, y, ...(z !== undefined && { z }), yaw: 0 }, release: { asset: "thing", joints: [], kind: "equipment" as const, footprint: box(1, 1), height: 2, ...(low !== undefined && { low }) } });
const all = [house, thing("tank", 100, 0, -8), thing("pump", 101, 3), thing("fan", 99, -8, 6), thing("hanging", 100, 1, 6, 5), thing("van", 107, 0)];

test("a floor is a datum with a number, from the lowest up", () => {
  const d = (id: string, z: number) => ({ id, label: id, origin: [0, 0, z] });
  expect(storeysOf([d("D_storey_2", 4), d("D_floor", 1), d("D_storey_1", 1)], [0, 0, 1])).toEqual([{ n: 1, label: "D_storey_1", z: 0 }, { n: 2, label: "D_storey_2", z: 3 }]);
  expect(() => storeysOf([d("D_storey_1", 4), d("D_storey_2", 1)], [0, 0, 0])).toThrow();
  expect(() => storeysOf([d("D_storey_2", 4)], [0, 0, 0])).toThrow();
});
test("what is in a shut building is not seen, what stands beside it is", () => {
  expect([...unseen(all, "closed")]).toEqual(["tank", "pump", "fan", "hanging"]);
  expect([...unseen(all, "cut")]).toEqual([]);
});
test("above the floor looked at nothing is seen; what reaches down through it is", () => {
  expect([...unseen(all, 1)]).toEqual(["pump", "fan", "hanging"]);
  expect([...unseen(all, 2)]).toEqual(["fan"]);
  expect([...unseen(all, 3)]).toEqual([]);
});
test("what stands in the front that is cut away goes with it", () => {
  const d = (id: string, origin: number[]) => ({ id, label: id, origin, x_axis: [1, 0, 0] }), says = [d("D_storey_1", [0, 0, 1]), d("D_inside_low", [-2, -3, 1]), d("D_inside_high", [2, 3, 9])], parts = [{ id: "C_roof" }, { id: "C_roof_front" }];
  const { front, inside } = buildingOf([...says, d("D_front", [4, 0, 1])], parts, [0, 0, 1]);
  expect(front).toEqual({ at: [4, 0], out: [1, 0] });
  expect(inside).toEqual({ min: [-2, -3, 0], max: [2, 3, 8] });
  expect(() => buildingOf(says, parts, [0, 0, 1])).toThrow("D_front");
  const { near } = buildingOf([...says, d("D_front", [4, 0, 1]), d("D_near_low", [0, 0, 2]), d("D_near_high", [1, 2, 4])], parts, [0, 0, 1]);
  expect(near).toEqual({ label: "D_near_low", min: [0, 0, 1], max: [1, 2, 3] });
  const turned = { ...d("D_near_low", [0, 0, 2]), x_axis: [0.7, -0.7, 0.14] }; expect(buildingOf([...says, d("D_front", [4, 0, 1]), turned, d("D_near_high", [1, 2, 4])], parts, [0, 0, 1]).near!.from).toEqual([0.7, -0.7, 0.14]);
  const corners = nearIn({ ...house, release: { ...house.release, near } });   // turned by 90: its x is the scene's y, its y the scene's -x
  for (const [k, low, high] of [[0, 98, 100], [1, 0, 1], [2, 1, 3]] as const) { expect(Math.min(...corners.map((c) => c[k]))).toBeCloseTo(low); expect(Math.max(...corners.map((c) => c[k]))).toBeCloseTo(high); }
  expect(() => buildingOf([], parts, [0, 0, 1])).toThrow();
  const cut = [{ ...house, release: { ...house.release, front } }, thing("before", 100, 5), thing("behind", 100, 3), thing("on-the-ground", 94, 11), thing("in-the-street", 94, 13)];   // the house stands turned by 90: its x is the scene's y
  expect([...unseen(cut, "cut")]).toEqual(["before", "on-the-ground"]);
  expect([...unseen(cut, 3)]).toEqual([]);
});
test("a building stands turned and moved", () => {
  expect(buildingAt(all, 104, 9, 0)?.asset.id).toBe("house");
  expect(buildingAt(all, 109, 4, 0)).toBeUndefined();
  expect(buildingAt(all, 100, 0, 21)).toBeUndefined();
});
test("the roof and the floors above come off, or the front", () => {
  const parts = ["C_house", "C_storey_1", "C_storey_1_front", "C_storey_2", "C_storey_2_front", "C_roof", "C_roof_front", "C_crane", "D_storey_1"].map((id) => ({ id }));
  expect(takenOff(parts, "closed")).toEqual([]);
  expect(takenOff(parts, "cut")).toEqual(["C_storey_1_front", "C_storey_2_front", "C_roof_front"]);
  expect(takenOff(parts, 1)).toEqual(["C_storey_2", "C_roof"]);   // what is under them goes with them
});
test("one looks into the cut from the side that is taken off, however the building is turned, and onto a floor from high up", () => {
  const release = { front: { at: [0, 0], out: [0, 1] } } as unknown as RoomRelease, at = (yaw: number) => ({ asset: { id: "b", x: 0, y: 0, yaw } as unknown as AssetPlace, release });
  expect(lookFrom(at(0), "closed")).toBeUndefined();
  const [, n, up] = lookFrom(at(0), "cut")!; expect(n).toBeGreaterThan(0.7); expect(up).toBeLessThan(0.5);
  expect(Math.abs(lookFrom(at(0), "cut", true)![0])).toBeLessThan(0.2);   // near: a room twice as deep as wide shows its far wall
  expect(lookFrom(at(180), "cut")![1]).toBeLessThan(-0.7);
  const says = (yaw: number) => ({ asset: at(yaw).asset, release: { ...release, near: { label: "", min: [0, 0, 0], max: [1, 1, 1], from: [0.6, -0.8, 0.2] } } as unknown as RoomRelease });   // the building says from where
  expect(lookFrom(says(0), "cut", true)).toEqual([0.6, -0.8, 0.2]); expect(lookFrom(says(0), "cut")).toEqual(lookFrom(at(0), "cut"));
  for (const [k, x] of [0.8, 0.6, 0.2].entries()) expect(lookFrom(says(90), "cut", true)![k]).toBeCloseTo(x);
  expect(lookFrom(at(0), 3)![2]).toBeGreaterThan(1);
});
