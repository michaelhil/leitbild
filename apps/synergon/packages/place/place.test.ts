// A shared place without a page or a socket: one who drives and one who looks on see the same ground, and a seat belongs to one.
import { expect, setDefaultTimeout, test } from "bun:test"; import { readFileSync } from "node:fs"; import { join } from "node:path";
import type { Scene } from "@shared/components"; import { ours } from "../../simulations/wheel-loading/table.ts"; import { ours as hauls } from "../../simulations/truck-hauling/table.ts";
import { unpack, type ToPage, type Whole } from "./messages.ts"; import { openPlace } from "./scene.ts"; import { Session } from "./session.ts";
setDefaultTimeout(60_000);
const PLACES = join(import.meta.dir, "../../worlds/norway/places"), json = (f: string) => JSON.parse(readFileSync(join(PLACES, f), "utf8"));
const begin = () => { const scene = json("halden-quarry.json") as Scene; return openPlace(scene, { ...json("halden-quarry-ground.json"), ...json("halden-quarry-heights.json") }, (is) => is === "tipper-truck" ? hauls : ours); };
/** A page that keeps what it is told, as the real one does. */
function page() { const said: ToPage[] = [], heights = new Map<string, Int32Array>(); let whole: Whole | undefined, behind = 0, last: ReturnType<typeof unpack>["head"] | undefined;
  return { said, heights, get whole() { return whole!; }, get last() { return last!; }, set behind(v: number) { behind = v; }, waits: () => behind, end: () => {}, say: (m: ToPage) => { said.push(m); }, send: (b: Uint8Array) => { const { head, rows } = unpack(b.slice().buffer as ArrayBuffer); last = head; if (head.whole) { whole = head; head.lies.forEach((l, k) => heights.set(l.id, rows[k * 2]!.slice())); } else head.lies.forEach((l, k) => { const at = heights.get(l.id)!, r = rows[k]!; for (let i = 0; i < r.length; i += 2) at[r[i]!] = r[i + 1]!; }); } }; }

test("one digs, the other sees the same heap, and nothing is lost", () => {
  const place = begin(), s = new Session(place), a = page(), b = page(), all = () => place.lies().filter((l) => !l.on).reduce((n, { field: f }) => n + f.heights.reduce((m, h, i) => m + h - (f.floor?.[i] ?? 0), 0), 0), before = all();
  s.join(a); s.hear(a, { sit: "loader", key: "a", name: "Anna" }); expect(a.said).toEqual([{ seat: "loader" }]); for (let i = 1; i <= 60 * 14; i++) { s.hear(a, { n: i, levers: { go: 1 } }); s.go(1 / 60); if (i === 541) s.join(b); if (i % 7 === 0) { const c = page(); s.join(c); s.leave(c); } }   // others come and go between two frames
  const load = (a.said.findLast((m) => "readings" in m) as { readings: Record<string, number> }).readings.load!; expect(load).toBeGreaterThan(1); expect(all()).toBeLessThan(before);
  for (const [id, h] of a.heights) { expect(h).toEqual(b.heights.get(id)!); expect(h).toEqual(place.lies().find((l) => l.id === id)!.field.heights); } expect(a.last).toEqual(b.last); expect(b.said).toEqual([]);   // and nobody else is told the load
  expect(JSON.stringify(b.last)).not.toContain('"load"');
});
test("one round fills the truck by half: into the heap, back in a bend, up to its side, tip", () => {
  const place = begin(), run = place.machines[0]!.run, truck = place.machines[1]!.run.place!(), is = () => run.read() as Record<string, number>, at = () => run.place!(), go = (levers: Record<string, number>) => { run.steer!(levers); for (let i = 0; i < 12; i++) place.step(); };
  const hold = (until: () => boolean, ahead: number, turn = () => 0) => { for (let i = 0; i < 200 && !until(); i++) go({ go: ahead, turn: turn() }); }, press = (id: string, ahead = 0) => { run.set({ [id]: "on" }); hold(() => run.settings[id] !== "on", ahead); }, stop = () => hold(() => Math.abs(is().speed!) < .2, 0);
  const across = () => Math.abs((truck.x - at().x) * Math.sin(truck.yaw) - (truck.y - at().y) * Math.cos(truck.yaw)), towards = () => { const s = at(), e = Math.atan2(truck.y - s.y, truck.x - s.x) - s.yaw - is().bend! * Math.PI / 360, a = Math.atan2(Math.sin(e), Math.cos(e)); return Math.abs(a) < .08 ? 0 : Math.sign(a); };
  press("return-to-dig"); let still = 0; hold(() => (still = is().load! > 1 && Math.abs(is().speed!) < .4 ? still + 1 : 0) > 3, 1); press("carry", 1); const { x, y } = at(), far = () => Math.hypot(at().x - x, at().y - y); hold(() => far() > 7, -1, () => far() > 1.5 ? -1 : 0); stop();
  press("raise-to-height"); hold(() => across() < 5.4, 1, towards); stop(); press("tip"); hold(() => across() > 8, -1); expect(is()["on-lorry"]!).toBeGreaterThan(6); expect(is().touches).toBe(0); expect(place.steps / 60).toBeLessThan(90);
});
test("a seat belongs to one, is kept for whoever comes back, and is free after ten seconds of silence", () => {
  const place = begin(), s = new Session(place), a = page(), b = page(), again = page(), sit = (p: ReturnType<typeof page>, key: string, name: string) => { s.hear(p, { sit: "loader", key, name }); return p.said.at(-1); }; s.join(a); s.join(b);
  sit(a, "a", "Anna"); expect(sit(b, "b", "Bo")).toEqual({ seat: null, why: "Anna drives it." }); s.leave(a); s.go(.1); s.join(again); expect(sit(again, "a", "Anna")).toEqual({ seat: "loader" });
  for (let i = 0; i < 90; i++) s.go(.1); expect(sit(b, "b", "Bo")).toMatchObject({ seat: null }); for (let i = 0; i < 12; i++) s.go(.1); expect(sit(b, "b", "Bo")).toEqual({ seat: "loader" }); expect(again.said.at(-1)).toEqual({ seat: null, why: "Bo drives it." });
  s.leave(b); for (let i = 0; i < 110; i++) s.go(.1); expect(JSON.stringify(again.last)).not.toContain("Bo");   // and whoever has gone is no longer named
});
test("who falls silent brakes; who falls behind gets the whole place", () => {
  const place = begin(), s = new Session(place), a = page(), speed = () => Math.abs(place.machines[0]!.run.read().speed as number); s.join(a); s.hear(a, { sit: "loader", key: "a", name: "Anna" }); for (let i = 1; i <= 90; i++) { s.hear(a, { n: i, levers: { go: -1 } }); s.go(1 / 60); } expect(speed()).toBeGreaterThan(2); for (let i = 0; i < 25; i++) s.go(.1); expect(speed()).toBeLessThan(.1);
  a.behind = 2e6; s.go(.1); a.behind = 0; const was = a.whole.step; s.go(.1); expect(a.whole.step).toBeGreaterThan(was);
});
test("two people: one drives the truck to another place in the pit and tips there, and both have its stone", () => {
  const place = begin(), s = new Session(place), a = page(), b = page(), truck = place.machines.find((m) => m.asset === "tipper-truck")!, body = place.lies().find((l) => l.on?.machine === truck.id)!, all = () => place.lies().reduce((n, { field: f }) => n + f.heights.reduce((m, h, i) => m + h - (f.floor?.[i] ?? 0), 0), 0); s.join(a); s.join(b);
  for (let i = 0; i < body.field.heights.length; i++) (body.field as unknown as { add(i: number, units: number): void }).add(i, 3e4); const before = all(); s.hear(a, { sit: "loader", key: "a", name: "Anna" }); s.hear(b, { sit: truck.id, key: "b", name: "Bo" }); expect(b.said[0]).toEqual({ seat: truck.id });
  let n = 0; const hold = (levers: Record<string, number>, seconds: number) => { for (let i = 0; i < seconds * 10; i++) { s.hear(b, { n: ++n, levers }); s.hear(a, { n, levers: {} }); s.go(.1); } }, says = () => (b.said.findLast((m) => "readings" in m) as { readings: Record<string, number> }).readings, from = truck.run.place!();
  hold({}, 3); expect(says().load!).toBeGreaterThan(6); hold({ go: 1 }, 2.5); hold({}, 3); const at = truck.run.place!(); expect(Math.hypot(at.x - from.x, at.y - from.y)).toBeGreaterThan(5); s.hear(b, { set: { tip: "on" } }); hold({}, 18); hold({ go: 1 }, 14); hold({}, 4); expect(says().load!).toBeLessThan(.5); expect(all()).toBe(before);
  for (const [id, h] of a.heights) { expect(h).toEqual(b.heights.get(id)!); expect(h).toEqual(place.lies().find((l) => l.id === id)!.field.heights); }
});
test("whoever only asks is told where the machines are on the earth, who drives and what they carry", () => {
  const place = begin(), s = new Session(place), a = page(); s.join(a); s.hear(a, { sit: "loader", key: "a", name: "Anna" }); const { machines } = s.outline(), l = machines.loader!, at = place.machines[0]!.run.place!(), { lon, lat } = place.earth;
  expect((l.at[0] - lon) * 111320 * Math.cos(lat * Math.PI / 180)).toBeCloseTo(at.x, 0); expect(Math.abs((l.at[1] - lat) * 111420 - at.y)).toBeLessThan(.5); expect(l.heading).toBeCloseTo(123, 0); expect(l.by).toBe("Anna"); expect(machines.truck!.by).toBeUndefined(); expect(l.readings.find((r) => r.id === "load")).toMatchObject({ unit: "t", value: 0 });
});
