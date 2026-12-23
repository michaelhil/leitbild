// How many quarries are open at once, and when one is forgotten.
import { expect, test } from "bun:test"; import { FULL, Sessions, STOPPED } from "./sessions.ts"; import type { Session } from "./session.ts";
const fake = () => ({ pages: 0, used: false, ended: false, go() {}, end() { this.ended = true; this.pages = 0; } }), at = (now: { ms: number }, made: ReturnType<typeof fake>[] = []) => new Sessions(async () => { const s = fake(); made.push(s); return s as unknown as Session; }, () => now.ms, () => now.ms);
/** Somebody comes to an address; somebody goes. */
const come = async (s: Sessions, address: string, sits = false) => { const one = await s.join(address) as unknown as ReturnType<typeof fake>; one.pages++; one.used ||= sits; return one; }, leave = (s: Sessions, one: ReturnType<typeof fake>) => { one.pages--; s.left(one as unknown as Session); };

test("whoever has the same address is in the same quarry; one in which nobody sat goes with its last visitor, another is kept for an hour", async () => {
  const now = { ms: 0 }, s = at(now), a = await come(s, "q/a"); expect(await come(s, "q/a")).toBe(a); expect(s.count).toBe(1); leave(s, a); expect(s.count).toBe(1); leave(s, a); expect(s.count).toBe(0);
  const b = await come(s, "q/b", true); leave(s, b); now.ms = 3500_000; expect(await come(s, "q/b")).toBe(b); leave(s, b); now.ms += 3700_000; expect(await come(s, "q/b")).not.toBe(b);
});
test("the fourth takes the room of the one that has been empty longest; where all are visited it is told so, and so is the ninth in one", async () => {
  const now = { ms: 0 }, s = at(now), all = []; for (let k = 0; k < 3; k++) all.push(await come(s, "q/" + k, true)); await expect(s.join("q/more")).rejects.toThrow(FULL);
  now.ms = 1; leave(s, all[2]!); now.ms = 2; leave(s, all[0]!); await come(s, "q/more"); expect(s.count).toBe(3); expect(await s.join("q/0") as unknown).toBe(all[0]!);
  for (let k = 0; k < 7; k++) await come(s, "q/1"); await expect(s.join("q/1")).rejects.toThrow(FULL);
});
test("one that fails, and one that works too long, is closed and says so; the others go on, and it can be opened again after half a minute", async () => {
  const now = { ms: 0 }, s = at(now), good = await come(s, "q/good", true), bad = await come(s, "q/bad", true), slow = await come(s, "q/slow", true), error = console.error; let went = 0; console.error = () => {};
  try {
    good.go = () => { went++; now.ms += 20; }; slow.go = () => { now.ms += 200; }; bad.go = () => { throw new Error("no"); };   // of 100 ms each time
    s.go(.1); expect([bad.ended, slow.ended]).toEqual([true, false]); for (let k = 0; k < 8; k++) s.go(.1); expect([slow.ended, good.ended, went]).toEqual([true, false, 9]);
  } finally { console.error = error; }
  await expect(s.join("q/slow")).rejects.toThrow(STOPPED); now.ms += 31_000; expect(await s.join("q/slow") as unknown).not.toBe(slow);
});
test("one that the computer holds up is not closed for it, one that works as long is", async () => {
  const s = new Sessions(async () => fake() as unknown as Session), held = await come(s, "q/held", true), stuck = await come(s, "q/stuck", true), error = console.error, own = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; }; console.error = () => {};
  try {
    held.go = () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1200); }; stuck.go = () => { const from = own(); while (own() - from < 1200); };   // when 100 ms are due
    s.go(.1); expect([held.ended, stuck.ended]).toEqual([false, true]);
  } finally { console.error = error; }
});
test("whoever only asks finds the open one, and opens none", async () => { const now = { ms: 0 }, s = at(now); expect(s.at("q/a")).toBeUndefined(); expect(s.count).toBe(0); const a = await come(s, "q/a"); expect(s.at("q/a") as unknown).toBe(a); });
test("nothing runs where nobody is", async () => { const now = { ms: 0 }, s = at(now), a = await come(s, "q/a", true); expect(s.go(.1)).toBe(true); leave(s, a); expect(s.go(.1)).toBe(false); });
