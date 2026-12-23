// A shared place without a page or a socket: one who drives and one who looks on see the same ground, and a seat belongs to one.
import { expect, setDefaultTimeout, test } from "bun:test"; import { readFileSync } from "node:fs"; import { join } from "node:path";
import type { Scene } from "@shared/components"; import type { Values } from "../../shared/simulation.ts"; import { ours } from "../../simulations/wheel-loading/table.ts";
import { unpack, type ToPage, type Whole } from "./messages.ts"; import { openPlace, groundOf } from "./scene.ts"; import { Session } from "./session.ts";
setDefaultTimeout(60_000);
const PLACES = join(import.meta.dir, "../../worlds/norway/places"), json = (f: string) => JSON.parse(readFileSync(join(PLACES, f), "utf8")), TRUCK = { long: 5.4, wide: 2.38, floor: 1.41, side: 1, ahead: 3 };
const begin = () => { const scene = json("halden-quarry.json") as Scene; return openPlace(scene, json(groundOf(scene)), (is) => (is === "tipper-truck" ? TRUCK : ours) as unknown as Values); };
/** A page that keeps what it is told, as the real one does. */
function page() { const said: ToPage[] = [], heights = new Map<string, Int32Array>(); let whole: Whole | undefined, behind = 0, last: ReturnType<typeof unpack>["head"] | undefined;
  return { said, heights, get whole() { return whole!; }, get last() { return last!; }, set behind(v: number) { behind = v; }, waits: () => behind, say: (m: ToPage) => { said.push(m); }, send: (b: Uint8Array) => { const { head, rows } = unpack(b.slice().buffer as ArrayBuffer); last = head; if (head.whole) { whole = head; head.lies.forEach((l, k) => heights.set(l.id, rows[k * 2]!.slice())); } else head.lies.forEach((l, k) => { const at = heights.get(l.id)!, r = rows[k]!; for (let i = 0; i < r.length; i += 2) at[r[i]!] = r[i + 1]!; }); } }; }

test("one digs, the other sees the same heap, and nothing is lost", () => {
  const place = begin(), s = new Session(place), a = page(), b = page(), all = () => place.lies().filter((l) => !l.on).reduce((n, { field: f }) => n + f.heights.reduce((m, h, i) => m + h - (f.floor?.[i] ?? 0), 0), 0), before = all();
  s.join(a); s.hear(a, { sit: "loader", key: "a", name: "Anna" }); expect(a.said).toEqual([{ seat: "loader" }]); for (let i = 1; i <= 60 * 14; i++) { s.hear(a, { n: i, levers: { go: 1 } }); s.go(1 / 60); if (i === 541) s.join(b); if (i % 7 === 0) { const c = page(); s.join(c); s.leave(c); } }   // others come and go between two frames
  const load = (a.said.findLast((m) => "readings" in m) as { readings: Record<string, number> }).readings.load!; expect(load).toBeGreaterThan(1); expect(all()).toBeLessThan(before);
  for (const [id, h] of a.heights) { expect(h).toEqual(b.heights.get(id)!); expect(h).toEqual(place.lies().find((l) => l.id === id)!.field.heights); } expect(a.last).toEqual(b.last); expect(b.said).toEqual([]);   // and nobody else is told the load
  expect(JSON.stringify(b.last)).not.toContain('"load"');
});
test("a seat belongs to one, is kept for whoever comes back, and is free after ten seconds of silence", () => {
  const place = begin(), s = new Session(place), a = page(), b = page(), again = page(), sit = (p: ReturnType<typeof page>, key: string, name: string) => { s.hear(p, { sit: "loader", key, name }); return p.said.at(-1); }; s.join(a); s.join(b);
  sit(a, "a", "Anna"); expect(sit(b, "b", "Bo")).toEqual({ seat: null, why: "Anna drives it." }); s.leave(a); s.go(.1); s.join(again); expect(sit(again, "a", "Anna")).toEqual({ seat: "loader" });
  for (let i = 0; i < 90; i++) s.go(.1); expect(sit(b, "b", "Bo")).toMatchObject({ seat: null }); for (let i = 0; i < 12; i++) s.go(.1); expect(sit(b, "b", "Bo")).toEqual({ seat: "loader" });
});
test("who falls silent brakes; who falls behind gets the whole place", () => {
  const place = begin(), s = new Session(place), a = page(), speed = () => Math.abs(place.machines[0]!.run.read().speed as number); s.join(a); s.hear(a, { sit: "loader", key: "a", name: "Anna" }); for (let i = 1; i <= 90; i++) { s.hear(a, { n: i, levers: { go: -1 } }); s.go(1 / 60); } expect(speed()).toBeGreaterThan(2); for (let i = 0; i < 25; i++) s.go(.1); expect(speed()).toBeLessThan(.1);
  a.behind = 2e6; s.go(.1); a.behind = 0; const was = a.whole.step; s.go(.1); expect(a.whole.step).toBeGreaterThan(was);
});
