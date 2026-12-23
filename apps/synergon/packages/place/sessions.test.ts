// How many quarries are open at once, and when one is forgotten.
import { expect, test } from "bun:test"; import { FULL, Sessions } from "./sessions.ts"; import type { Session } from "./session.ts";
const fake = () => ({ pages: 0, used: false, go() {}, end() {} }), at = (now: { ms: number }, made: ReturnType<typeof fake>[] = []) => new Sessions(async () => { const s = fake(); made.push(s); return s as unknown as Session; }, () => now.ms);
/** Somebody comes to an address; somebody goes. */
const come = async (s: Sessions, address: string, sits = false) => { const one = await s.join(address) as unknown as ReturnType<typeof fake>; one.pages++; one.used ||= sits; return one; }, leave = (s: Sessions, one: ReturnType<typeof fake>) => { one.pages--; s.left(one as unknown as Session); };

test("whoever has the same address is in the same quarry; one in which nobody sat goes with its last visitor, another is kept for an hour", async () => {
  const now = { ms: 0 }, s = at(now), a = await come(s, "q/a"); expect(await come(s, "q/a")).toBe(a); expect(s.count).toBe(1); leave(s, a); expect(s.count).toBe(1); leave(s, a); expect(s.count).toBe(0);
  const b = await come(s, "q/b", true); leave(s, b); now.ms = 3500_000; expect(await come(s, "q/b")).toBe(b); leave(s, b); now.ms += 3700_000; expect(await come(s, "q/b")).not.toBe(b);
});
test("the eleventh takes the room of the one that has been empty longest; where all are visited it is told so, and so is the ninth in one", async () => {
  const now = { ms: 0 }, s = at(now), all = []; for (let k = 0; k < 10; k++) all.push(await come(s, "q/" + k, true)); await expect(s.join("q/more")).rejects.toThrow(FULL);
  now.ms = 1; leave(s, all[4]!); now.ms = 2; leave(s, all[2]!); await come(s, "q/more"); expect(s.count).toBe(10); expect(await s.join("q/2") as unknown).toBe(all[2]!);
  for (let k = 0; k < 7; k++) await come(s, "q/1"); await expect(s.join("q/1")).rejects.toThrow(FULL);
});
test("nothing runs where nobody is", async () => { const now = { ms: 0 }, s = at(now), a = await come(s, "q/a", true); expect(s.go(.1)).toBe(true); leave(s, a); expect(s.go(.1)).toBe(false); });
