// The apps of live screen content in server/live-apps.json: each item is a scene of the app, by its id, with its views,
// written there by hand and reviewed as a commit (Synergon's server never calls an app: server/no-outbound.test.ts).
//
//   bun run live-apps check [--site <Synergon origin>]
//
// check: the contract probe (wiki: 50-implementation/screen-protocol.md). Reads the other sites, changes nothing: each
// app's page answers 200 with a `frame-ancestors` that names Synergon's origin (--site; default: the origin of publicUrl
// in deploy.config.json).
// Run it by hand before a deploy and whenever a screen says *Not answering*. It exits 1 when a line fails, so a deploy
// script can call it; it is not part of `bun run check`, which must pass with every other site down.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./timeline.ts";
import { checkLiveApps } from "../server/live-apps.ts";
import { appPage, pagedViews, sampleSession, type LiveApps } from "../shared/room-content.ts";

export const FILE = join(ROOT, "server", "live-apps.json");

/** Whether a page's answer lets `site` frame it: "named" (its frame-ancestors lists the origin), "open" (no framing
 *  header at all) or the reason it does not. A frame-ancestors directive overrides X-Frame-Options, as in a browser. */
export function framing(headers: { get(name: string): string | null }, site: string): "named" | "open" | string {
  const policies = (headers.get("content-security-policy") ?? "").split(",").map(p => p.split(";").map(d => d.trim().split(/\s+/)).find(d => d[0]?.toLowerCase() === "frame-ancestors")).filter(d => !!d);
  if (!policies.length) { const x = headers.get("x-frame-options"); return x ? "X-Frame-Options: " + x : "open"; }
  const u = new URL(site), names = (src: string) => src === "*" || src === u.protocol || src === u.origin || (src.endsWith(":*") && src.slice(0, -2) === u.protocol + "//" + u.hostname);
  const bad = policies.find(d => !d.slice(1).some(names));
  return bad ? "frame-ancestors " + (bad.slice(1).join(" ") || "'none'") + " does not name " + u.origin : "named";
}

export interface ProbeLine { ok: boolean; what: string; detail: string }
/** The contract probe: one line per thing checked. `get` is fetch, or a test's stand-in. */
export async function probe(settings: LiveApps, site: string, get: (url: string) => Promise<Response> = url => fetch(url, { headers: { accept: "text/html,application/json" }, signal: AbortSignal.timeout(15_000) })): Promise<ProbeLine[]> {
  const lines: ProbeLine[] = [];
  const line = async (what: string, run: () => Promise<string>) => { try { lines.push({ ok: true, what, detail: await run() }); } catch (e) { lines.push({ ok: false, what, detail: e instanceof Error ? e.message : String(e) }); } };
  const page = async (url: string) => {
    const r = await get(url), how = framing(r.headers, site);
    if (r.status !== 200) throw new Error("HTTP " + r.status);
    if (how !== "named") throw new Error(how === "open" ? "no frame-ancestors: an app page names the sites that may frame it" : how);
    return "frame-ancestors names " + site;
  };
  for (const app of settings.apps) {
    const item = app.items.find(i => pagedViews(i).length) ?? app.items[0]!, view = pagedViews(item)[0] ?? item.views[0]!, address = appPage(app, item, view.id, sampleSession(item));
    await line(app.id + ": its page may be framed by Synergon", () => address.ok ? page(address.href) : Promise.reject(new Error(address.why)));
  }
  return lines;
}

if (import.meta.main) {
  const args = process.argv.slice(2), site = args.indexOf("--site") >= 0 ? args[args.indexOf("--site") + 1] : undefined;
  const [command] = args.filter((a, n) => a !== "--site" && args[n - 1] !== "--site");
  if (command === "check") {
    const config = join(ROOT, "deploy.config.json");
    let origin = "";
    try { origin = new URL(site ?? (existsSync(config) ? JSON.parse(readFileSync(config, "utf8")).publicUrl : "")).origin; } catch { /* said below */ }
    if (!origin) { console.error("live-apps check: give Synergon's origin with --site <origin> (no publicUrl in deploy.config.json)"); process.exit(2); }
    const lines = await probe(checkLiveApps(JSON.parse(readFileSync(FILE, "utf8")), true), origin);
    for (const l of lines) console.log((l.ok ? "ok    " : "FAIL  ") + l.what + ": " + l.detail);
    const failed = lines.filter(l => !l.ok).length;
    console.log("live-apps check for " + origin + ": " + (failed ? failed + " of " + lines.length + " failed" : "all " + lines.length + " passed"));
    process.exit(failed ? 1 : 0);
  }
  console.error("usage: bun run live-apps check [--site <Synergon origin>]"); process.exit(2);
}
