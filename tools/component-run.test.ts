// The component page's run panel (viewer/src/component-run.ts) with a simulation made here, in headless Chrome: a tank that fills, whose
// level lifts a float. What the page is asked to show is written down instead of drawn.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Browser, type Page } from "./render.ts";

const dir = mkdtempSync(join(tmpdir(), "synergon-run-")), entry = join(dir, "entry.ts"); let browser: Browser, page: Page;
writeFileSync(entry, `import { startRun } from ${JSON.stringify(join(import.meta.dir, "../viewer/src/component-run.ts"))};
const tank = { label: "Fill the tank", about: "", note: "", misses: [], needs: {}, settings: [{ id: "tap", label: "Tap", options: [{ id: "shut", label: "Shut" }, { id: "open", label: "Open" }] }],
  readings: [{ id: "level", label: "Level", unit: "mm", from: 0, to: 1000, digits: 0, joint: "J_float" }], starts: [{ id: "empty", label: "Empty" }, { id: "half", label: "Half full" }],
  begin(values, start) { let time = 0, level = start === "half" ? 500 : 0, settings = { tap: "open" }; return { get time() { return time; }, get settings() { return settings; }, cannot() {}, set(c) { settings = { ...settings, ...c }; }, go(s) { time += s; if (settings.tap === "open") level += s; }, read: () => ({ level }), notes: () => [{ t: 0, text: "Begun." }] }; } };
window.open = (shown = {}, more = {}) => {
  window.run?.stop(); const moves = window.moves = []; document.body.replaceChildren();
  const run = window.run = startRun({ simulation: { values: {}, own: [], joints: { J_float: { by: "level", times: .001, node: "C_float" } } } }, { ...tank, ...more }, shown, { row() {}, light() {}, mark() {}, note() {}, move: (joints, parts, angle) => moves.push({ ...joints, parts, angle }) });
  document.body.append(...run.head, ...run.body, ...run.bar);
};
window.press = (text) => [...document.querySelectorAll("button")].find((b) => b.textContent === text).click();`);
beforeAll(async () => {
  const made = await Bun.build({ entrypoints: [entry], target: "browser", format: "iife" }); if (!made.success) throw new Error(made.logs.join("\n"));
  browser = await Browser.launch(); page = await browser.page("data:text/html,<body>"); await page.evaluate(await made.outputs[0]!.text() + ";0");
}, 30_000);
afterAll(async () => { await browser?.close(); rmSync(dir, { recursive: true, force: true }); });
const level = (text: string) => Number(/Level\s*([\d,]+) mm/.exec(text)![1]!.replace(",", ""));

test("the joint stands where the reading says, in the joint's own unit, also while the run waits and at an earlier moment", async () => {
  const at = async (code: string) => page.evaluate(`(() => { ${code}; run.stand(); return { joint: moves.at(-1).J_float, text: document.querySelector('.cp-read').innerText }; })()`) as Promise<{ joint: number; text: string }>;
  expect(await at("open({ start: 'half', 'set.tap': 'shut' })")).toMatchObject({ joint: .5 });      // it waits
  await page.evaluate("open(); press('60×')"); await page.waitFor("moves.at(-1).J_float > .03", "the float to rise"); await page.evaluate("press('Pause')"); const now = await at("");
  expect(Math.abs(now.joint * 1000 - level(now.text))).toBeLessThanOrEqual(.5);
  const then = await at("document.querySelector('.cp-read').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' })); document.querySelector('.cp-read').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))");
  expect(then.joint).toBeLessThan(now.joint); expect(Math.abs(then.joint * 1000 - level(then.text))).toBeLessThanOrEqual(.5);
  expect(await page.evaluate("run.stop(); moves.at(-1)")).toEqual({ parts: [], angle: 0 });      // all as it was built
});
