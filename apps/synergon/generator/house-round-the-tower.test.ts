// The auxiliary building of LD-01 round the tower of its containment: that the two do not run into each other, and that the control room is a room one can get out of.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { loadParams } from "./params.ts";

const numbers = (asset: string, groups: string[]) => loadParams(join(import.meta.dir, "..", "assets", asset, "params"), groups);
const house = numbers("auxiliary-building", ["house"]), tower = numbers("containment-building", ["tower", "inside"]);
type Four = [number, number, number, number];
const control = house.arr("control.rooms") as unknown as Four[], doors = house.arr("control.doors") as unknown as Four[], wall = house.num("control.wall");
const nearest = ([x0, x1, y0, y1]: Four, by: number) => Math.hypot(Math.max(x0 - by, 0, -(x1 + by)), Math.max(y0 - by, 0, -(y1 + by)));

test("the house keeps clear of the tower, and so does every room in it", () => {
  const r = tower.num("shield.radius"); expect(house.num("plan.tower")).toBeGreaterThan(r);
  for (const name of ["control.rooms", "steam.rooms", "power.rooms"]) for (const room of house.arr(name) as unknown as Four[]) expect(nearest(room, 0.2)).toBeGreaterThan(house.num("plan.tower"));
  for (const room of [house.arr("remote.room"), house.arr("pool.inner")] as unknown as Four[]) expect(nearest(room, 0.2)).toBeGreaterThan(house.num("plan.tower"));
});
test("no two of the control rooms overlap, and their floor is what the facts state", () => {
  for (const [i, a] of control.entries()) for (const b of control.slice(i + 1)) expect(Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1e-9 && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 1e-9).toBe(false);
  const area = control.reduce((sum, [x0, x1, y0, y1]) => sum + (x1 - x0) * (y1 - y0), 0); expect(Math.abs(area - 228)).toBeLessThan(15);
});
test("every door joins two rooms, is wide enough, and the main room has two ways out", () => {
  const beside = (d: Four) => control.flatMap(([x0, x1, y0, y1], i) => d[0] < x1 + wall + 1e-6 && d[1] > x0 - wall - 1e-6 && d[2] < y1 + wall + 1e-6 && d[3] > y0 - wall - 1e-6 ? [i] : []);
  for (const d of doors) { expect(beside(d).length).toBeGreaterThanOrEqual(2); expect(Math.max(d[1] - d[0], d[3] - d[2])).toBeGreaterThanOrEqual(0.95 - 1e-9); }
  expect(doors.filter((d) => beside(d).includes(0) && (beside(d).includes(2) || beside(d).includes(7))).length).toBeGreaterThanOrEqual(2);
});
test("the hall, the house and the tower stand side by side in the station, and the ground is open under all three", () => {
  const ground = numbers("outline-station-ground", ["ground"]), hall = ground.arr("ground.hall") as Four, [south, east, low, high, north] = ground.arr("ground.houses") as [number, number, number, number, number];
  expect(ground.num("ground.tower")).toBeGreaterThan(house.num("plan.tower")); expect(hall[2]).toBe(high);
  const [sx, , sy] = house.arr("plan.south") as Four, [nx, , , ny] = house.arr("plan.north") as Four; expect(south).toBeLessThanOrEqual(sx); expect(north).toBeLessThanOrEqual(nx); expect(low).toBeLessThan(sy);
  expect(east).toBeGreaterThan(house.arr("plan.east")[0]!); expect(high).toBeGreaterThan(ny);
});
