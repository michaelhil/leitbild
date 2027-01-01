// What the page says of a session's time when it hears nothing: held against a clock and a session of the test's own, without a page and a server.
import { expect, test } from "bun:test";
import { AGAIN, ANSWERS, Listening, QUIET, SILENT, saidOf, type Hears, type OfTime } from "./hears.ts"; import type { Watch } from "./line.ts";

/** A session told to a page in steps of 50 ms. `line`: "open"; "dead", nothing comes through and nobody is told; or "broken", the page knows. */
function played() {
  let now = 0; const s = { time: 0, speed: 1, line: "open" as "open" | "dead" | "broken", asks: 0 }, listening = new Listening(() => {
    s.asks++; return s.line === "open" ? Promise.resolve<OfTime>({ speed: s.speed, time: s.time }) : new Promise<OfTime>(() => {}); }, () => now);
  const look = (): Watch["is"] => s.line === "broken" ? "broken" : "open"; listening.told(0);
  /** What the page said within so many seconds, each change with its second. */
  const after = async (seconds: number) => {
    const said: [number, Hears][] = [], from = now;
    for (; now - from < seconds * 1000;) {
      now += 50; const before = s.time; if (now % 250 === 0) s.time += s.speed / 4; if (s.line === "open" && s.time !== before) listening.told(s.time);
      listening.hears(look()); await Promise.resolve(); await Promise.resolve(); const is = listening.hears(look()); if (said.at(-1)?.[1] !== is) said.push([(now - from) / 1000, is]);
    }
    return said;
  };
  return { s, after, /** The line is there again: the first answer of the look is whole, with the time now. */ back() { s.line = "open"; listening.told(s.time); } };
}
const only = (said: [number, Hears][]) => said.map(([, is]) => is);

test("while the time runs nothing is asked; when it is stopped the page says so without a word of a lost line before it, and it goes with the first later time", async () => {
  const { s, after } = played(); expect(only(await after(20))).toEqual(["runs"]); expect(s.asks).toBe(0);
  s.speed = 0; const stopped = await after(90); expect(only(stopped)).toEqual(["runs", "stands"]); expect(stopped[1]![0]).toBeLessThanOrEqual(SILENT / 1000 + .1);
  // it goes on asking, a few times a minute, for a line can die while the time stands
  expect(s.asks).toBeGreaterThan(90 * 1000 / AGAIN - 3); expect(s.asks).toBeLessThan(90 * 1000 / AGAIN + 3);
  s.speed = 1; const runs = await after(5); expect(runs.at(-1)![1]).toBe("runs"); expect(runs.at(-1)![0]).toBeLessThanOrEqual(.3);
});

test("stops one soon after the other are each told at once: no wait since the last question", async () => {
  const { s, after } = played(); await after(3);
  for (let k = 0; k < 4; k++) { s.speed = 0; expect(only(await after(2))).toEqual(["runs", "stands"]); s.speed = 1; expect((await after(1)).at(-1)![1]).toBe("runs"); }
});

test("a line that is lost while the time runs is never a pause, whether the page is told of it or not", async () => {
  for (const line of ["dead", "broken"] as const) { const { s, after, back } = played(); await after(3); s.line = line; const lost = await after(40); expect(only(lost)).not.toContain("stands"); expect(lost.at(-1)![1]).toBe("no word"); back(); expect(only(await after(5))).toEqual(["runs"]); }
});

test("a line that is lost while the time stands: the pause is no longer said, also when the time then runs where the page cannot hear it", async () => {
  for (const line of ["dead", "broken"] as const) {
    const { s, after, back } = played(); await after(3); s.speed = 0; await after(10); s.line = line;
    const lost = await after(30); expect(lost.at(-1)![1]).toBe("no word"); expect(lost.length).toBeLessThanOrEqual(2);
    expect(lost.at(-1)![0]).toBeLessThanOrEqual(line === "broken" ? .05 : (AGAIN + ANSWERS) / 1000 + .1);
    s.speed = 1; expect(only(await after(20))).toEqual(["no word"]); back(); expect(only(await after(5))).toEqual(["runs"]);
  }
});

test("the line comes back and the time still stands: the pause is said again as soon as that is answered", async () => {
  const { s, after, back } = played(); await after(3); s.speed = 0; await after(10); s.line = "broken"; await after(30); back(); const again = await after(5); expect(again.at(-1)![1]).toBe("stands"); expect(again.at(-1)![0]).toBeLessThanOrEqual(.1);
});

test("an answer with a time the look has not told is no pause of this picture; an answer that comes after a later time counts for nothing", async () => {
  let now = 0, answer: (a: OfTime) => void = () => {}; const one = new Listening(() => new Promise((r) => { answer = r; }), () => now); one.told(10);
  now = SILENT + 1; expect(one.hears("open")).toBe("no word"); answer({ speed: 0, time: 40 }); await Promise.resolve(); expect(one.hears("open")).toBe("no word");
  now += AGAIN; one.hears("open"); one.told(11); answer({ speed: 0, time: 11 }); await Promise.resolve(); expect(one.hears("open")).toBe("runs");
  now += QUIET + 1; expect(one.hears("open")).toBe("runs"); now += SILENT; expect(one.hears("open")).toBe("no word");
});

test("what stands over the picture: the look's own word first, then what is known of the time", () => {
  expect(saidOf("runs", { is: "open" })).toBe(""); expect(saidOf("stands", { is: "open" })).toBe("The session is paused."); expect(saidOf("no word", { is: "open" })).toBe("No word from the session. The picture stands still.");
  expect(saidOf("no word", { is: "broken", why: "x" })).toBe("The way to the server of the sessions is lost; it is tried again.");
  expect(saidOf("no word", { is: "over", why: "You were let go from /train-1/cab: for 30 seconds nothing came from you." })).toBe("You were let go from /train-1/cab: for 30 seconds nothing came from you."); expect(saidOf("no word", { is: "over" })).toBe("The role is no longer yours.");
});
