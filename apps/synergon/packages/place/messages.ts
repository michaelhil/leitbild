// What a page and the program that runs a shared place say to each other. A page says short words as JSON. The program answers in the same way, and sends the picture's
// data as a head (JSON) with whole numbers after it: heights of the loose ground, as they are, so that every page has the same ground to the last grain.
import type { Place, Settings, World } from "../../shared/simulation.ts";
import type { Earth } from "@shared/components"; import type { Standing, Tables } from "./workplace.ts";

/** `key`: a page's own, kept while its tab lives: with it somebody who comes back has the seat again. `n`: a number that grows with every word of the levers. */
export type FromPage = { sit: string; key: string; name: string } | { leave: true } | { n: number; levers: Readonly<Record<string, number>> } | { set: Settings };
/** Said to one page alone. `seat`: what it sits in now, or why not. `readings`, `notes`: of the machine it sits in; nobody else is told these. */
export type ToPage = { seat: string | null; why?: string } | { readings: Readonly<Record<string, number>>; settings: Settings; note?: { text: string; grave?: 1 | 2 } };

export interface LiesHead { id: string; long: number; wide: number; cell: number; step: number; at: Place; on?: { machine: string; node: string } }
/** Where a machine is now. `shows`: the readings that move its model; `heard`: the last word of the levers that has been used; `by`: who sits in it. */
export interface Shown { at: Place; shows: Readonly<Record<string, number>>; heard: number; by?: string }
/** The whole place: to whoever joins, and to a page that fell behind. After it come, for each of `lies`, its heights and its floor. */
export interface Whole { whole: true; step: number; earth: Earth; machines: Readonly<Record<string, Shown & { asset: string; label: string; tables: Tables }>>; standing: readonly Standing[]; lies: readonly LiesHead[] }
/** What is new since the last frame. After it come, for each of `lies`, the squares that changed: which, how high, which, how high … */
export interface Frame { whole?: undefined; step: number; machines: Readonly<Record<string, Shown>>; lies: readonly { id: string; at: Place }[]; /** Stone on its way down. */ falls: World["falling"] }

/** The place in short, for a map or a list that asks for it now and then over HTTP, at the address the pages join: no ground, no picture. No machines while nobody has opened it. */
export interface Outline { machines: Readonly<Record<string, { label: string; /** Degrees east and north. */ at: readonly [number, number]; /** Degrees clockwise from north. */ heading: number; /** What the machine says of itself, each in its own unit. */ readings: readonly { id: string; label: string; unit: string; value: number }[]; by?: string }>> }

/** A head and rows of whole numbers as one message, and back. */
export function pack(head: object, rows: readonly Int32Array[]): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify({ head, rows: rows.map((r) => r.length) })), from = 4 + Math.ceil(text.length / 4) * 4, out = new Uint8Array(from + rows.reduce((n, r) => n + r.byteLength, 0));
  new DataView(out.buffer).setUint32(0, text.length, true); out.fill(32, 4, from); out.set(text, 4); let at = from; for (const r of rows) { out.set(new Uint8Array(r.buffer, r.byteOffset, r.byteLength), at); at += r.byteLength; } return out;
}
export function unpack(b: ArrayBuffer): { head: Whole | Frame; rows: Int32Array[] } {
  const long = new DataView(b).getUint32(0, true), { head, rows } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, long))) as { head: Whole | Frame; rows: number[] }; let at = 4 + Math.ceil(long / 4) * 4;
  return { head, rows: rows.map((n) => { const r = new Int32Array(b, at, n); at += n * 4; return r; }) };
}
