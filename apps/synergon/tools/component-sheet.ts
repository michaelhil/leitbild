// bun tools/component-sheet.ts <component>[/<part>] … [--jobs] [--out <dir>]
// What a reader sees of components, side by side: each whole, cut open, taken apart and close up, photographed on the component page
// itself, in its own light, from its own addresses. One sheet a component, and one of them all (default work/renders/components/).
// The close view is of the part named after the component, with the rest faded, or else of its middle. With --jobs also a sheet a job, every
// step in order: a step whose part stands behind another is seen at once there (the part's `from` in the spec turns the camera). A job that is driven
// (it has a `begin`) opens its yard, and its steps have no addresses: one picture of the yard as it opens stands for them, and a line says so.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { CardList, ComponentCard } from "../shared/component-card.ts";
import { hrefOf, type At } from "../viewer/src/component-address.ts";
import { Browser } from "./render.ts";
import { serveRoom } from "./room-serve.ts";
import { ROOT } from "./timeline.ts";

const args = process.argv.slice(2), jobs = args.includes("--jobs") && !!args.splice(args.indexOf("--jobs"), 1), o = args.indexOf("--out"), out = resolve(o >= 0 ? args.splice(o, 2)[1]! : join(ROOT, "work", "renders", "components"));
const temp = mkdtempSync(join(tmpdir(), "synergon-sheet-")), service = await serveRoom({ port: 0, dataDir: temp }), site = service.url.origin + "/components/", browser = await Browser.launch();
type Tile = { src: string; label: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The page at an address, once it is ready, its person has come and two pictures running are the same; the model alone. Where the page shows a yard
 *  instead (a job that is driven), there is no view of the model alone and its canvas is hidden: the yard is the picture, with the line over it. */
async function picture(at: At, file: string): Promise<number[]> {
  const p = await browser.page("about:blank"); await p.viewport(1320, 900);
  await p.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await p.call("Page.navigate", { url: site + hrefOf(at) });
  await p.waitFor("document.querySelector('.cp-stage')?.dataset.state === 'ready' && (!window.__components.view?.asked || window.__components.view.someone?.object()?.visible)", "the page at " + hrefOf(at), 60_000);
  const { x, y, width, height } = await p.evaluate("(() => { const yard = document.querySelector('.cp-stage > .dr'); if (!yard) document.head.append(Object.assign(document.createElement('style'), { textContent: 'body * { visibility: hidden } .cp-stage, .cp-canvas, .cp-canvas * { visibility: visible }' })); return (yard ?? document.querySelector('.cp-canvas')).getBoundingClientRect().toJSON(); })()");
  const shot = async () => (await p.call("Page.captureScreenshot", { format: "png", clip: { x, y, width, height, scale: 1 } })).data as string;
  let now = await shot(); for (let last = "", i = 0; now !== last && i < 40; i++) { await sleep(100); last = now; now = await shot(); }
  await Bun.write(file, Buffer.from(now, "base64")); const eye = await p.evaluate("window.__components.view?.eye() ?? []") as number[]; await p.close(); return eye;
}
async function sheet(file: string, title: string, tileWidth: number, tiles: Tile[]) {
  const p = await browser.page(pathToFileURL(join(import.meta.dir, "pages", "sheet.html")) + "#" + encodeURIComponent(JSON.stringify({ title, cols: 4, tileWidth, tiles }))); await p.waitFor("window.sheetReady", "the sheet page");
  const [w, h] = await p.evaluate("window.sheetSize") as [number, number]; await p.viewport(w, h); await sleep(30); await p.screenshot(file); await p.close(); console.log(relative(ROOT, file));
}
try {
  const list = await (await fetch(site + "index.json")).json() as CardList, all: Tile[] = [];
  const wrong = args.filter((a) => !list.some((c) => c.model && c.id === a.split("/")[0])); if (!args.length || wrong.length) throw new Error(`${wrong.length ? "no model of " + wrong.join(", ") + "." : "Which components?"} There are: ${list.filter((c) => c.model).map((c) => c.id).join(", ")}`);
  for (const a of args) {
    const own = a.replaceAll("/", "-"), [id, ...rest] = a.split("/"), part = rest.join("/") || undefined, card = await (await fetch(site + id + ".json")).json() as ComponentCard, tiles: Tile[] = [];
    if (part && !card.parts.some((p) => p.id === part)) throw new Error(`${id} has no part ${part}. It has: ${card.parts.map((p) => p.id).join(", ")}`);
    const take = async (name: string, at: At) => { const file = join(out, "tiles", `${own}-${name.replace(" ", "-")}.png`), eye = await picture({ id, ...at }, file); tiles.push({ src: String(pathToFileURL(file)), label: name }); return eye; };
    const [round, up, , , , wide] = await take("whole", {});
    await take("cut open", { cut: "-y" });
    if (card.ways) await take("taken apart", { apart: "all" });
    await take("close up", part ? { part } : { view: [round!.toFixed(1), up!.toFixed(1), .5, .5, .5, (wide! / 3).toFixed(4)].join() });
    await sheet(join(out, own + ".png"), card.label, 600, tiles);
    if (jobs) for (const job of card.jobs ?? []) {
      const steps: Tile[] = [], tile = (name: string) => join(out, "tiles", `${id}-${job.id}-${name}.png`);
      if (job.begin) { await picture({ id, job: job.id }, tile("begin")); steps.push({ src: String(pathToFileURL(tile("begin"))), label: `As it opens. ${job.about}` }); console.log(`${id}, "${job.label}": it is driven in its yard, where a step has no address of its own; one picture of the yard as it opens stands for its ${job.steps.length} steps`); }
      else for (const [i, s] of job.steps.entries()) { const file = tile(s.id); await picture({ id, job: job.id, step: s.id }, file); steps.push({ src: String(pathToFileURL(file)), label: `${i + 1}. ${s.do}` }); }
      await sheet(join(out, `${id}-${job.id}.png`), `${card.label}: ${job.label}`, 450, steps);
    }
    all.push(...tiles.map((t) => ({ ...t, label: `${card.label}, ${t.label}` })), ...Array.from({ length: 4 - tiles.length }, () => ({ src: "", label: "" })));
  }
  if (args.length > 1) await sheet(join(out, "all.png"), "", 450, all);
} catch (e) { console.error(String((e as Error).message)); process.exitCode = 1; } finally { await browser.close(); service.close(); rmSync(temp, { recursive: true, force: true }); }
process.exit();
