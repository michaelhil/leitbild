// The ground of a session on this page, without a page and without a server: laid out from a place's file as the laws lay it, parts laid over it, the
// file as this site serves it under its checksum, and what components say in a sentence.
import { expect, test } from "bun:test"; import { createHash } from "node:crypto";
import type { Scene } from "@shared/components"; import { anchorAt, fromGrid, toGrid } from "../../../packages/ground/anchor.ts"; import { placeForEngine, placesWorkedIn } from "../../../packages/place/for-engine.ts"; import { openPlace } from "../../../packages/place/scene.ts"; import type { GroundFile } from "../../../packages/place/ground.ts"; import type { Values } from "../../../shared/simulation.ts";
import { nextOf } from "./along.ts"; import { fileOf, laidOut, layPart, type PlaceFile } from "./ground.ts"; import type { Held, Visuals } from "./line.ts"; import { Sayings } from "./sayings.ts";

const made = placeForEngine("halden-quarry")!, file = JSON.parse(made.text) as PlaceFile & { scene: Scene; ground: GroundFile; values: Record<string, Values> };

test("a place's file is served under the checksum of its text, and a session's ground names it so", () => {
  expect(placesWorkedIn()).toContain("halden-quarry"); expect(placeForEngine("nowhere")).toBeUndefined();
  expect(made.sha256).toBe(createHash("sha256").update(made.text).digest("hex")); expect(made.sha256).toMatch(/^[0-9a-f]{64}$/);
  expect(fileOf(`sha256:${made.sha256}`)).toBe(`session-grounds/${made.sha256}.json`);
  // anything that is no SHA-256 names no file of this site: no path is made of what a session says
  for (const not of ["", made.sha256, "sha256:../" + "a".repeat(61), `sha256:${made.sha256.toUpperCase()}`, `md5:${made.sha256}`]) expect(fileOf(not)).toBeUndefined();
});

test("the ground laid out from the file is the ground the laws open, to the unit: so it begins as the engine's began", () => {
  const lying = laidOut(file), laws = openPlace(file.scene, file.ground, (is) => file.values[is]!).lies().filter((l) => !l.on);
  expect(laws).toHaveLength(1); const { field, at } = laws[0]!;
  expect([lying.head.long, lying.head.wide, lying.head.cell, lying.head.step]).toEqual([field.long, field.wide, field.cell, field.step]);
  expect(lying.head.at).toEqual(at); expect(lying.heights).toEqual(field.heights as Int32Array); expect(lying.floor).toEqual(field.floor as Int32Array);
  // a heap of some thousand tonnes lies on it, and most of the ground is bare
  let units = 0, squares = 0; for (let i = 0; i < lying.heights.length; i++) { const deep = lying.heights[i]! - lying.floor[i]!; expect(deep).toBeGreaterThanOrEqual(0); units += deep; if (deep > 0) squares++; }
  const tonnes = units * lying.head.step * lying.head.cell ** 2 * (file.values["wheel-loader"]!.density as number) / 1000;
  expect(tonnes).toBeGreaterThan(2500); expect(tonnes).toBeLessThan(3500); expect(squares).toBeGreaterThan(20_000); expect(squares).toBeLessThan(lying.heights.length / 2);
});

test("a part told is laid over the ground from its square on, row by row; one that does not lie on it changes nothing", () => {
  const lying = laidOut(file), { long } = lying.head, before = lying.heights.slice(), depths = Array.from({ length: 256 }, (_, k) => k === 0 ? 0 : k === 17 ? 1.23456 : k === 255 ? .00001 : (before[(32 + Math.floor(k / 16)) * long + 48 + k % 16]! - lying.floor[(32 + Math.floor(k / 16)) * long + 48 + k % 16]!) * lying.head.step);
  expect(lying.fresh.size).toBe(0); expect(layPart(lying, 48, 32, depths)).toBe(true);
  const at = (column: number, row: number) => row * long + column, deep = (i: number) => lying.heights[i]! - lying.floor[i]!;
  expect(deep(at(48, 32))).toBe(0); expect(deep(at(49, 33))).toBe(123456); expect(deep(at(63, 47))).toBe(1);
  // only the squares that lie otherwise are drawn anew, and nothing beside the part is touched
  expect([...lying.fresh].every((i) => i % long >= 48 && i % long < 64 && Math.floor(i / long) >= 32 && Math.floor(i / long) < 48)).toBe(true); expect(lying.fresh.has(at(49, 33))).toBe(true);
  for (let i = 0; i < before.length; i++) if (!lying.fresh.has(i)) expect(lying.heights[i]).toBe(before[i]!);
  // told again as it lies, nothing is new
  lying.fresh.clear(); expect(layPart(lying, 48, 32, depths)).toBe(true); expect(lying.fresh.size).toBe(0);
  const now = lying.heights.slice();
  for (const [column, row, part] of [[-1, 0, depths], [0, 500, depths], [500, 0, depths], [0, 0, depths.slice(1)], [0, 0, depths.map((d, k) => k === 3 ? "deep" : d)]] as const) expect(layPart(lying, column, row, part)).toBe(false);
  expect(lying.heights).toEqual(now);
});

test("the corner of the ground on the earth is where a part of column 0 and row 0 says it is", () => {
  // the engine puts a part at its corner in degrees; the page finds its square from that: here the way there and back, at the far corner too
  const lying = laidOut(file), earth = file.scene.place!, anchor = anchorAt(earth.lon, earth.lat), { x, y } = lying.head.at, side = lying.head.long * lying.head.cell;
  for (const [px, py] of [[x, y], [x + side - 1.6, y + side - 1.6], [x + 19.2, y + 11.2]]) { const [e, n] = toGrid(anchor, px!, py!), [bx, by] = fromGrid(anchor, e, n); expect(Math.abs(bx - px!)).toBeLessThan(1e-4); expect(Math.abs(by - py!)).toBeLessThan(1e-4); }
});

test("what a component says in a sentence is shown when it changes: never what was said before the page looked, and under whose label it is", () => {
  const SAYS: Visuals = { "3d": { shows: { said: "came to" } } }, visuals = (of: string) => of === "task" || of === "work" ? SAYS : of === "late" ? undefined : null;
  const held = (said: Record<string, string>): Map<string, Held> => new Map<string, Held>([
    ["/loader", { name: "/loader", of: "machine", parameters: { label: "Loader" }, contains: ["/loader/stone-work"] }], ["/loader/stone-work", { name: "/loader/stone-work", of: "work", variables: { "came to": said.loader ?? "" }, contains: [] }],
    ["/truck", { name: "/truck", of: "machine", parameters: { label: "Truck" }, contains: ["/truck/stone-work"] }], ["/truck/stone-work", { name: "/truck/stone-work", of: "work", variables: { "came to": said.truck ?? "" }, contains: [] }],
    ["/task", { name: "/task", of: "task", parameters: { label: "Tipping place" }, variables: { "came to": said.task ?? "" }, contains: [] }]]);
  const s = new Sayings();
  // what stood there when the page first looked is not said
  expect(s.hear(held({ task: "The task runs." }), visuals, "/loader")).toEqual([]);
  const first = held({ task: "The task runs.", loader: "It dug 8.8 t." }); expect(s.hear(first, visuals, "/loader")).toEqual(["It dug 8.8 t."]); expect(s.hear(first, visuals, "/loader")).toEqual([]);
  expect(s.hear(held({ task: "The task is done.", loader: "It dug 8.8 t.", truck: "It emptied 12.0 t." }), visuals, "/loader")).toEqual(["Truck: It emptied 12.0 t.", "Tipping place: The task is done."]);
  // somebody who only looks on sits in nothing: every sentence comes under its label; one that is taken back is not said
  const on = new Sayings(); on.hear(held({}), visuals); expect(on.hear(held({ loader: "It dug 8.8 t." }), visuals)).toEqual(["Loader: It dug 8.8 t."]); expect(on.hear(held({}), visuals)).toEqual([]);
  on.clear(); expect(on.hear(held({ loader: "It dug 1.0 t." }), visuals)).toEqual([]);
});

test("a role that looks from above comes back up after the last component; one that does not goes round", () => {
  expect(nextOf(["/truck", "/loader"], undefined, true)).toBe("/loader"); expect(nextOf(["/truck", "/loader"], "/loader", true)).toBe("/truck");
  expect(nextOf(["/truck", "/loader"], "/truck", true)).toBeUndefined(); expect(nextOf(["/truck", "/loader"], "/truck")).toBe("/loader"); expect(nextOf([], undefined, true)).toBeUndefined();
});
