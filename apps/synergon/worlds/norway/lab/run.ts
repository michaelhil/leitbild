// The lab's script client: one batch of window.lab commands (./lab.ts) against the lab's page in one headless, muted browser, results as JSON.
//   bun worlds/norway/lab/run.ts <batch> [--out <folder>] [--url <lab address>] [--map national|nine] [--heights public|kept] [--kept <folder>] [--size 1280x800] [--fresh]
// <batch> is a JSON file or a JSON text with a list of commands, each [name, ...arguments] as lab.log() gives them, or a script (.ts, .js) whose
// default export is given the lab and awaits its commands. Example, as a JSON file:
//   [["go", "Lillehammer", "drive"], ["keys", "KeyW", 4000], ["state"], ["picture", { "width": 800, "name": "lillehammer" }], ["errors"]]
// and as a script:
//   export default async (lab) => { await lab.go("Voss", "walk"); await lab.set("fog", 0.001); await lab.picture({ name: "haze" }); };
// It starts a lab server of its own on a free port (or uses the one at --url, such as the owner's), opens the page and waits for window.lab,
// runs the commands one after the other (a failed one is reported, and the rest still run), and prints
//   { lab, started, seconds, commands: [{ command, args, result | failed, seconds }], browser: [console errors the browser saw] } (with a server of its own also scenery: squares and pieces served as kept and newly kept, ./keep.ts, none with --fresh; with --heights kept too keptTiles: served, fetched).
// A picture's data address is written to --out as <number>-<name>.<jpg|png> and its path stands in its place. `rebuild` waits for the page
// to load again and come back to its spot. The browser never takes the screen; it reaches this Mac and, for the heights, the public height service only (none with --heights kept).
import { mkdirSync, writeFileSync } from "node:fs"; import { join, resolve } from "node:path";
import { Browser } from "../../../tools/render.ts"; import { flags } from "./flags.ts"; import { KEPT_HEIGHTS, PUBLIC_HEIGHTS } from "./paths.ts"; import { serveLab, type HeightsFrom } from "./serve.ts";

type Step = { command: string; args: unknown[]; result?: unknown; failed?: string; seconds: number };
const USAGE = "bun worlds/norway/lab/run.ts <commands.json | '[[\"go\",\"Voss\"]]' | script.ts> [--out <folder>] [--url <lab address>] [--map national|nine] [--heights public|kept] [--kept <folder>] [--size 1280x800] [--fresh]";
const { opt, has, rest } = flags(USAGE, { values: ["--out", "--url", "--map", "--heights", "--kept", "--size"], switches: ["--fresh"] }), batch = rest[0];
if (!batch || rest.length > 1) { console.error(`${batch ? "one batch, not " + rest.length : "no batch"}\n${USAGE}`); process.exit(2); }
const out = opt("--out") && resolve(opt("--out")!), [width, height] = (opt("--size") ?? "1280x800").split("x").map(Number) as [number, number], heights = (opt("--heights") ?? "public") as HeightsFrom;
if (heights !== "public" && heights !== "kept") throw new Error("--heights is public or kept");
const t0 = performance.now(), started = new Date().toISOString(), steps: Step[] = [];

// the server: the one asked for, or one of this run's own
const own = opt("--url") ? undefined : await serveLab({ port: 0, map: opt("--map") ?? "national", heights, kept: opt("--kept") ?? KEPT_HEIGHTS, fresh: has("--fresh") }), base = (opt("--url") ?? own!.url).replace(/\/$/, "");
// the browser reaches this Mac only (tools/chrome.ts); the public height service is let through for the page's heights, unless they are kept on this Mac
if (heights === "public") process.env.SYNERGON_CHROME_FLAGS = [process.env.SYNERGON_CHROME_FLAGS, `--proxy-bypass-list=${new URL(PUBLIC_HEIGHTS).host}`].filter(Boolean).join(" ");
const browser = await Browser.launch();
try {
  const p = await browser.page("about:blank"); await p.viewport(width, height); await p.call("Page.navigate", { url: base + "/" });
  await p.waitFor("!!window.lab", "window.lab in the lab's page (is this a lab server of this worktree, restarted since the lab's commands came?)", 120_000); await p.evaluate("lab.ready");
  let shots = 0;
  const run = async (command: string, a: unknown[]): Promise<unknown> => {
    const t = performance.now(), step: Step = { command, args: a, seconds: 0 }; steps.push(step);
    try {
      if (command === "rebuild") { const was = await p.evaluate("performance.timeOrigin"), r = await p.evaluate("lab.rebuild()"); await p.waitFor(`performance.timeOrigin !== ${was} && !!window.lab`, "the page loaded again", 120_000); step.result = { ...r, back: await p.evaluate("lab.ready") }; }
      else step.result = await p.evaluate(`lab[${JSON.stringify(command)}](...${JSON.stringify(a)})`);
      const r = step.result as { data?: string; type?: string } | undefined;
      if (r && typeof r.data === "string" && r.data.startsWith("data:image/")) { const name = String((a[0] as { name?: string } | undefined)?.name ?? "picture").replace(/[^\w-]+/g, "-"), file = `${String(++shots).padStart(2, "0")}-${name}.${r.type === "image/png" ? "png" : "jpg"}`; if (out) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, file), Buffer.from(r.data.slice(r.data.indexOf(",") + 1), "base64")); } step.result = { ...r, data: out ? join(out, file) : `(${r.data.length} characters; give --out to keep it)` }; }
    } catch (e) { step.failed = (e as Error).message.split("\n")[0]; }
    step.seconds = Math.round(performance.now() - t) / 1000; return step.result;
  };
  if (/\.(ts|js|mjs)$/.test(batch)) { const lab = new Proxy({}, { get: (_, name) => (...a: unknown[]) => run(String(name), a) }); await (await import(resolve(batch))).default(lab); }
  else { const list = (batch.trim().startsWith("[") ? JSON.parse(batch) : await Bun.file(batch).json()) as [string, ...unknown[]][]; for (const [name, ...a] of list) await run(name, a); }
  const report = { lab: base, started, seconds: Math.round(performance.now() - t0) / 1000, commands: steps, browser: p.errors, ...(own && heights === "kept" ? { keptTiles: own.kept } : {}), ...(own?.scenery ? { scenery: own.scenery } : {}) }, text = JSON.stringify(report, null, 2);
  if (out) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, "run.json"), text + "\n"); } console.log(text);
  await p.close(); if (steps.some((s) => s.failed)) process.exitCode = 1;
} finally { await browser.close().catch(() => {}); own?.close(); }
