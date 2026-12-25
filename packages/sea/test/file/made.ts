// A small sea made by hand, for the tests of the form: a square island in a bay, with a lane either side of a separation line.
import { CELL, cellAt, cornerOf, noCell, cellBytes, rowsText, squeeze, type At, type Cell, type Edition, type Rows, type Run } from "../../src/file/index.ts";
import type { Read } from "../../src/file/index.ts";

export const KEY = cellAt([105_000_000, 594_000_000]), O = cornerOf(KEY);
/** A box as a ring, in steps from the cell's corner. */
export const box = (w: number, s: number, e: number, n: number): Run => [O[0] + w, O[1] + s, O[0] + e, O[1] + s, O[0] + e, O[1] + n, O[0] + w, O[1] + n];
export const at = (x: number, y: number): At => [O[0] + x, O[1] + y];
export function madeCell(): Cell {
  return { ...noCell(KEY), land: [box(0, 0, 100_000, CELL)], dries: [box(100_000, 0, 120_000, CELL)],
    // deep water with a hole, and the shallow bank that fills the hole
    depth: [{ least: 20, most: 50, rings: [box(120_000, 0, 900_000, CELL), box(400_000, 400_000, 500_000, 500_000)] }, { least: 0.5, most: 5, rings: [box(400_000, 400_000, 500_000, 500_000)] }],
    unsurveyed: [box(900_000, 0, CELL, 500_000)], danger: [box(420_000, 420_000, 440_000, 440_000)], fairway: [box(200_000, 0, 800_000, CELL)], quality: [{ zone: "A1", rings: [box(120_000, 0, 500_000, CELL)] }, { zone: "C", rings: [box(500_000, 0, 900_000, CELL)] }],
    shoals: [{ at: at(450_000, 450_000), depth: 0.1 }, { at: at(700_000, 700_000), depth: 12.5 }], islets: [{ at: at(300_000, 300_000) }] };
}
const levelGrid = (v: number) => ({ west: O[0], north: O[1] + CELL, dLon: 100_000, dLat: 50_000, rows: [[0, 0, v, v + 1, v + 2], [1, 1, v + 10, v + 11], [20, 0, v + 50]] });
export function madeRows(): Rows {
  const line = box(500_000, -CELL, 500_000, 2 * CELL).slice(0, 2).concat([O[0] + 500_000, O[1] + 2 * CELL]);   // the separation line, south to north
  return { says: { in: {}, stored: {}, leftOut: {}, notRead: [], notes: {} },
    marks: [{ at: at(150_000, 500_000), name: "Light with sectors", set: "light", kind: "FL", light: { says: "Oc WRG 6s", height: 12, range: { white: 8, red: 6, green: 6 }, sectors: [["green", 250, 265], ["white", 265, 275], ["red", 275, 290], ["white", 350, 10]] } },
      { at: at(160_000, 100_000), name: "Lantern", set: "light", kind: "LA", role: "port", light: { says: "Iso R 2s", colour: "red" } }, { at: at(600_000, 600_000), name: "Perch", set: "fixed", kind: "SG", role: "isolated danger", top: "Viser", pointer: 290, reflector: "green" }],
    racons: [], leading: [], pilot: [{ at: at(650_000, 900_000), name: "Boarding" }], fairways: [{ nr: 1000, name: "Main", kind: "main", lines: [line] }], recommended: [], routes: [],
    lanes: [{ scheme: "Made", rings: [box(500_000, -CELL, 650_000, 2 * CELL)], flow: [line] }, { scheme: "Made", rings: [box(350_000, -CELL, 500_000, 2 * CELL)], flow: [[...line.slice(2), ...line.slice(0, 2)]] }, { scheme: "Elsewhere", rings: [box(5 * CELL, 0, 6 * CELL, CELL)] }],
    separations: [], precaution: [], service: [{ name: "Service area", rule: "§ 6", rings: [box(-CELL, -CELL, 2 * CELL, 2 * CELL)] }], twoWay: [], anchorages: [],
    quays: [{ id: 1, at: at(110_000, 200_000), name: "West quay", ramps: 1, stop: "NSR:StopPlace:1" }, { id: 2, at: at(890_000, 200_000), name: "East quay" }], ramps: [{ id: 11, quay: 1, at: at(112_000, 200_000), to: "East quay" }],
    links: [{ id: 21, name: "West - East", quays: [1, 2], lines: [[...at(112_000, 200_000), ...at(890_000, 200_000)]] }], nn2000: levelGrid(60), mean: levelGrid(57) };
}
const hex = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b as unknown as ArrayBuffer))].map((v) => v.toString(16).padStart(2, "0")).join("");
/** An edition in memory: its three files, and a `read` over them. `change` may spoil it first. */
export async function madeEdition(change: (files: Record<string, Uint8Array>, edition: Edition) => void | Promise<void> = () => {}): Promise<{ read: Read; files: Record<string, Uint8Array> }> {
  const cell = await cellBytes(madeCell()), rows = await squeeze(rowsText(madeRows(), [[KEY, cell.length]]));
  const edition: Edition = { made: "2026-12-24T18:00:00.000Z", trial: true, form: 1, notice: { no: "Ikke for navigasjon.", en: "Not for navigation." }, licence: "made for a test", sources: [{ name: "made", publisher: "nobody", page: "", licence: "none", licenceLink: "", credit: "made by hand", day: "2026-12-24", changed: "nothing", record: "" }],
    files: { "sea.rows": { bytes: rows.length, sha256: await hex(rows) }, "sea.cells": { bytes: cell.length, sha256: await hex(cell) } } };
  const files: Record<string, Uint8Array> = { "sea.rows": rows, "sea.cells": cell }; await change(files, edition); files["edition.json"] = new TextEncoder().encode(JSON.stringify(edition));
  return { files, read: async (file, from, to) => { const b = files[file]; if (!b) throw new Error(`no file ${file}`); return from === undefined ? b : b.subarray(from, to); } };
}
