// bun run check                     first, on the clean commit to release: the one whole check, which builds dist/ and leaves the receipt
// bun run deploy [--dry-run] [--allow-lint] [--no-images] [--force-check "<name>,<name>"]
// bun run deploy --prepared          upload, switch and check without the preflight of (a) and (b), after a `--dry-run` of the
//                                    same commit (two steps, so that the deploy key is needed only for the network part;
//                                    security review S9). It asks for the same receipt.
// bun run deploy --page [--dry-run]  the Norway page (worlds/norway/) of this commit by itself, after `bun run check --worlds`: see below
//   --config <file>  another settings file (default deploy.config.json), for a test server
//   --allow-lint     release although the wiki lint or the wiki site's links fail. A wiki lint error stops `bun run check` at its
//                    first row, so this needs a receipt of `bun run check --run-on` (every row run), with the wiki lint as its failure
//   --force-check "<name>,<name>"  release although these checks failed: exactly the failed ones, as the refusal prints them
//                    (with --prepared too). Written into the receipt and the timeline. Nothing else gets past a failed check.
//
// Publishes the viewer, the model and the wiki (the folder dist/ that `bun run dist` assembles) to a plain static web
// server over SSH. Every deployment is a new, complete release folder; the live site is a symlink that is switched to the
// new folder in one atomic step, checked over HTTPS, and switched back if the check fails. Settings: deploy.config.json.
//
//   (a) refuse unless: `bun run wiki lint` passes (or --allow-lint); the git working tree has no uncommitted change (a
//       release ships a commit; a folder that is not a git repository yet counts as uncommitted)
//   (b) bun run build; bun run render --set wiki (skipped with --no-images, and on Windows, which draws them a little differently); bun run wiki index. If these steps changed a
//       committed file (regenerated images, the index), stop: the site would not match the commit. The deploy runs NO check
//       of its own (until 19 December 2026 it ran a whole `bun run check` here, about 37 minutes, even when the same files had
//       just passed one). It ships against the receipt of the whole `bun run check` that ran on this commit (work/check-
//       receipts/, tools/gate.ts receiptRefusal): a clean working tree; the receipt's files exactly the commit's tree,
//       unchanged to the end of the run; every row run and passed (or the failed ones named with --force-check after a
//       --run-on run); dist/ byte for byte the one that run built and tested, built from this clean commit; the same Bun and
//       Chrome; and every link and image of the wiki site in that dist/ must resolve (or --allow-lint).
//       --prepared asks for the same receipt, the site check included.
//   (c) ssh <host> mkdir -p <remoteRoot>/releases; rsync -az --delete dist/ to <remoteRoot>/releases/<UTC time>-<revision>/
//   (d) ln -sfn <release> <remoteRoot>/current.tmp && mv -T <remoteRoot>/current.tmp <remoteRoot>/current
//   (e) over HTTPS: <publicUrl> is 200 and HTML (https://synergon.mightwork.ai/); <publicUrl>version.json equals
//       dist/version.json; the GLB under <publicUrl>asset/ has the local size and SHA-256; <publicUrl>wiki/ and two wiki
//       pages are 200;
//       <publicUrl>server/server.js does not answer 200 (the server's code is in the release but never served); and for
//       a release with a server (version.json has a `server` entry) <publicUrl>api/health reports the deployed revision
//       within 20 s, polled every second (any 404 or other answer after 20 s fails and switches back), then, read only,
//       the scene API: the health's format and its example, that scene's record (answered to any origin) and meta, api/catalog (the editions pinned in version.json), api/commands, llms.txt and the homepage's
//       release-entry (sceneChecks; a release from before the scene API, returned to, is checked by its health). Before the
//       switch, a release with a server first asks <publicUrl>api/health: a 404 means the web server has no route for
//       the API, hence no 404 rule for server/ either, and the deploy stops before the upload (run setup-server.sh
//       --apply on the host first). On any failure the symlink goes back to the previous release, that is checked again, and the command
//       exits non-zero; unless the failed release may have written data that the previous one cannot read (version.json
//       writes, switchBackRefusal): then it stays live, and the command says so and what to do. The previous release's
//       version.json is read before the switch, so that this is said before anything changes. After a successful check every
//       other release folder is deleted: only the live release stays on the server (the owner, 2026-12-02). To go back, deploy
//       the older commit again (a whole `bun run check` of it, then the deploy).
//   (f) prints a summary and writes dist/deploy-receipt.json.
//
//   --dry-run    do every local step for real, then print the exact remote commands and HTTPS checks without running them
//
// The Norway page by itself (--page). What ships is the live release's own dist/, with only worlds/norway/ exchanged for the page built from
// this commit, and version.json naming that commit too (`page`). After every whole release its dist/ is kept on this Mac for that (keptDist).
//   - refused unless: the working tree is clean; the last `bun run check --worlds` of exactly this commit's files passed; the kept dist/ is
//     byte for byte the one whose whole check passed (its digest, from the receipt of that check); and the page check passes in the very folder
//     that ships, with that folder's own server, vehicle and files (worlds/norway/check-page.ts --dist).
//   - refused, before the upload, unless the kept dist/ is the live release: the live version.json, but for `page`, is the kept one.
//   - then (c) to (f) as for any release, the way back too.
// No release, whole or page, replaces a live page whose commit it lacks (replaceRefusal): the page would silently go back.
//
// What this script expects of the server; it never reads or changes web-server configuration:
//   - `host` is an SSH alias (~/.ssh/config) that logs in without a password prompt and may write under remoteRoot;
//     the server has rsync and GNU coreutils (mv -T).
//   - a static file server serves the directory <remoteRoot>/current (following the symlink, resolved per request) at
//     the URL path of publicUrl (the root /; a sub-path works too), serves index.html for a folder and redirects a
//     folder without its trailing slash (and, under a sub-path, the sub-path without its slash). Recommended: the header
//     X-Robots-Tag: noindex.
//   - for a release with a server: <publicUrl>server/* answers 404 and <publicUrl>api/* goes to the Synergon server
//     (the path is not changed); the service restarts from the new release by itself after the switch.
//     The site block for Caddy is deploy/synergon.caddy; the host is set up by deploy/setup-server.sh.
// Server layout:
//   <remoteRoot>/releases/<YYYYMMDDTHHMMSSZ>-<revision>/   one folder per deployment, never changed after upload
//   <remoteRoot>/current -> <remoteRoot>/releases/<…>      what the web server shows
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { ROOT, timeline } from "./timeline.ts";
import { privateCopies } from "./dist.ts";
import { mainCheckout, sourceTree, uncommitted } from "./source.ts";
import { modelsLine } from "./live-models.ts";
import { sourceRevision, type Version } from "./version.ts";
import { checkSite, lintWiki, formatFinding } from "./wiki.ts";
import { liveRevision, walksSaid } from "./walked.ts";
import { distDigest, failedChecks, receiptRefusal, RECEIPTS, receiptsFor, versions, type CheckReceipt } from "./gate.ts";
import { findChrome } from "./render.ts";
import { quote as q, unix, WINDOWS } from "./unix.ts";
import { SCENE } from "@shared/components/scene";
import { frameSrcMeta } from "../server/live-apps.ts";
import { buildNorway, PAGE } from "../worlds/norway/release.ts";

interface Config { host: string; remoteRoot: string; publicUrl: string }
interface Check { what: string; url: string; ok: boolean; detail: string; required: boolean }
interface Step { step: string; seconds: number; ok: boolean; note?: string }

const args = process.argv.slice(2), flag = (n: string) => args.includes(n);
const dryRun = flag("--dry-run"), allowLint = flag("--allow-lint"), noImages = flag("--no-images"), prepared = flag("--prepared"), page = flag("--page");
const known = page ? ["--page", "--dry-run", "--config"] : ["--dry-run", "--allow-lint", "--no-images", "--config", "--prepared", "--force-check", "--page"];
const configArg = args.includes("--config") ? args[args.indexOf("--config") + 1] : undefined;
const forcedArg = args.includes("--force-check") ? args[args.indexOf("--force-check") + 1] ?? "" : undefined, forced = (forcedArg ?? "").split(",").map((s) => s.trim()).filter(Boolean);
/** The distribution to publish (another one only in tools/deploy-tests/); a page release is put together in a folder of its own. */
const DIST = process.env.SYNERGON_DIST_TEST_DIR || join(ROOT, ...(page ? ["work", "page-dist"] : ["dist"]));
const RELEASE_NAME = /^\d{8}T\d{6}Z-[A-Za-z0-9._+-]+$/;
/** All commands and the upload share one login, kept open until it has been idle for a minute: about ten logins within seconds
 *  look like an attack, and on 2026-12-13 the server's SSH port stopped answering in the middle of a deploy. */
const SSH_OPTS = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=20", ...(WINDOWS ? [] : ["-o", "ControlMaster=auto", "-o", "ControlPath=~/.ssh/synergon-%C", "-o", "ControlPersist=60"])];
/** Windows' ssh cannot share a login, so there every command is one of its own: they start this far apart.
 *  At 8 s the server cut the fifth login of 2026-12-22 and then answered this address no more; at one a minute a release takes about ten minutes. */
const APART_MS = WINDOWS && !process.env.SYNERGON_UNIX_TEST_DIR ? 60_000 : 0;
let lastLogin = -Infinity;
function login(atOnce = false) { const wait = atOnce ? 0 : lastLogin + APART_MS - performance.now(); if (wait > 0) Bun.sleepSync(wait); lastLogin = performance.now(); }
const t0 = performance.now(), steps: Step[] = [];
const secs = (from: number) => (performance.now() - from) / 1000;
const say = (s = "") => console.log(s);
const heading = (s: string) => say(`\n── ${s}`);
function stop(message: string, code = 1): never { console.error(`\ndeploy: ${message}`); timeline("deploy failed", secs(t0), message.split("\n")[0]); process.exit(code); }

if (import.meta.main && forcedArg !== undefined && (!forced.length || forcedArg.startsWith("--"))) stop('--force-check needs the names of the failed checks, for example --force-check "live screen content"', 2);
if (import.meta.main) for (const a of args.filter((x) => x !== configArg && x !== forcedArg)) if (!known.includes(a)) stop(`unknown option ${a}${page ? " with --page" : ""} (known: ${known.join(", ")})`, 2);

// ------------------------------------------------------------------------------------------------ configuration
export function loadConfig(): Config {
  const file = configArg ? resolve(ROOT, configArg) : join(ROOT, "deploy.config.json");
  if (!existsSync(file)) stop(`${configArg ?? "deploy.config.json"} is missing (host, remoteRoot, publicUrl)`);
  const c = JSON.parse(readFileSync(file, "utf8"));
  const bad: string[] = [];
  if (typeof c.host !== "string" || !/^[A-Za-z0-9._@-]+$/.test(c.host)) bad.push("host must be an SSH alias or user@host without spaces");
  if (typeof c.remoteRoot !== "string" || !/^\/[A-Za-z0-9._/-]+[A-Za-z0-9._-]$/.test(c.remoteRoot) || c.remoteRoot.split("/").filter(Boolean).length < 2 || c.remoteRoot.includes("..")) bad.push("remoteRoot must be an absolute folder at least two levels deep, such as /srv/synergon");
  if (typeof c.publicUrl !== "string" || !/^(https:\/\/[^/]+|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)\/(.+\/)?$/.test(c.publicUrl)) bad.push("publicUrl must start with https:// (plain http only for a local test server) and end with /");
  if (bad.length) stop("deploy.config.json: " + bad.join("; "));
  return { host: c.host, remoteRoot: c.remoteRoot, publicUrl: c.publicUrl };
}

/** Where the dist/ of the live whole release is kept on this Mac, with its deploy receipt: one place for all worktrees, in the main checkout's
 *  work/. Of another server (--config) beside its settings file, so that no test touches the real one. */
export const keptDist = () => configArg ? join(dirname(resolve(ROOT, configArg)), "live-dist")
  : join(mainCheckout(), "work", "live-dist");
/** A copy of a distribution; on a Mac it shares its blocks on the disk (APFS), so that it takes no space. */
function cloneDist(from: string, to: string) { rmSync(to, { recursive: true, force: true }); mkdirSync(dirname(to), { recursive: true }); if (WINDOWS) { cpSync(from, to, { recursive: true }); return true; } return spawnSync("cp", ["-cR", from, to], { stdio: "inherit" }).status === 0; }

// ------------------------------------------------------------------------------------------------ running things
/** A local command, its output shown as it runs. */
function local(step: string, cmd: string[]): boolean {
  heading(`${step}: ${cmd.map(q).join(" ")}`);
  const s = performance.now(), r = spawnSync(cmd[0] === "bun" ? process.execPath : cmd[0], cmd.slice(1), { cwd: ROOT, stdio: "inherit", env: process.env });
  const ok = r.status === 0;
  steps.push({ step, seconds: secs(s), ok }); timeline(`deploy: ${step}${ok ? "" : " failed"}`, secs(s), cmd.join(" "));
  return ok;
}
/** Every remote command that was (or, in a dry run, would be) run, in order. */
const remoteLog: string[] = [];
function sshCommand(cfg: Config, command: string) { return ["ssh", ...SSH_OPTS, cfg.host, command]; }
/** A command on the server. In a dry run it is printed, not run, and `dry` is returned in place of its output. */
function remote(cfg: Config, command: string, opts: { dry?: string; mayFail?: boolean; atOnce?: boolean } = {}): { ok: boolean; out: string } {
  const cmd = sshCommand(cfg, command), shown = cmd.map(q).join(" ");
  remoteLog.push(shown);
  if (dryRun) { say(`  would run: ${shown}`); return { ok: true, out: opts.dry ?? "" }; }
  say(`  $ ${shown}`);
  login(opts.atOnce); const r = unix(cmd, { encoding: "utf8" }), told = String(r.stdout ?? "").trim();
  if (r.status !== 0 && !opts.mayFail) stop(`remote command failed (exit ${r.status}): ${shown}\n${String(r.stderr ?? "").trim() || told}`);
  return { ok: r.status === 0, out: told };
}

// ------------------------------------------------------------------------------------------------ the server side
const releasesDir = (cfg: Config) => `${cfg.remoteRoot}/releases`;
/** Atomic switch of the symlink `current` to an absolute release path. */
const switchCommand = (cfg: Config, target: string, quote = true) => `ln -sfn ${quote ? q(target) : target} ${q(cfg.remoteRoot + "/current.tmp")} && mv -T ${q(cfg.remoteRoot + "/current.tmp")} ${q(cfg.remoteRoot + "/current")}`;
function currentRelease(cfg: Config, dry: string): string | null {
  // the link is written with an absolute target; a relative one (made by hand) is read relative to remoteRoot
  const r = remote(cfg, `readlink ${q(cfg.remoteRoot + "/current")} || true`, { dry });
  const target = (r.out.startsWith("/") ? r.out : r.out ? `${cfg.remoteRoot}/${r.out}` : "").replace(/\/+$/, "").replace(/\/\.\//g, "/");
  return target.startsWith(releasesDir(cfg) + "/") && RELEASE_NAME.test(target.slice(releasesDir(cfg).length + 1)) ? target : null;
}
function listReleases(cfg: Config, dry: string[]): string[] {
  const r = remote(cfg, `ls -1 ${q(releasesDir(cfg))}`, { dry: dry.join("\n") });
  return r.out.split("\n").map((s) => s.trim()).filter((s) => RELEASE_NAME.test(s)).sort();
}

// ------------------------------------------------------------------------------------------------ checking the live site
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function get(url: string, opts: { redirect?: RequestRedirect } = {}) {
  return fetch(url, { redirect: opts.redirect ?? "follow", headers: { "cache-control": "no-cache", "user-agent": "synergon-deploy-check" }, signal: AbortSignal.timeout(30000) });
}
/** How long the server of a new release may take to answer. */
export const HEALTH_MS = 20_000;
/** Checks of the live site. `expect` says what version.json must be and how big the model is; `healthMs` is shorter only in the
 *  tests of these checks, which wait it out twice. */
/** `expect.back`: the release switched back to after a failed deploy; its health may lack counts that came after it (storedData).
 *  `expect.sameRevision`: the release before this switch has the same revision (one of the two is a page release). */
export async function verifySite(cfg: Config, expect: { version: any; glb: { path: string; bytes: number; sha256: string }; wikiPages: string[]; back?: boolean; sameRevision?: boolean }, healthMs = HEALTH_MS): Promise<Check[]> {
  const u = cfg.publicUrl, bust = `?check=${Date.now()}`, out: Check[] = [];
  if (expect.version.server && expect.sameRevision) out.push(await serverAway(u, healthMs));
  const attempt = async (what: string, url: string, required: boolean, fn: () => Promise<string | true>) => {
    let detail = "";
    for (let i = 0; i < 3; i++) {
      try { const r = await fn(); if (r === true) { out.push({ what, url, ok: true, detail: "ok", required }); return; } detail = r; }
      catch (e: any) { detail = e?.message ?? String(e); }
      await sleep(1000);
    }
    out.push({ what, url, ok: false, detail, required });
  };
  const html = (what: string, url: string, required = true) => attempt(what, url, required, async () => {
    const r = await get(url), type = r.headers.get("content-type") ?? "", body = await r.text();
    if (r.status !== 200) return `HTTP ${r.status}`;
    if (!type.includes("text/html")) return `content-type ${type || "missing"}`;
    return /<html/i.test(body) ? true : "the answer is not an HTML page";
  });
  await html("viewer page", u);
  // live screen content: a release limits what its frames may load with the meta tag made from server/live-apps.json, on the homepage and on a scene's page alike, and with no other policy
  // (a scene's page is the homepage's file: /?scene=<S>)
  await attempt("frame-src meta tag of server/live-apps.json (the homepage, which is every scene's page)", u, true, async () => {
    const body = await (await get(u + bust)).text();
    return body.split("Content-Security-Policy").length !== 2 || !body.includes(frameSrcMeta()) ? `${u} does not carry exactly ${frameSrcMeta()}` : true;
  });
  await attempt("version.json is the expected one", u + "version.json" + bust, true, async () => {
    const r = await get(u + "version.json" + bust);
    if (r.status !== 200) return `HTTP ${r.status}`;
    const live = await r.json();
    return JSON.stringify(live) === JSON.stringify(expect.version) ? true : `live ${live?.short ?? "?"} (built ${live?.built ?? "?"}), expected ${expect.version.short} (built ${expect.version.built})`;
  });
  await attempt("model (GLB): size and SHA-256", u + expect.glb.path, true, async () => {
    const r = await get(u + expect.glb.path);
    if (r.status !== 200) return `HTTP ${r.status}`;
    const buf = Buffer.from(await r.arrayBuffer()), sha = createHash("sha256").update(buf).digest("hex");
    return buf.length === expect.glb.bytes && sha === expect.glb.sha256 ? true : `${buf.length} bytes, sha256 ${sha.slice(0, 12)}…; expected ${expect.glb.bytes} bytes, ${expect.glb.sha256.slice(0, 12)}…`;
  });
  await html("wiki start page", u + "wiki/");
  for (const p of expect.wikiPages) await html(`wiki page ${p}`, u + "wiki/" + p);
  // its map lies beside the releases and is uploaded by hand: a page that names an edition that is not there opens, and shows no country
  await attempt("Norway page, and the map it names", u + PAGE + "/", !expect.back, async () => {
    const r = await get(u + PAGE + "/" + bust), body = await r.text(), told = /window\.PUBLIC=(\{.*?\})<\/script>/.exec(body)?.[1];
    if (r.status !== 200 || !told) return r.status !== 200 ? `HTTP ${r.status}` : "the page names no map";
    const map = new URL(JSON.parse(told).facts + "/edition.json", u).href, m = await get(map); await m.arrayBuffer();
    return m.status === 200 ? true : `HTTP ${m.status} for ${map}: upload that edition of the map first`;
  });
  // the server's code is in every release with a server, and the web server must never hand it out
  await attempt("server code not served (server/server.js, server/, server)", u + "server/server.js", true, async () => {
    for (const p of ["server/server.js", "server/", "server"]) {
      const r = await get(u + p + bust, { redirect: "manual" }); await r.arrayBuffer();
      if (r.status === 200) return `HTTP 200 for ${u + p}: the server's code is public; is the 404 rule for server/ in the web server's site block?`;
    }
    return true;
  });
  if (expect.version.server) {
    const health = await serverHealth(u, expect.version.revision, healthMs);
    out.push(health);
    // the scene API of this release (read only: the deploy never writes to the live site)
    if (health.ok) out.push(...(await sceneChecks(u, expect.version.server, !expect.back)));
  }
  // server behaviour the site relies on; reported, but not a reason to roll back
  const base = u.replace(/\/$/, "");
  if (new URL(u).pathname !== "/") {   // a site under a sub-path: the sub-path without its slash leads to the one with it
    await attempt(`${new URL(base).pathname} redirects to ${new URL(u).pathname}`, base, false, async () => {
      const r = await get(base, { redirect: "manual" }), to = r.headers.get("location") ?? "";
      return r.status >= 301 && r.status <= 308 && new URL(to, base).href === u ? true : `HTTP ${r.status}${to ? ` to ${to}` : ""}`;
    });
  }
  await attempt("wiki without the trailing slash redirects to wiki/", u + "wiki", false, async () => {
    const r = await get(u + "wiki", { redirect: "manual" }), to = r.headers.get("location") ?? "";
    return r.status >= 301 && r.status <= 308 && new URL(to, u + "wiki").href === u + "wiki/" ? true : `HTTP ${r.status}${to ? ` to ${to} (resolves to ${new URL(to, u + "wiki").href})` : ""}`;
  });
  await attempt("X-Robots-Tag: noindex", u, false, async () => { const h = (await get(u)).headers.get("x-robots-tag") ?? ""; return /noindex/i.test(h) ? true : `header ${h ? `is '${h}'` : "missing"} (the pages also carry a robots meta tag)`; });
  return out;
}
/** The order of the first rollout (design step 1): the host's route first, then a release with a server. */
export const FIRST_ROLLOUT = "the web server has no /api/ route, so it has no 404 rule for /server/ either, and this release would make server/server.js public. Order of the first rollout: (1) on the host, deploy/setup-server.sh --apply (the Caddy route and the 404 rule, then the service); (2) then deploy a release with server/; (3) then the health check passes. Nothing was switched.";
/** Before the switch (the old release still live): a release with a server needs the API route on the host. A 404 (no route) or no
 *  answer stops the deploy; 200 (an older server) or 502/503 (the route without a running service, as before the first server release) go on. */
export async function routeProbe(cfg: Pick<Config, "publicUrl">): Promise<{ ok: boolean; status: number | null; detail: string }> {
  const url = cfg.publicUrl + "api/health";
  try {
    const r = await fetch(url, { headers: { "cache-control": "no-cache", "user-agent": "synergon-deploy-check" }, signal: AbortSignal.timeout(10000), redirect: "manual" });
    await r.arrayBuffer();
    if (r.status === 404) return { ok: false, status: 404, detail: `GET ${url} answered 404: ${FIRST_ROLLOUT}` };
    return { ok: true, status: r.status, detail: `GET ${url} answered ${r.status}: the route is there` };
  } catch (e: any) { return { ok: false, status: null, detail: `GET ${url} did not answer (${e?.message ?? e}); without it the 404 rule for server/ cannot be confirmed, so nothing was switched` }; }
}
/** After a switch between two releases of one revision the health says the same before and after, so the old server would pass every check of the new
 *  one, until it ends in the middle of them. What tells them apart is that the old one goes: it looks at the link every 2 s (server/limits.ts
 *  releaseWatchMs) and the next starts 2 s later (deploy/synergon-server.service RestartSec); the web server answers 502 in between. Asked
 *  four times a second, from the switch on. */
async function serverAway(u: string, withinMs: number): Promise<Check> {
  const url = u + "api/health", what = `server: the one before the switch has ended, within ${withinMs / 1000} s`, t = Date.now();
  for (; Date.now() - t < withinMs; await sleep(250)) {
    const status = await get(url).then(async (r) => { await r.arrayBuffer(); return r.status; }, () => 0);
    if (status >= 500) return { what, url, ok: true, detail: `HTTP ${status} after ${((Date.now() - t) / 1000).toFixed(1)} s`, required: true };
  }
  return { what, url, ok: false, detail: "it never stopped answering, so nothing shows that the new one runs", required: true };
}
/** The Synergon server of a release: <publicUrl>api/health must report `revision` within 20 s (polled every second; the server of the release that was
 *  live before keeps answering until it notices the switch and systemd starts the new one). A 404 fails at once (the route has gone); anything else
 *  after 20 s (502, another revision) is a failure. */
async function serverHealth(u: string, revision: string, healthMs: number): Promise<Check> {
  const url = u + "api/health", within = `${healthMs / 1000} s`, what = `server: api/health reports revision ${revision} within ${within}`, t = Date.now();
  let detail = "no answer";
  for (;;) {
    try {
      const r = await fetch(url, { headers: { "cache-control": "no-cache", "user-agent": "synergon-deploy-check" }, signal: AbortSignal.timeout(5000) }), body = await r.text();
      if (r.status === 404) return { what, url, ok: false, detail: "HTTP 404: the web server has no route for the API", required: true };
      if (r.status === 200) {
        const live = (() => { try { return JSON.parse(body); } catch { return null; } })();
        if (live?.revision === revision) return { what, url, ok: true, detail: `ok after ${((Date.now() - t) / 1000).toFixed(1)} s`, required: true };
        detail = live ? `reports revision ${live.revision}` : "HTTP 200 but not JSON";
      } else detail = `HTTP ${r.status}`;
    } catch (e: any) { detail = e?.message ?? String(e); }
    if (Date.now() - t >= healthMs) return { what, url, ok: false, detail: `${detail} after ${within}`, required: true };
    await sleep(1000);
  }
}
/** The format of the scene API whose routes sceneChecks reads. */
export const ROOM_FORMAT = SCENE;
/** How long the stored data's check may take: it is asked every second until the server says it is done. The server opens every
 *  stored scene and named version once, 20 ms apart (LIMITS.selfCheckPauseMs): 112 scenes take about 3 s, so this ceiling is
 *  for some 20 000 of them. */
export const SELF_CHECK_MS = 600_000;
/** What a server's health says of its stored data (server/scene-store.ts health and selfCheck, server/room-public-library.ts):
 *  every count of what it could not read (`store.skipped`), what its own look at every stored scene and session found
 *  (`store.selfCheck`: unreadable, losing something to this release) and the stored releases it skipped. Each count must be 0
 *  (or false, where the public site says yes or no).
 *  `all` (the release being deployed): every count must be there too, one missing is wrong. Otherwise (the release switched back to after a failed deploy) a count it does not report is named and does not
 *  fail: a release made before the count was there cannot report it. `done`: the look at every scene is over. */
/** The kinds of file the store counts when it cannot read one (server/scene-store.ts health `skipped`). */
const SKIPPED_KINDS = ["scenes"];
export function storedData(h: any, all = false): { done: boolean; wrong: string[]; unreported: string[] } {
  const c = h?.store?.selfCheck, skipped = h?.store?.skipped, wrong: string[] = [], unreported: string[] = [];
  const counts: [string, unknown][] = [
    // every kind of file the store reads, each required (an empty store.skipped reports none), and any other kind it names
    ...[...new Set([...SKIPPED_KINDS, ...(skipped && typeof skipped === "object" ? Object.keys(skipped) : [])])].map(k => [`store.skipped.${k}`, skipped?.[k]] as [string, unknown]),
    ["store.selfCheck.unreadable", c?.unreadable],
    // yes: this release would take something from a saved scene; nothing is written yet, so going back leaves every scene as it was
    ["store.selfCheck.loses", c?.loses],
    ["library.releases.skipped", h?.library?.releases?.skipped],
  ];
  // the public site gives the store's counts as yes or no (store.skipped.*, selfCheck.*): false is as good as 0; a release before
  // that (e8c2690, switched back to) gives numbers
  for (const [what, n] of counts) if (n === undefined) (all ? wrong : unreported).push(all ? `${what} not reported` : what); else if (n !== 0 && n !== false) wrong.push(`${what} ${JSON.stringify(n)}`);
  return { done: c === undefined || c.done === true, wrong, unreported };
}
/** Asks for the health every second until `ready` says it is the one to judge, then judges it. */
async function judgeStored(u: string, ms: number, ready: (h: any) => boolean, what: string, judge: (h: any) => { wrong: string[]; unreported: string[] }): Promise<true | string | { note: string }> {
  for (const t = Date.now(); ; await sleep(1000)) {
    const r = await get(u + "api/health"), h: any = r.status === 200 ? await r.json().catch(() => null) : (await r.arrayBuffer(), null);
    if (h && ready(h)) {
      const s = judge(h);
      if (s.wrong.length) return s.wrong.join(", ");
      return s.unreported.length ? { note: `ok; not reported by this release: ${s.unreported.join(", ")}` } : true;
    }
    if (Date.now() - t >= ms) return `${what} was not done after ${Math.round(ms / 1000)} s`;
  }
}
/** The public scene API, read only: health format, the stored data as this release reads it, the example and its record, the
 *  installed editions, the command catalogue, the agent guide and the homepage. Every check is required. */
async function sceneChecks(u: string, server: { format: string; releases: { id: string; digest: string }[]; commands?: string[] }, all: boolean, selfCheckMs = SELF_CHECK_MS): Promise<Check[]> {
  const out: Check[] = [];
  const read = async (url: string) => {
    const r = await get(url), body: any = r.status === 200 ? await r.json().catch(() => null) : (await r.arrayBuffer(), null);
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (body === null) throw new Error("HTTP 200 but not JSON");
    return body;
  };
  const check = async (what: string, url: string, fn: () => Promise<string | true | { note: string }>) => {
    try { const r = await fn(), ok = r === true || typeof r === "object"; out.push({ what, url, ok, detail: r === true ? "ok" : typeof r === "object" ? r.note : r, required: true }); return ok; }
    catch (e: any) { out.push({ what, url, ok: false, detail: e?.message ?? String(e), required: true }); return false; }
  };
  await check(`server: api/health reports the format ${server.format}`, u + "api/health", async () => {
    const h = await read(u + "api/health");
    return h.format === server.format ? true : `reports format ${h.format}`;
  });
  // the server's own look at every stored scene and session (server/scene-store.ts selfCheck), what it could not read, and the
  // release store (component library step 4): every count it reports 0 (storedData)
  await check("server: every stored scene opens and can be edited, every stored release verifies", u + "api/health", () => judgeStored(u, selfCheckMs, h => storedData(h).done, "the stored data's check", h => storedData(h, all)));
  // the example every visitor's session is made from; its record answers to any origin (the contract's Read). A release from
  // before scene links (switched back to) has none: said, not failed.
  let scene = "";
  const named = await check("server: api/health names the example, whose record answers to any origin", u + "api/health", async () => {
    scene = (await read(u + "api/health")).examples ?? "";
    if (!scene) return all ? "the health names no example (the server makes one at its first start)" : { note: "a release before scene links: no example" };
    const r = await get(u + "api/scenes/" + encodeURIComponent(scene)), record: any = r.status === 200 ? await r.json().catch(() => null) : (await r.arrayBuffer(), null);
    if (record?.arranged?.id !== scene) return `api/scenes/<example> answered HTTP ${r.status} without the example's record`;
    return r.headers.get("access-control-allow-origin") === "*" ? true : "the record is not answered to any origin (Access-Control-Allow-Origin: *)";
  });
  if (named && scene) await check("server: the example's metadata", u + "api/scenes/" + scene + "/meta", async () => {
    const meta = await read(u + "api/scenes/" + encodeURIComponent(scene) + "/meta");
    return meta?.id === scene && typeof meta?.version === "number" ? true : "metadata does not match the scene";
  });
  await check("server: installed public room editions", u + "api/catalog", async () => {
    const { releases } = await read(u + "api/catalog");
    return Array.isArray(releases) && server.releases.every((pin) => releases.some((r: any) => r.id === pin.id && r.digest === pin.digest && String(r.modelUrl).startsWith("/api/library/")))
      ? true : "the catalog differs from version.json or its files are not under /api/library/";
  });
  await check("server: public scene command catalogue", u + "api/commands", async () => {
    const { commands } = await read(u + "api/commands");
    if (!Array.isArray(commands) || commands.some((c: any) => typeof c?.id !== "string" || c.id.startsWith("project."))) return "not a list of scene commands, or project commands in the scene catalogue";
    const served = commands.map((c: any) => c.id as string).sort();
    // the target's own list (version.json server.commands, written by tools/dist.ts); a release without one is the one
    // before rooms were made of parts, checked as then
    if (Array.isArray(server.commands)) return JSON.stringify(served) === JSON.stringify([...server.commands].sort()) ? true : `differs from version.json's server.commands: served ${served.filter((c) => !server.commands!.includes(c)).join(", ") || "nothing more"}, missing ${server.commands.filter((c) => !served.includes(c)).join(", ") || "nothing"}`;
    return ["instances.move", "assessment.run"].every((id) => served.includes(id)) ? true : "room or assessment commands missing";
  });
  await check("agent guide, homepage and public screening source", u + "llms.txt", async () => {
    const guide = await get(u + "llms.txt"), text = guide.ok ? await guide.text() : "";
    const home = await (await get(u)).text(), source = await get(u + "standards/workstation-screening.md");
    if (!text.includes("/api/scenes/") || text.includes("/api/room")) return `the agent guide (HTTP ${guide.status}) does not describe /api/scenes/`;
    if (!home.includes("/release-entry.js?v=")) return "the homepage does not load /release-entry.js?v=<tag>";
    return source.ok && (await source.text()).includes("#") ? true : `public criteria source HTTP ${source.status}`;
  });
  return out;
}
/** What the receipt records about the server, from the checks of one release. */
function serverStatus(checks: Check[], version: any): string {
  const c = checks.find((x) => x.what.startsWith("server: api/health"));
  if (!version.server) return "no server in this release";
  if (!c) return "not checked";
  return c.ok ? `running revision ${version.revision}` : `FAILED: ${c.detail}`;
}
const printChecks = (checks: Check[]) => { for (const c of checks) say(`  ${c.ok ? "ok  " : c.required ? "FAIL" : "warn"} ${c.what}${c.ok ? (c.detail !== "ok" ? ` (${c.detail})` : "") : `: ${c.detail}`}  (${c.url})`); };
const failedRequired = (checks: Check[]) => checks.filter((c) => !c.ok && c.required);
function printPlannedChecks(cfg: Config, glbPath: string, pages: string[], source: string, server: { revision: string } | null) {
  const u = cfg.publicUrl;
  for (const [what, url] of [["200, HTML", u], [`equals ${source}`, u + "version.json"], [`size and SHA-256 given in ${source}`, u + glbPath], ["200, HTML", u + "wiki/"], ...pages.map((p) => ["200, HTML", u + "wiki/" + p]), ["anything but 200 (the server's code is never served)", u + "server/server.js"], ["anything but 200 (also without the file name)", u + "server/"], ["anything but 200 (also without the slash)", u + "server"]]) say(`  would check: GET ${url}  → ${what}`);
  say(`  would check: GET ${u}  → exactly the meta tag ${frameSrcMeta()} `);
  if (server) say(`  would check: GET ${u}api/health  → revision ${server.revision} within 20 s, asked every second (404 at once, or 502 or another revision after 20 s: a failure)`);
  if (server) {
    for (const [what, url] of [[`format ${ROOM_FORMAT} and an example`, u + "api/health"], ["the example's record, Access-Control-Allow-Origin: *", u + "api/scenes/<example>"],
      ["the example's metadata", u + "api/scenes/<example>/meta"], [`the editions pinned in ${source}, files under /api/library/`, u + "api/catalog"],
      [`exactly the command ids of ${source}'s server.commands (a release without them: instances.move and assessment.run), no project.* command`, u + "api/commands"], ["describes /api/scenes/", u + "llms.txt"], ["loads /release-entry.js?v=<tag>", u], ["200 with the criteria", u + "standards/workstation-screening.md"]])
      say(`  would check: GET ${url}  → ${what} (read only)`);
  }
  else say(`  (no api/health check: ${source} has no server entry)`);
  for (const [what, url] of [...(new URL(u).pathname !== "/" ? [["redirect to " + u + " (warning only)", u.replace(/\/$/, "")]] : []), ["redirect to wiki/ (warning only)", u + "wiki"], ["X-Robots-Tag noindex (warning only)", u]]) say(`  would check: GET ${url}  → ${what}`);
}

// ------------------------------------------------------------------------------------------------ the way back of a failed deploy
/** Why the site must not go back from a release that failed its checks to the one before it (both version.json contents), or null:
 *  what was saved in between may hold something the older one cannot read, and a scene would no longer open, or the server not
 *  start. The server itself writes no stored scene (server/housekeeping.ts deletes only builds it does not ship), so the
 *  question is only about what people saved. */
export function switchBackRefusal(failed: { writes?: unknown }, target: { reads?: unknown }, failedName: string, targetName: string): string | null {
  const list = (x: unknown) => Array.isArray(x) ? x.map(String) : [], has = list(target.reads), lacks = list(failed.writes).filter((f) => !has.includes(f));
  return lacks.length ? `refusing to switch back: the new release ${failedName} writes ${lacks.join(", ")} into stored data and ${targetName} cannot read ${lacks.length > 1 ? "them" : "it"} (writes and reads in their version.json), so scenes saved since might not open there. Deploy a fixed release instead.` : null;
}

/** Why `next` must not replace `live` (both version.json contents), or null. A page release stands on the kept dist/, so that must be what is live.
 *  And no release may lack the commit of the live page: the last page release's or, for a page release, also the whole release's own.
 *  (A whole release over a whole one may be older: that is how one goes back.) `holds`: is the first commit in the second one's history? */
export function replaceRefusal(next: Version, live: Version | null, holds: (commit: string, by: string) => boolean): string | null {
  const rest = (v: Version | null) => JSON.stringify({ ...v, page: undefined }), by = next.page?.revision ?? next.revision, of = live?.page?.revision ?? (next.page && live?.revision);
  if (next.page && rest(live) !== rest(next)) return `the live release (${live?.short ?? "none"}) is not the one whose dist/ is kept on this computer (${next.short}): a page release needs a whole release made from this Mac before it`;
  return of && !holds(of, by) ? `the live Norway page is of commit ${of}, which is not in ${by}: this release would take that page back. Merge ${of} first` : null;
}
const holds = (commit: string, by: string) => spawnSync("git", ["-C", ROOT, "merge-base", "--is-ancestor", commit, by]).status === 0;

// ------------------------------------------------------------------------------------------------ deploy
export async function doDeploy(cfg: Config) {
  if (WINDOWS && unix(["rsync", "--version"]).status !== 0) stop("rsync is missing: it belongs in work/tools/rsync of the main checkout (wiki/50-implementation/deployment.md, \"From a Windows PC\")");
  let checked: Awaited<ReturnType<typeof prepare>> | null = null;
  if (page) await preparePage();
  else if (prepared) {
    // (a) and (b) ran in the --dry-run before this; the receipt and dist/ are asked for as there
    if (dryRun) stop("--prepared and --dry-run do not go together", 2);
    heading("prepared: the receipt of the check of this commit");
    checked = requireReceipt();
  } else checked = await prepare();
  // nothing from private/ in what ships (tools/dist.ts privateCopies). A release runs on this Mac, where private/ is: without one, it refuses.
  const kept = privateCopies(DIST);
  if ("missing" in kept) stop(`refusing to deploy: ${kept.missing}; a release compares what it ships with private/, so it runs where private/ is`);
  if (kept.copies.length) stop(`refusing to deploy: file(s) identical to a file under private/: ${kept.copies.map((f) => relative(DIST, f)).join(", ")}`);
  say(`  private check: no file that ships is a copy of one of the ${kept.compared} private files`);
  await publish(cfg, checked);
}
/** The whole check that this release stands on (tools/gate.ts receiptRefusal): a clean commit whose exact tree it passed, every
 *  row run and passed or named with --force-check, dist/ still the one it built from this commit, and the Bun and Chrome it ran
 *  with. Returns what the deploy receipt says about it. Before 2026-12-02 `--prepared` compared only the commit in
 *  dist/version.json, so nothing proved that a check had passed. */
function requireReceipt() {
  const rev = sourceRevision(), receipts = receiptsFor(sourceTree("now")), last = receipts.at(-1);
  // --allow-lint accepts the wiki's errors in the check's results as well
  if (allowLint && last && failedChecks(last).includes("wiki lint") && !forced.includes("wiki lint")) forced.push("wiki lint");
  let built: { revision: string; dirty: boolean } | null = null, chrome: string | null = null;
  try { const v = JSON.parse(readFileSync(join(DIST, "version.json"), "utf8")); built = { revision: String(v.revision), dirty: Boolean(v.dirty) }; } catch { /* no dist/: refused below */ }
  try { chrome = findChrome(); } catch { /* "none", as the check writes it then */ }
  const refused = receiptRefusal(receipts, { clean: rev.repository && !rev.dirty, commitTree: sourceTree("commit"), revision: rev.revision, distBuiltFrom: built, dist: distDigest(DIST), versions: versions(chrome), forced });
  if (refused) stop(`refusing to deploy: ${refused}`);
  const r = receipts.at(-1)!, earlier = receipts.slice(0, -1).filter((x) => x.result === "failed");
  say(`  receipt: check of ${r.started} on ${r.commit}, ${r.seconds} s, ${r.checks.length} results, ${failedChecks(r).length} failed; ${r.power.start}${r.timingsVoid ? "; the Mac slept during it" : ""}; Bun ${r.versions.bun}, ${r.versions.chrome}`);
  say(`  dist/ is the one it built and tested (${r.dist!.revision}, built ${r.dist!.built}); no check runs here`);
  // a release never looks more checked than it was
  if (r.leftOut) say(`  left out of that check, ${r.leftOut.rows.length} rows (named in its receipt): ${r.leftOut.why}`);
  say(`  ${walksSaid(liveRevision())}`);
  // a check that passes at the second try is a flaky check, and worth a line in the log
  for (const x of earlier) say(`  note: an earlier check of the same files (${x.started}) failed: ${failedChecks(x).join(", ")}`);
  if (forced.length) { say(`  RELEASED IN SPITE OF FAILED CHECKS (--force-check): ${forced.join(", ")}`); timeline("deploy: checks forced", null, forced.join(", ")); }
  steps.push({ step: "check receipt", seconds: r.seconds, ok: !forced.length, note: forced.length ? `failed, forced with --force-check: ${forced.join(", ")}` : `passed at ${r.finished}` });
  // the wiki site of that dist/ (tools/dist.ts builds it with buildWiki, which only warns): every link and image resolves, as
  // `bun run wiki build` asked before; read only, so dist/ stays the one that was checked. Here, so that every path that accepts
  // a receipt (plain, --dry-run, --prepared) asks it.
  const site = join(DIST, "wiki"), broken = existsSync(site) ? checkSite(site) : ["dist/wiki/ is missing"];
  if (broken.length) (allowLint ? say : (m: string) => stop(m))(`the wiki site in dist/ has ${broken.length} broken link(s) or image(s)${allowLint ? " (allowed by --allow-lint)" : "; fix them (or pass --allow-lint)"}:\n    ${broken.slice(0, 10).join("\n    ")}`);
  else say(`  dist/wiki/: every link and image resolves`);
  return { started: r.started, seconds: r.seconds, commit: r.commit, tree: r.tree, dist: r.dist, result: r.result, versions: r.versions, power: r.power, sleeps: r.sleeps, forced,
    failed: r.checks.filter((c) => c.result === "FAIL"), earlierFailures: earlier.map((x) => ({ started: x.started, failed: failedChecks(x) })) };
}
/** --page, on this machine: the kept dist/ with the Norway page of this commit in it, and the page checked there. */
async function preparePage() {
  heading("page release: this commit, its receipt, the kept dist/");
  const rev = sourceRevision(), tree = sourceTree("commit"), kept = keptDist(), no = (why: string) => stop(`refusing to release the page: ${why}`);
  if (!rev.repository || rev.dirty) no("the working tree has uncommitted changes; a release ships a commit. Commit them and run `bun run check --worlds`");
  const receipts: CheckReceipt[] = existsSync(RECEIPTS) ? readdirSync(RECEIPTS).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(RECEIPTS, f), "utf8"))) : [];
  const r = receipts.filter((x) => x.tree === tree && x.command.split(" ").includes("--worlds")).at(-1);
  if (r?.result !== "passed" || r.treeAtEnd !== tree) no(`${r ? `the \`check --worlds\` of ${r.started} ${r.result === "passed" ? "ran while files changed" : r.result}` : "there is no receipt of a `check --worlds` of exactly these files (work/check-receipts/)"}: run \`bun run check --worlds\` on this clean commit`);
  say(`  receipt: check --worlds of ${r!.started} on ${rev.revision}, ${r!.seconds} s`);
  let digest: string | undefined; try { digest = JSON.parse(readFileSync(join(kept, "deploy-receipt.json"), "utf8")).check.dist.digest; } catch { /* refused below */ }
  if (!digest || distDigest(kept) !== digest) no(`${kept} is ${digest ? "not byte for byte the dist/ whose whole check passed" : "missing, or has no receipt of its whole check"}; the next whole release puts it there`);
  if (!cloneDist(kept, DIST)) no(`${kept} could not be copied to ${DIST}`);
  say(`  norway: ${await buildNorway(DIST)}`);
  const version: Version = { ...JSON.parse(readFileSync(join(kept, "version.json"), "utf8")), page: { revision: rev.revision, built: new Date().toISOString().replace(/\.\d+Z$/, "Z") } };
  writeFileSync(join(DIST, "version.json"), JSON.stringify(version, null, 1) + "\n");
  if (!local("the page in the folder that ships", ["bun", "worlds/norway/check-page.ts", "--dist", DIST])) no("the page check failed in the folder that would ship");
}
/** (a) and (b): everything that runs on this machine, before anything is sent anywhere. */
async function prepare() {
  // (a) refuse early, and say every reason at once
  heading("preflight: working tree, wiki lint");
  const reasons: string[] = [];
  const rev = sourceRevision(), porcelain = () => uncommitted().join("\n");
  const before = porcelain();
  if (!rev.repository) reasons.push("the folder is not a git repository yet, so what would be published is not a commit; commit it first");
  else if (rev.dirty) reasons.push(`the working tree has uncommitted changes; a release ships a commit, so commit them and run \`bun run check\` on it:\n    ${before.split("\n").slice(0, 12).join("\n    ")}${before.split("\n").length > 12 ? "\n    …" : ""}`);
  else say(`  working tree clean at ${rev.revision}`);
  const s = performance.now(), lint = lintWiki();
  steps.push({ step: "wiki lint", seconds: secs(s), ok: !lint.errors, note: lint.summary });
  if (lint.errors) {
    const shown = lint.findings.filter((f) => f.level === "error").slice(0, 10).map(formatFinding);
    (allowLint ? say : (m: string) => reasons.push(m))(`wiki lint: ${lint.summary}${allowLint ? " (allowed by --allow-lint)" : "; fix the pages or pass --allow-lint"}\n    ${shown.join("\n    ")}${lint.errors > 10 ? `\n    … ('bun run wiki lint' lists all ${lint.errors})` : ""}`);
  } else say(`  wiki lint: ${lint.summary}`);
  if (reasons.length) stop(`refusing to deploy:\n  - ${reasons.join("\n  - ")}`);

  // (b) the committed files that are made from others must be what they make now: none of these may change a committed file.
  // None of them writes into dist/, which is the one the check built and tested.
  for (const [step, cmd] of [
    ["build", ["bun", "run", "build"]],
    ...(noImages || WINDOWS ? [] : [["documentation images", ["bun", "run", "render", "--set", "wiki"]]]),
    ["wiki index", ["bun", "run", "wiki", "index"]],
  ] as [string, string[]][]) if (!local(step, cmd)) stop(`'${cmd.join(" ")}' failed; nothing was uploaded`);
  if (noImages) say("\n(--no-images: the documentation images were not regenerated; the committed ones are published)");
  const after = porcelain();
  if (rev.repository && after !== before) stop(`the build changed committed files, so the site would not match revision ${rev.revision}; commit them, run \`bun run check\` on that commit and deploy again:\n    ${after.split("\n").filter((l) => l && !before.split("\n").includes(l)).slice(0, 12).join("\n    ")}`);
  heading("the receipt of the check of this commit");
  return requireReceipt();
}
/** (b2) to (f): the route probe, upload, switch, checks, switch back on failure, prune, receipt. */
export async function publish(cfg: Config, checked: Pick<ReturnType<typeof requireReceipt>, "dist" | "forced"> | null) {

  // what was built
  const dist = DIST, version = JSON.parse(readFileSync(join(dist, "version.json"), "utf8"));
  if (!version.model) stop("dist/version.json has no model entry");
  const glbPath = `asset/${version.model.asset}.glb`, glbBuf = readFileSync(join(dist, glbPath));
  const glb = { path: glbPath, bytes: glbBuf.length, sha256: createHash("sha256").update(glbBuf).digest("hex") };
  if (glb.sha256 !== version.model.sha256) stop(`dist/${glbPath} does not match the hash in dist/version.json`);
  const wikiPages = ["README.html", "50-implementation/deployment.html", "00-overview/summary.html", "40-method/pipeline.html"].filter((p) => existsSync(join(dist, "wiki", p))).slice(0, 2);
  const stamp = (version.page ?? version).built.replace(/[-:]/g, "").replace(/\.\d+/, ""), name = `${stamp}-${version.revision}${version.dirty ? "-dirty" : ""}${version.page ? `-page-${version.page.revision}` : ""}`;
  if (!RELEASE_NAME.test(name)) stop(`cannot form a release name from dist/version.json (got '${name}')`);
  const release = `${releasesDir(cfg)}/${name}`;
  heading(`upload to ${cfg.host}:${release}${dryRun ? " (dry run: printed, not run)" : ""}`);
  say(`  version ${version.short}; model ${glb.bytes.toLocaleString("en")} bytes, sha256 ${glb.sha256.slice(0, 16)}…`); say("  " + modelsLine(version));

  // (b2) a release with a server needs the host's API route (and with it the 404 rule for server/) before anything is switched
  if (version.server) {
    heading("before the switch: the host's route for the API");
    if (dryRun) say(`  would check: GET ${cfg.publicUrl}api/health  → anything but 404 (no answer or 404: stop, upload and switch nothing; ${FIRST_ROLLOUT.split(". Order")[0]})`);
    else {
      const p = await routeProbe(cfg);
      say(`  ${p.ok ? "ok  " : "STOP"} ${p.detail}`);
      if (!p.ok) stop(p.detail);
    }
  }

  // (c) upload
  let s2 = performance.now();
  remote(cfg, `mkdir -p ${q(releasesDir(cfg))}`);
  const previous = currentRelease(cfg, `${releasesDir(cfg)}/<previous release, if any>`);
  const exists = remote(cfg, `test -e ${q(release)} && echo exists || true`, { dry: "" }).out === "exists";
  if (exists) stop(`${release} already exists on the server; releases are never overwritten`);

  // (c2) the live release's own words, while nothing has changed yet: may this one replace it, and if the site fails its checks, may it go back?
  let previousVersion: any = null, noWayBack: string | null = null;
  if (dryRun) remote(cfg, `cat ${releasesDir(cfg)}/<previous release>/version.json`);
  else if (previous) {
    const read = remote(cfg, `cat ${q(previous + "/version.json")}`).out;
    try { previousVersion = JSON.parse(read); } catch { stop(`${previous}/version.json is not JSON, so nothing says what the live release can read; nothing was uploaded`); }
    noWayBack = switchBackRefusal(version, previousVersion, name, previous.slice(releasesDir(cfg).length + 1));
    if (noWayBack) say(`\n  NO WAY BACK after this switch: ${noWayBack}`);
  }
  // a dry run, which logs in nowhere, asks the public site
  const lost = replaceRefusal(version, dryRun ? await get(cfg.publicUrl + "version.json").then((r) => r.json() as Promise<Version>, () => null).catch(() => null) : previousVersion, holds);
  if (lost) stop(`refusing to deploy: ${lost}. Nothing was uploaded`);
  const sameRevision = previousVersion?.revision === version.revision;

  // the receipt of the dry run (the host's alias, the remote commands) is not part of the site: releases made with --prepared
  // carried it, and /deploy-receipt.json answered 200 on 2026-12-02
  rmSync(join(dist, "deploy-receipt.json"), { force: true });
  // from ROOT, with plain slashes: rsync takes the C: of a Windows path for a host
  const rsync = ["rsync", "-az", "--delete", "-e", ["ssh", ...SSH_OPTS].join(" "), DIST === join(ROOT, "dist") ? "dist/" : (WINDOWS ? relative(ROOT, DIST).replaceAll("\\", "/") : DIST) + "/", `${cfg.host}:${release}/`], rsyncShown = rsync.map(q).join(" ");
  remoteLog.push(rsyncShown);
  if (dryRun) say(`  would run: ${rsyncShown}`);
  else {
    say(`  $ ${rsyncShown}`);
    login(); const r = unix(rsync, { cwd: ROOT, stdio: "inherit" });
    if (r.status !== 0) { const gone = remote(cfg, `rm -rf -- ${q(release)}`, { mayFail: true }).ok; stop(`rsync failed (exit ${r.status}); the live site is unchanged, and the partial upload ${gone ? "was removed" : "could not be removed: the next release that goes well deletes it"}`); }
  }
  remote(cfg, `chmod -R u+rwX,go+rX,go-w ${q(release)} && test -f ${q(release + "/version.json")} && test -f ${q(release + "/index.html")}`);
  if (!dryRun) { steps.push({ step: "upload", seconds: secs(s2), ok: true }); timeline("deploy: upload", secs(s2), `${cfg.host}:${release}`); }

  // (d) switch
  heading(`switch ${cfg.remoteRoot}/current → ${name}${previous ? ` (was ${previous.slice(releasesDir(cfg).length + 1)})` : dryRun ? "" : " (first release)"}`);
  remote(cfg, switchCommand(cfg, release));

  // (e) check the live site; go back on failure
  heading(`check ${cfg.publicUrl}`);
  const receipt: any = { deployed: new Date().toISOString(), command: ["bun run deploy", ...args].join(" "), dryRun, host: cfg.host, remoteRoot: cfg.remoteRoot, publicUrl: cfg.publicUrl, release: name, releasePath: release, previous, version, glb, check: checked, noWayBack, steps, remoteCommands: remoteLog, checks: [] as Check[], pruned: [] as string[], result: "" };
  const writeReceipt = () => writeFileSync(join(dist, "deploy-receipt.json"), JSON.stringify(receipt, null, 1) + "\n");
  if (dryRun) {
    printPlannedChecks(cfg, glbPath, wikiPages, "dist/version.json", version.server ? { revision: version.revision } : null);
    say(`  if a required check fails, unless this release writes something that the previous one does not read: ${switchCommand(cfg, releasesDir(cfg) + "/<previous release>", false)}, then the same checks against its version.json`);
    say(`  after the checks pass: list ${releasesDir(cfg)} and delete every release but the live one:`);
    remote(cfg, `ls -1 ${q(releasesDir(cfg))}`);
    remote(cfg, `rm -rf -- ${releasesDir(cfg)}/<other release> …`);
    receipt.result = "dry run: nothing was changed on the server"; writeReceipt();
    say(`\ndry run finished in ${secs(t0).toFixed(1)} s: every local step ran; the ${remoteLog.length} remote commands above were not run. Receipt: dist/deploy-receipt.json`);
    timeline("deploy dry run", secs(t0), `${name}; ${remoteLog.length} remote commands printed`);
    return;
  }
  s2 = performance.now();
  const checks = await verifySite(cfg, { version, glb, wikiPages, sameRevision });
  printChecks(checks); receipt.checks = checks; receipt.server = serverStatus(checks, version);
  steps.push({ step: "verify", seconds: secs(s2), ok: !failedRequired(checks).length });
  if (failedRequired(checks).length) {
    if (!previous) { receipt.result = "FAILED checks; no previous release to go back to, the new release stays live"; writeReceipt(); stop(`the live site failed ${failedRequired(checks).length} check(s) and there is no previous release to return to; ${name} stays live. Is the web server configured (see the header of tools/deploy.ts)?`); }
    if (noWayBack) { receipt.result = `FAILED checks; NOT switched back: ${noWayBack}`; writeReceipt(); stop(`the new release ${name} failed ${failedRequired(checks).length} check(s) and stays live: ${noWayBack}\nIf the data folder is known to hold nothing from this release, an administrator can switch by hand: ${switchCommand(cfg, previous)}`); }
    heading(`switching back to ${previous.slice(releasesDir(cfg).length + 1)}`);
    remote(cfg, switchCommand(cfg, previous), { atOnce: true });   // the switch before it had its minute, so these two fit
    const prevVersion = previousVersion;
    const again = await verifySite(cfg, { version: prevVersion, glb: { path: `asset/${prevVersion.model.asset}.glb`, bytes: prevVersion.model.bytes, sha256: prevVersion.model.sha256 }, wikiPages: ["README.html"], back: true, sameRevision });
    printChecks(again);
    receipt.result = `FAILED checks; switched back to ${previous} (${failedRequired(again).length ? "which ALSO fails its checks" : "which passes its checks"})`; receipt.switchBackChecks = again; receipt.switchBackServer = serverStatus(again, prevVersion); writeReceipt();
    stop(`the new release failed its checks; ${receipt.result}. The failed release ${name} is left on the server for inspection.`);
  }

  // only the live release stays (now that it is known to work, and only if it is still the live one)
  const all = listReleases(cfg, []), drop = currentRelease(cfg, "") === release ? all.filter((r) => r !== name) : [];
  if (drop.length) remote(cfg, `rm -rf -- ${drop.map((r) => q(`${releasesDir(cfg)}/${r}`)).join(" ")}`);
  receipt.pruned = drop;

  // (f) summary
  receipt.result = "live"; writeReceipt();
  // a whole release's dist/ is kept for the page releases after it
  if (checked && !version.page) say(cloneDist(dist, keptDist()) ? `  dist/ kept for page releases: ${keptDist()}` : `  dist/ could NOT be kept in ${keptDist()}: no page release until the next whole one`);
  const warn = checks.filter((c) => !c.ok && !c.required);
  say(`\ndeployed ${name} in ${secs(t0).toFixed(1)} s: ${cfg.publicUrl} serves version ${version.short}${version.page ? `, with the Norway page of ${version.page.revision}` : ""}`);
  say(`  previous release: ${previous ? previous.slice(releasesDir(cfg).length + 1) : "none"}; releases on the server: ${all.length - drop.length}${drop.length ? `, ${drop.length} other(s) deleted` : ""}`);
  say(`  server: ${receipt.server}`);
  if (checked?.forced.length) say(`  released in spite of failed check(s), named with --force-check: ${checked.forced.join(", ")}`);
  if (warn.length) say(`  ${warn.length} warning(s) about the server configuration: ${warn.map((c) => c.what).join("; ")}`);
  say(`  receipt: ${relative(ROOT, join(dist, "deploy-receipt.json"))}`);
  if (checked && !version.page) say("  still to do, once, when nothing else needs this computer: bun run check --walks --run-on (every component's links, moves, driving and model checks, about 25 minutes). What fails goes on the list with the component's name; the next release says it again");
  timeline("deploy", secs(t0), `${name} live at ${cfg.publicUrl}; ${checks.filter((c) => c.ok).length}/${checks.length} checks ok${checked?.forced.length ? `; FORCED past failed: ${checked.forced.join(", ")}` : ""}`);
}

if (import.meta.main) {
  const cfg = loadConfig();
  await doDeploy(cfg);
  process.exit(0);
}
