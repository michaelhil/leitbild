// When the picture of a driven machine is drawn coarser by itself, and what the page says about it (drive-pace.ts).
import { expect, test } from "bun:test";
import { byProcessor, Pace, paceLine, SIDES } from "./drive-pace.ts";

/** Drives for so many seconds on a computer that takes `cost(side)` milliseconds for a picture; says each side it was drawn at, in order. */
function drives(pace: Pace, cost: (side: number) => number, seconds: number) { const sides = [pace.side]; for (let t = 0; t < seconds * 1000;) { const gap = cost(pace.side); t += gap; pace.took(gap); if (pace.side !== sides.at(-1)) sides.push(pace.side); } return sides; }
/** Time that goes with the points, and time that does not, on a screen that shows a picture every so often. */
const points = (full: number, fixed = 0, screen = 1000 / 60) => (side: number) => Math.max(screen, fixed + full * side * side);

test("a quick computer keeps the full picture, on a screen of 200, 60 or 30 a second", () => { for (const screen of [5, 1000 / 60, 1000 / 30]) { const pace = new Pace(); expect(drives(pace, points(3, 0, screen), 120)).toEqual([1]); expect(pace.slow).toBe(false); } });
test("a slow one goes to a coarser picture in one step within three seconds, and stays there", () => { const pace = new Pace(); expect(drives(pace, points(150, 30), 5)).toEqual([1, .5]); expect(drives(pace, points(150, 30), 300)).toEqual([.5]); });
test("one picture a second is slow too, and not a page that nobody looks at", () => { const pace = new Pace(); expect(drives(pace, points(900, 100), 9)).toEqual([1, .5]); });
test("it goes no further than it takes", () => { expect(drives(new Pace(), points(45), 300)).toEqual([1, .8]); });
test("where the points are not what is slow it goes back to the full picture and leaves it", () => { const pace = new Pace(); expect(drives(pace, points(1, 90), 300)).toEqual([1, .5, 1]); expect(pace.slow).toBe(true); });
test("what was slow for a while is drawn finely again", () => { const pace = new Pace(); drives(pace, points(100), 10); expect(pace.side).toBe(.5); drives(pace, points(4), 60); expect(pace.side).toBe(1); expect(pace.slow).toBe(false); });
test("finer is tried once where it is too slow, and not over and over", () => {
  // quick at .8 and slow at 1: only trying can tell
  const cost = (side: number) => side === 1 ? 45 : 17, pace = new Pace(); expect(drives(pace, cost, 600)).toEqual([1, .8, 1, .8]);
});
test("a page nobody looked at, a pause and the first pictures say nothing", () => { const pace = new Pace(); for (let i = 0; i < 100; i++) expect(pace.took(5000)).toBe(false); for (let i = 0; i < 3; i++) pace.took(400); expect(pace.side).toBe(1); for (let i = 0; i < 400; i++) { pace.took(60); if (i % 10 === 9) pace.rest(); } expect(pace.side).toBe(1); });
test("switched off it is the full picture, however slow, and says that it is slow; switched on it begins anew", () => { const pace = new Pace(false); expect(drives(pace, points(180), 30)).toEqual([1]); expect(pace.slow).toBe(true); pace.let(true); expect(pace.slow).toBe(false); expect(drives(pace, points(180), 5)).toEqual([1, .5]); pace.let(false); expect(pace.side).toBe(1); });
test("steps get coarser, and a change is told once", () => { expect([...SIDES].sort((a, b) => b - a)).toEqual([...SIDES]); const pace = new Pace(); let told = 0; for (let i = 0; i < 40; i++) told += Number(pace.took(120)); expect(told).toBeGreaterThan(0); expect(told).toBeLessThan(4); });

test("a processor that draws is known by its name", () => {
  for (const name of ["ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)", "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)", "llvmpipe (LLVM 15.0.7, 256 bits)", "Apple Software Renderer"]) expect(byProcessor(name)).toBe(true);
  for (const name of ["ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 (0x00002684) Direct3D11 vs_5_0 ps_5_0, D3D11)", "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", "Adreno (TM) 740", "Mali-G78", "WebKit WebGL", ""]) expect(byProcessor(name)).toBe(false);
});
test("the page is silent where all is well, and always says what is done and how to undo it", () => {
  expect(paceLine({ card: true, on: true, side: 1, slow: false })).toBeUndefined(); expect(paceLine({ card: true, on: true, side: 1, slow: true })).toBeUndefined(); expect(paceLine({ card: true, on: false, side: 1, slow: false })).toBeUndefined();
  expect(paceLine({ card: true, on: true, side: .5, slow: false })?.button).toBe("Full picture"); expect(paceLine({ card: true, on: false, side: 1, slow: true })?.button).toBe("Make it quicker");
  for (const on of [true, false]) for (const side of [1, .5]) expect(paceLine({ card: false, on, side, slow: true })?.says).toContain("without the graphics card");
});
test("where a picture takes longer than the drive goes on in one, the page says that the drive falls behind", () => {
  const pace = new Pace(); drives(pace, points(30, 200), 20); expect(pace.late).toBe(true); drives(pace, points(10, 20), 20); expect(pace.late).toBe(false);
  for (const card of [true, false]) for (const on of [true, false]) { const at = { card, on, side: on ? .5 : 1, slow: true }; expect(paceLine({ ...at, late: true })?.says).toContain("slower than life"); expect(paceLine(at)?.says).not.toContain("slower than life"); }
});
