// bun tools/component-pictures.ts [component] … [--all]
// The pictures of the component page's gallery: every component that has a model, alone and whole, as its own page first shows it, on no
// ground of its own. Two files each, committed: viewer/components/<component>.<shape>.webp, and <component>.shape.json, which says what it shows
// (generator/gallery-shape.ts). Without a name: those whose model has changed since, or that have none yet; --all: every one (after a change of
// the page's light). generator/component-cards.test.ts refuses a picture of an earlier model.
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { pictures } from "../generator/component-cards.ts";
import { changes, drawn, pictureOf, PICTURES, shapeFile, shapeOf } from "../generator/gallery-shape.ts";
import type { CardList, ComponentCard } from "../shared/component-card.ts";
import type { RoomRelease } from "../shared/room.ts";
import { hrefOf } from "../viewer/src/component-address.ts";
import { Browser } from "./render.ts";
import { serveRoom } from "./room-serve.ts";

const WIDE = 640, HIGH = 480, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The model as drawn, its solid part (not its shadow) in the middle and as large as every other's. */
const SHOT = `(async () => {
  const c = document.querySelector('.cp-canvas canvas'), w = c.width, h = c.height, all = new OffscreenCanvas(w, h).getContext('2d'); all.drawImage(c, 0, 0);
  const d = all.getImageData(0, 0, w, h).data; let l = w, r = 0, t = h, b = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 250) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (r <= l || b <= t) return ''; const k = Math.min(${WIDE} * .86 / (r - l), ${HIGH} * .84 / (b - t)), out = new OffscreenCanvas(${WIDE}, ${HIGH}).getContext('2d'); out.imageSmoothingQuality = 'high';
  out.drawImage(c, ${WIDE} / 2 - k * (l + r) / 2, ${HIGH} / 2 - k * (t + b) / 2, k * w, k * h);
  const bytes = new Uint8Array(await (await out.canvas.convertToBlob({ type: 'image/webp', quality: .86 })).arrayBuffer()); let s = ''; for (const x of bytes) s += String.fromCharCode(x); return btoa(s); })()`;

const args = process.argv.slice(2), all = args.includes("--all") && !!args.splice(args.indexOf("--all"), 1);
const temp = mkdtempSync(join(tmpdir(), "synergon-pictures-")), service = await serveRoom({ port: 0, dataDir: temp }), site = service.url.origin + "/components/", browser = await Browser.launch();
try {
  mkdirSync(PICTURES, { recursive: true });
  const list = (await (await fetch(site + "index.json")).json() as CardList).filter((c) => c.model), wrong = args.filter((a) => !list.some((c) => c.id === a)); if (wrong.length) throw new Error(`no model of ${wrong.join(", ")}. There are: ${list.map((c) => c.id).join(", ")}`);
  const cards = await Promise.all(list.map(async (c) => await (await fetch(site + c.id + ".json")).json() as ComponentCard)), had = pictures(); let made = 0;
  const { releases } = await (await fetch(service.url.origin + "/api/catalog")).json() as { releases: RoomRelease[] }, kept = new Set<string>();
  for (const c of cards) {
    const model = service.url.origin + releases.find((r) => r.id === c.release)!.modelUrl, now = shapeOf(new Uint8Array(await (await fetch(model)).arrayBuffer()), c.root), was = drawn(c.id), good = was && !changes(was, now).length;
    const shape = good ? was : now, file = pictureOf(c.id, shape), [path, text] = shapeFile(c.id, shape); kept.add(file).add(basename(path)); if (args.length ? !args.includes(c.id) : !all && good && had.includes(file)) continue;
    const p = await browser.page("about:blank"); await p.call("Emulation.setDeviceMetricsOverride", { width: 1360, height: 720, deviceScaleFactor: 2, mobile: false }); await p.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await p.call("Page.navigate", { url: site + hrefOf({ id: c.id, person: "no" }) }); await p.waitFor("document.querySelector('.cp-stage')?.dataset.state === 'ready'", "the model of " + c.id, 60_000);
    // from a little further away than the page stands, so that a shadow runs on to the edge of the picture
    await p.evaluate("(() => { const v = window.__components.view, eye = v.eye(); eye[5] *= 1.3; v.from(eye); })()");
    let shot = "", last = ""; for (let i = 0; i < 40 && (!shot || shot !== last); i++) { last = shot; shot = await p.evaluate(SHOT) as string; await sleep(120); } if (!shot || shot !== last) throw new Error(`${c.id}: the picture does not come to rest`);
    await Bun.write(join(PICTURES, file), Buffer.from(shot, "base64")); await Bun.write(path, text); await p.close(); made++; console.log(`${file}, ${Math.round(shot.length * .75 / 1024)} kB`);
  }
  // what shows an earlier model, or a component that is gone
  for (const f of readdirSync(PICTURES).filter((f) => /\.(webp|json)$/.test(f))) if (!kept.has(f) && (!args.length || args.includes(f.split(".")[0]!))) { rmSync(join(PICTURES, f)); console.log(`${f} removed`); }
  console.log(`component pictures: ${made} made, ${pictures().length} of ${cards.length} there`);
} catch (e) { console.error(String((e as Error).message)); process.exitCode = 1; } finally { await browser.close(); service.close(); rmSync(temp, { recursive: true, force: true }); }
process.exit();
