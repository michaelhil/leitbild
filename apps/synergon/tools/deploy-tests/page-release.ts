// Local test of the way back (tools/deploy.ts): of the Norway page released by itself (--page), with the release's own server, and of a whole release
// (the five cases of switch-back.test.sh, which Windows cannot run), on a copy of the dist/ of `bun run dist` or SYNERGON_DIST_TEST_DIR.
// No row of `bun run check` starts it. It ends with 0 only when every way back was walked and every point passed; with 2 when it ended before
// its first switch, which says nothing about any way back.
//   bun tools/deploy-tests/page-release.ts
// The releaser's side is a throwaway repository with this folder's files as they are now, so that commits can be made and a working tree is clean.
// The server's side is a folder: a stand-in `ssh` runs each remote command here, serveFolder (tools/dist.ts) stands for Caddy, and the dist/'s own
// server runs from the live link and is started again 2 s after it ends, as systemd does. No network beyond 127.0.0.1.
// On Windows, which lets no ordinary user make a symbolic link, the live link is a junction, and the stand-in `ssh` moves it in two steps.
import { spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, copyFileSync, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { replaceRefusal } from "../deploy.ts";
import { serveFolder } from "../dist.ts";
import { distDigest, type CheckReceipt } from "../gate.ts";
import { mainCheckout, placeOf } from "../source.ts";
import { unix, WINDOWS } from "../unix.ts";
import type { Version } from "../version.ts";

const REPO = resolve(import.meta.dir, "../.."), GIVEN = resolve(process.env.SYNERGON_DIST_TEST_DIR || join(REPO, "dist")), T = realpathSync(mkdtempSync(join(tmpdir(), "page-release-")));
/** A folder's copy; a path as the server's side knows it. */
const copy = (from: string, to: string) => { if (WINDOWS) cpSync(from, to, { recursive: true }); else run(["cp", "-cR", from, to], T); }, there = (p: string) => WINDOWS ? String(unix(["cygpath", "-u", p], { encoding: "utf8" }).stdout).trim() : p;
/** A copy of the given dist/: a deploy writes its receipt into the folder it ships, and the given one is only read. */
const DIST = join(T, "dist"); if (!existsSync(join(GIVEN, "version.json"))) throw new Error(GIVEN + " holds no site: run bun run dist first");
const repo = join(T, "repo"), root = join(T, "srv", "synergon"), current = join(root, "current"), releases = join(root, "releases"), kept = join(T, "live-dist"), assembled = join(repo, "work", "page-dist");
let pass = 0, fail = 0;
const expect = (what: string, ok: boolean, detail = "") => { ok ? pass++ : fail++; console.log(`  ${ok ? "ok  " : "FAIL"} ${what}${ok || !detail ? "" : `: ${detail}`}`); };
const t0 = performance.now(), step = (what: string) => console.log(`${what}   [${((performance.now() - t0) / 1000).toFixed(0)} s]`);
function run(cmd: string[], cwd = repo) { const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd, encoding: "utf8" }); if (r.status !== 0) throw new Error(`${cmd.join(" ")}: ${r.stderr}`); return r.stdout.trim(); }
const json = (file: string) => JSON.parse(readFileSync(file, "utf8")), write = (file: string, value: unknown) => writeFileSync(file, JSON.stringify(value, null, 1) + "\n");
const liveOf = (link: string) => existsSync(link) ? basename(readlinkSync(link)) : "nothing", live = () => liveOf(current);
/** Of a program's words those that say why: its lines about an error or a refusal, then its last ones. */
const tail = (s: string) => { const l = s.trim().split("\n").map((x) => x.trim()).filter(Boolean); return [...new Set([...l.filter((x) => /error|cannot|refus|FAIL|STOP|no such/i.test(x)).slice(0, 4), ...l.slice(-4)])].join(" | "); };
/** How often a live link changed under a deploy, and which ways back were walked to their end in this run: without them it has tested none, however it ends. */
let switched = 0; const walked = new Map([["back to the release before a page release", false], ["back to the release before a whole release", false], ["no way back onto data that the release before cannot read", false]]);
/** A point without which the rest would say nothing: the run ends here. */
const must = (what: string, ok: boolean, detail = "") => { expect(what, ok, detail); if (!ok) throw new Error(`stopped at "${what}"`); };

// ---- the releaser's side
copy(GIVEN, DIST);
const base = json(join(DIST, "version.json")) as Version;
mkdirSync(join(T, "bin")); mkdirSync(releases, { recursive: true });
run(["git", "clone", "-q", "-s", "-n", run(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], REPO), repo], T);
run(["git", "config", "core.autocrlf", "false"]); run(["git", "config", "core.longpaths", "true"]);
run(["git", "update-ref", "--no-deref", "HEAD", run(["git", "rev-parse", "HEAD"], REPO)]);
// Every file of the program, as the release tool itself counts them (tools/source.ts placeOf: its own folder, asked of git); the packages it uses are
// found through node_modules, below. No list is kept here: one that was missed the wheel loader's model from 28 December 2026 on, and this test
// then ended before its first switch.
const place = placeOf(REPO); if (!place) throw new Error(REPO + " is in no repository");
const files = run(["git", "ls-files", "-z", "-co", "--exclude-standard", "--", "."], REPO).split("\0").filter((f) => f && existsSync(join(REPO, f)));
for (const f of files) { mkdirSync(dirname(join(repo, f)), { recursive: true }); copyFileSync(join(REPO, f), join(repo, f)); }
mkdirSync(join(repo, "private")); writeFileSync(join(repo, "private", "stand-in.txt"), "a private file of the releaser\n");   // a release compares what it ships with private/ (ignored, as here)
if (WINDOWS) copy(join(mainCheckout(REPO), "work", "tools", "rsync"), join(repo, "work", "tools", "rsync"));   // which Windows lacks (tools/unix.ts)
symlinkSync(realpathSync(join(REPO, "node_modules")), join(T, "node_modules"), "junction");   // beside the repository, where the search for a package ends: a link inside it would be a change
const commit = (message: string) => { run(["git", "add", "-A"]); run(["git", "-c", "user.name=test", "-c", "user.email=test@localhost", "commit", "-q", "--allow-empty", "-m", message]); return run(["git", "rev-parse", "--short", "HEAD"]); };
/** A receipt of `check --worlds` of the commit, as tools/check.ts leaves it. */
let checks = 0;
const worlds = (result: CheckReceipt["result"]) => { const tree = run(["git", "rev-parse", "HEAD^{tree}"]), dir = join(repo, "work", "check-receipts"); mkdirSync(dir, { recursive: true }); write(join(dir, `20261220T00000${checks++}Z-part-${result}.json`), { format: 1, result, complete: false, tree, treeAtEnd: tree, command: "check --worlds", started: "2026-12-20T00:00:00Z", seconds: 40 }); };
writeFileSync(join(T, "bin", "ssh"), `#!/bin/bash
while [[ "$1" == -* ]]; do [[ "$1" == -o ]] && shift; shift; done   # options; then the host; the rest is the command
shift; cmd="$*"
if [[ -n "\${WINDIR:-}" && "$cmd" =~ ^ln\\ -sfn\\ ([^\\ ]+)\\ [^\\ ]+\\ \\&\\&\\ mv\\ -T\\ [^\\ ]+\\ ([^\\ ]+)$ ]]; then
  to=$(cygpath -w "\${BASH_REMATCH[1]}") link=$(cygpath -w "\${BASH_REMATCH[2]}")
  MSYS_NO_PATHCONV=1 cmd /c "(if exist $link rmdir $link) & mklink /J $link $to" >/dev/null; exit
fi
if mv --version 2>/dev/null | grep -q GNU; then exec /bin/sh -c "$cmd"; else exec /bin/sh -c "\${cmd//mv -T /mv -h }"; fi
`); chmodSync(join(T, "bin", "ssh"), 0o755);

// ---- the server's side
const free = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response() }), port = free.port; free.stop(true);
let service: ReturnType<typeof Bun.spawn> | undefined, over = false;
const supervised = (async () => { while (!over) {
  if (existsSync(join(current, "server", "server.js"))) { service = Bun.spawn([process.execPath, join(current, "server", "server.js"), "--mode", "deployed", "--port", String(port), "--host", "127.0.0.1", "--data", join(T, "data")], { cwd: T, stdout: Bun.file(join(T, "server.log")), stderr: "inherit" }); await service.exited; }
  if (!over) await Bun.sleep(2000);
} })();
const inner = serveFolder(current, "/", { api: `http://127.0.0.1:${port}` });
/** The site; of a release whose name is `broken` it does not hand out the wiki's start page. */
let broken = "";
const site = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (q) => { const u = new URL(q.url); return broken && u.pathname === "/wiki/" && live() === broken ? new Response("no", { status: 404 }) : fetch(inner.origin + u.pathname + u.search, { headers: q.headers, redirect: "manual" }); } });
const config = join(T, "test.config.json"); write(config, { host: "fakehost", remoteRoot: there(root), publicUrl: `http://127.0.0.1:${site.port}/` });

/** Runs a deploy of the throwaway repository against the stand-in: the whole of \`--page\`, or only what follows the local steps, of a given folder. */
async function deploy(how: "page" | "whole" | "whole, no receipt" | "page, put together already", dist?: string, conf = config, link = current) {
  const before = liveOf(link), script = join(T, "run.ts"), checked = JSON.stringify({ dist: { digest: distDigest(DIST) }, forced: [] });
  writeFileSync(script, `import { doDeploy, loadConfig, publish } from ${JSON.stringify(join(repo, "tools", "deploy.ts"))};\nawait ${how === "page" ? "doDeploy(loadConfig())" : `publish(loadConfig(), ${how === "whole" ? checked : "null"})`};\nprocess.exit(0);\n`);
  const p = Bun.spawn([process.execPath, script, "--config", conf, ...(how.startsWith("whole") ? [] : ["--page"])], { cwd: repo, stdout: "pipe", stderr: "pipe", env: { ...process.env, ...(WINDOWS ? { SYNERGON_UNIX_TEST_DIR: join(T, "bin") } : { PATH: `${join(T, "bin")}:${process.env.PATH}` }), SYNERGON_AGENT: "deploy-test", SYNERGON_DIST_TEST_DIR: dist ?? "" } });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]), code = await p.exited;
  // the tool prints each command before it runs it: a link that changed, or one that changed and went back
  if (liveOf(link) !== before || /\n── switching back to /.test(out)) switched++;
  return { code, out: out + err, uploaded: /^  \$ rsync/m.test(out), refused: code !== 0 && /refusing to/.test(err) };
}
/** What differs between two folders, by `diff`. */
const differ = (a: string, b: string) => String(unix(["diff", "-rq", a, b], { encoding: "utf8" }).stdout).trim().split("\n").filter(Boolean);

// ---- a whole release: a folder of its own for the server's side, with releases made up from the given dist/, and a stand-in for the Synergon server
const W = join(T, "whole"), wRoot = join(W, "srv", "synergon"), wCurrent = join(wRoot, "current"), wReleases = join(wRoot, "releases"), wConfig = join(W, "test.config.json"), wNew = join(W, "new"), SCENE = "7a2d3b4f-6c8e-4dab-9f10-2b3c4d5e6f70";
/** The dist/ under another version.json: hard links, so that it costs nothing and what a deploy deletes is only the link. */
function madeUp(dir: string, revision: string, more: Record<string, unknown> = {}, o: { server?: boolean; today?: boolean } = {}) {
  const link = (from: string, to: string) => { mkdirSync(to, { recursive: true }); for (const f of readdirSync(from)) { const a = join(from, f), b = join(to, f); if (statSync(a).isDirectory()) link(a, b); else if (from !== DIST || !["version.json", "deploy-receipt.json"].includes(f)) linkSync(a, b); } };
  rmSync(dir, { recursive: true, force: true }); link(DIST, dir);
  // what it reads and writes is what its case says, never what the given dist/ happens to list
  const v = { ...structuredClone(base), revision, dirty: false, short: "test " + revision, reads: [], writes: [], page: undefined } as Record<string, any>;
  if (o.server === false) delete v.server;
  // the form before rooms were made of parts: no command list, the flat format word
  else if (o.today) { delete v.server.commands; v.server.format = "synergon-room/2"; }
  write(join(dir, "version.json"), { ...v, ...more });
}
/** Only the release `OLD` on the server, and live. */
const OLD = "20261120T000000Z-1111111", pointTo = (name: string) => { try { unlinkSync(wCurrent); } catch { /* the first */ } symlinkSync(join(wReleases, name), wCurrent, "junction"); };
function startFrom(more: Record<string, unknown>, o: { server?: boolean; today?: boolean } = {}) { rmSync(wReleases, { recursive: true, force: true }); mkdirSync(wReleases, { recursive: true }); madeUp(join(wReleases, OLD), "1111111", more, o); pointTo(OLD); }
/** Uploads a new release with a server over the live one; `broken` makes the stand-in answer its health with 404. */
async function deployNew(revision: string, more: Record<string, unknown>) {
  madeUp(wNew, revision, more); const r = await deploy("whole, no receipt", wNew, wConfig, wCurrent), told = join(wNew, "deploy-receipt.json");
  return { ...r, live: liveOf(wCurrent), on: readdirSync(wReleases).sort(), receipt: existsSync(told) ? readFileSync(told, "utf8") : "", at: (what: RegExp) => { const l = r.out.split(/\r?\n/).findIndex((x) => what.test(x)); return l < 0 ? Infinity : l; } };
}
const SWITCH = /^ {2}\$ ssh .*ln -sfn/, READS = ["content", "layers"];
async function wholeRelease() {
  mkdirSync(wReleases, { recursive: true });
  const said = () => json(join(wCurrent, "version.json"));
  const api = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (q) => {
    const path = new URL(q.url).pathname, v = said();
    if (path === "/api/health" && v.broken) return new Response("a release that fails its checks", { status: 404 });
    // the release switched back to (1111111) answers as the server of e8c2690 (2026-12-09), the release before the stored data names its releases: without
    // selfCheck.loses and library.releases, which the checks then name as not reported. A release deployed must report every count, and names its example.
    if (path === "/api/health") return Response.json({ ok: true, revision: v.revision, mode: "public", public: true, format: v.server?.format, ...(v.revision === "1111111"
      ? { library: { editions: 12, kept: 0, skipped: { editions: 0, receipts: 0 }, repaired: 0 }, store: { skipped: { projects: 0, scenes: 0, workspaces: 0, embedded: 0 }, selfCheck: { unreadable: 0, missingEdition: 0, done: true } } }
      : { examples: SCENE, library: { releases: { releases: 12, skipped: 0 } }, store: { skipped: { scenes: false }, selfCheck: { unreadable: false, missingEdition: false, readOnly: false, loses: false, round: 0, done: true } } }) });
    if (path === "/api/scenes/" + SCENE) return Response.json({ arranged: { id: SCENE }, told: { version: 0 } }, { headers: { "access-control-allow-origin": "*" } });
    if (path === `/api/scenes/${SCENE}/meta`) return Response.json({ id: SCENE, name: "Control room", version: 0, liveConnections: 0 });
    if (path === "/api/catalog") return Response.json({ releases: (v.server?.releases ?? []).map((r: { digest: string }) => ({ ...r, modelUrl: `/api/library/${r.digest}/model.glb` })) });
    if (path === "/api/commands") return Response.json({ commands: (v.server?.commands ?? ["instances.move", "assessment.run"]).map((id: string) => ({ id })) });
    return new Response("no", { status: 404 });
  } }), at = serveFolder(wCurrent, "/", { api: `http://127.0.0.1:${api.port}` });
  write(wConfig, { host: "fakehost", remoteRoot: there(wRoot), publicUrl: at.origin + "/" });
  try {
    step("6. a good whole release: live, its receipt not uploaded, and the way back was asked before the switch");
    startFrom({ reads: READS }, { today: true });
    for (const [name, revision] of [["20261101T000000Z-0000001", "0000001"], ["20261110T000000Z-0000002", "0000002"]] as const) madeUp(join(wReleases, name), revision);
    mkdirSync(join(wReleases, "not-a-release"));
    const good = await deployNew("2222222", { built: "2026-12-02T10:00:00Z" }), goodName = "20261202T100000Z-2222222";
    must("exit 0 and live", good.code === 0 && good.live === goodName, tail(good.out));
    expect("the previous release's version.json is read before the switch", good.at(/^ {2}\$ ssh .*cat .*version\.json/) < good.at(SWITCH));
    // Windows' ssh cannot share a login: there the release starts its commands a minute apart (tools/deploy.ts APART_MS)
    const logins = good.out.split(/\r?\n/).filter((l) => /^ {2}\$ (ssh|rsync) /.test(l)), shared = logins.filter((l) => /ControlMaster=auto.*ControlPath=.*ControlPersist=/.test(l));
    if (WINDOWS) console.log("  left out on Windows, whose ssh cannot: every command and the upload share one login"); else expect("every command and the upload share one login", logins.length >= 9 && shared.length === logins.length);
    expect("the deploy receipt stays on this machine", good.receipt !== "" && !existsSync(join(wReleases, goodName, "deploy-receipt.json")));
    expect("every other release folder is deleted, the one before it too, and nothing else", good.on.join() === [goodName, "not-a-release"].join(), good.on.join());
    expect("the receipt names them", ["20261101T000000Z-0000001", "20261110T000000Z-0000002", OLD].every((n) => JSON.parse(good.receipt || "{}").pruned?.includes(n)));

    step("7. a whole release that fails, over one of the form before: switched back, the commands checked by the target's own version.json");
    startFrom({ reads: READS }, { today: true });
    const back = await deployNew("3333333", { built: "2026-12-02T11:00:00Z", broken: true, reads: [...READS, "scene-3"] });
    expect("it was live, and failed", back.at(/^── switch .*current → 20261202T110000Z-3333333/) < Infinity && /FAIL server: api\/health/.test(back.out) && back.code !== 0, tail(back.out));
    const home = back.live === OLD && back.out.includes(`switched back to ${there(wReleases)}/${OLD} (which passes its checks)`);
    expect("the previous release is live again and passes its checks, also when the failed one reads something new that it does not write yet (the reader ships first)", home, tail(back.out));
    expect("it passes its command check without a list (instances.move)", /ok {3}server: public scene command catalogue/.test(back.out));
    expect("nothing is deleted after a failed deploy", back.on.length === 2, back.on.join());
    walked.set("back to the release before a whole release", home && back.code !== 0);

    step("8. a whole release that fails and may have written what the previous one cannot read: NOT switched back");
    /** The release stays live, says so before it is switched to, and says why at the end and in its receipt. */
    const stays = async (revision: string, built: string, name: string, word: string, reads: string[], writes: string[]) => {
      const r = await deployNew(revision, { built, broken: true, reads, writes });
      const stood = r.live === name && r.code !== 0 && /FAIL server: api\/health/.test(r.out) && !/── switching back to /.test(r.out);
      expect("exit non-zero, the new release stays live", stood, `live ${r.live}, exit ${r.code}: ${tail(r.out)}`);
      expect("said before the switch", r.at(/NO WAY BACK/) < r.at(SWITCH) && r.at(SWITCH) < Infinity);
      expect("says why, and the receipt too", r.out.includes(`refusing to switch back: the new release ${name} writes ${word} into stored data and ${OLD} cannot read it`) && r.receipt.includes("NOT switched back"));
      expect("nothing is deleted after a failed deploy", r.on.length === 2, r.on.join());
      return stood;
    };
    startFrom({ reads: READS });
    const third = await stays("4444444", "2026-12-02T12:00:00Z", "20261202T120000Z-4444444", "scene-3", [...READS, "scene-3"], [...READS, "scene-3"]);

    step("9. the first release with a server fails, over one without: switched back all the same");
    startFrom({ reads: READS }, { server: false });
    const first = await deployNew("5555555", { built: "2026-12-02T13:00:00Z", broken: true });
    expect("exit non-zero, the previous release live again", first.code !== 0 && first.live === OLD && first.out.includes("(which passes its checks)"), tail(first.out));

    step("10. the release of several rooms (reads and writes rooms at once) fails over one that reads nothing new: NOT switched back");
    startFrom({});
    const rooms = await stays("6666666", "2026-12-02T14:00:00Z", "20261202T140000Z-6666666", "rooms", ["rooms"], ["rooms"]);
    walked.set("no way back onto data that the release before cannot read", third && rooms);
  } finally { at.server.stop(true); api.stop(true); try { unlinkSync(wCurrent); } catch { /* never made */ } }
}

// ---- the page released by itself
async function pageRelease() {

  step("1. a whole release goes live, and its dist/ is kept");
  const whole = await deploy("whole", DIST), wholeName = live();
  must("live", whole.code === 0 && wholeName.endsWith(`Z-${base.revision}${base.dirty ? "-dirty" : ""}`), tail(whole.out));
  expect("kept byte for byte, with the digest its whole check gave", distDigest(kept) === distDigest(DIST) && json(join(kept, "deploy-receipt.json")).check.dist.digest === distDigest(DIST));

  step("2. a page release is refused, and nothing is uploaded");
  const refusal = async (what: string, why: RegExp) => { const r = await deploy("page"); expect(what, r.refused && why.test(r.out) && !r.uploaded && live() === wholeName, tail(r.out)); };
  const html = join(repo, "worlds", "norway", "page.html"), changed = "<!-- the page of this commit -->";
  appendFileSync(html, changed + "\n"); worlds("passed");
  await refusal("with uncommitted changes", /uncommitted changes/);
  const second = commit("a change of the page");
  await refusal("without a receipt of check --worlds of this commit", /no receipt of a `check --worlds`/);
  worlds("passed"); worlds("failed");
  await refusal("when the last check --worlds of this commit failed", /`check --worlds` of .* failed/);
  worlds("passed"); appendFileSync(join(kept, "llms.txt"), " ");
  await refusal("when the kept dist/ has changed by one byte", /not byte for byte/);
  renameSync(kept, kept + ".away");
  await refusal("without a kept dist/", /missing/);
  mkdirSync(kept); write(join(kept, "version.json"), base); write(join(kept, "deploy-receipt.json"), { check: { dist: { digest: distDigest(kept) } } });
  await refusal("when the page check fails in the folder that would ship (here one without a server)", /the page check failed/);
  rmSync(kept, { recursive: true }); copy(DIST, kept); write(join(kept, "deploy-receipt.json"), { check: { dist: { digest: distDigest(DIST) } } });

  step("3. a page release goes live");
  const page = await deploy("page"), pageName = live(), up = join(releases, pageName), version = existsSync(join(up, "version.json")) ? json(join(up, "version.json")) as Version : base;
  must("live, under a name with both commits", page.code === 0 && pageName.endsWith(`-page-${second}`) && pageName.includes(`Z-${base.revision}`), tail(page.out));
  expect("version.json: the whole release's own, and the page's commit", version.page?.revision === second && JSON.stringify({ ...version, page: undefined }) === JSON.stringify(base));
  const other = differ(DIST, up).filter((l) => !/version\.json|worlds[/\\]norway|Only in .*: deploy-receipt\.json/.test(l));
  expect("every file outside worlds/norway/ is the whole release's", other.length === 0, other.join("; "));
  expect("the page is this commit's", readFileSync(join(up, "worlds", "norway", "index.html"), "utf8").includes(changed) && !readFileSync(join(DIST, "worlds", "norway", "index.html"), "utf8").includes(changed));
  expect("the checks waited until the old server had ended", /ok   server: the one before the switch has ended.*HTTP 502[\s\S]*ok   server: api\/health reports revision/.test(page.out));
  expect("only it is left on the server", readdirSync(releases).join() === pageName);
  expect("the kept dist/ is still the whole release's", distDigest(kept) === distDigest(DIST));

  step("4. a page release whose live checks fail: the one before is live again");
  const again = json(join(assembled, "version.json")); again.page.built = "2026-12-31T00:00:00Z"; write(join(assembled, "version.json"), again); broken = `20261231T000000Z-${base.revision}${base.dirty ? "-dirty" : ""}-page-${second}`;
  const back = await deploy("page, put together already");
  expect("it was live, and failed", new RegExp(`switch .*current → ${broken.replace(/[.+]/g, "\\$&")}`).test(back.out) && /FAIL wiki start page/.test(back.out) && back.code !== 0, tail(back.out));
  const home = live() === pageName && back.out.includes(`switched back to ${there(releases)}/${pageName} (which passes its checks)`); walked.set("back to the release before a page release", home && back.code !== 0);
  expect("switched back, and the one before passes its checks", home, tail(back.out));
  expect("those waited for the failed release's server to end, too", back.out.split("ok   server: the one before the switch has ended").length === 3);
  broken = "";

  step("5. what may not replace the live page is refused before the upload");
  const old = await deploy("whole", DIST);
  expect("a whole release without the live page's commit", old.refused && !old.uploaded && live() === pageName && old.out.includes(`the live Norway page is of commit ${second}, which is not in ${base.revision}`), tail(old.out));
  write(join(assembled, "version.json"), { ...again, built: "2026-01-01T00:00:00Z", page: { ...again.page, built: "2026-12-31T00:00:01Z" } });
  const strange = await deploy("page, put together already");
  expect("a page on a kept dist/ that is not what is live", strange.refused && !strange.uploaded && live() === pageName && /is not the one whose dist\/ is kept/.test(strange.out), tail(strange.out));
  const of = (revision: string, page?: string): Version => ({ ...base, revision, ...(page ? { page: { revision: page, built: "" } } : {}) }), third = commit("after it");
  const holds = (c: string, by: string) => spawnSync("git", ["-C", repo, "merge-base", "--is-ancestor", c, by]).status === 0, refused = (next: Version, on: Version) => replaceRefusal(next, on, holds) !== null;
  expect("a whole release with the live page's commit may go", !refused(of(third), of(first, second)));
  expect("a whole release over a whole one may be older, to go back", !refused(of(first), of(third)));
  expect("a page with the live page's commit may go; one without it may not", !refused(of(first, third), of(first, second)) && refused(of(first, second), of(first, third)));
  expect("nor a page without the commit of the live whole release", refused(of(third, second), of(third)) && !refused(of(second, third), of(second)));
}

const ended: string[] = [], part = async (what: string, body: () => Promise<void>) => { try { await body(); } catch (e) { const why = (e instanceof Error ? e.message : String(e)).split("\n")[0]!; ended.push(`${what} ended early: ${why}`); console.log(`  FAIL ${ended.at(-1)}`); } };
let first = "";
try {
  console.log(`release test (in ${T}, removed at the end)`);
  await part("the start", async () => {
    first = commit("the files as they are now"); step(`0. the release tool loads in the throwaway repository (${files.length} files of the program)`);
    const r = spawnSync(process.execPath, ["-e", `await import(${JSON.stringify(join(repo, "tools", "deploy.ts"))})`], { cwd: repo, encoding: "utf8" }); must("it loads", r.status === 0, tail(r.stdout + r.stderr));
  });
  // each half has a server's side of its own: one that ends early does not take the other with it
  if (!ended.length) { await part("the page release", pageRelease); await part("the whole release", wholeRelease); }
} finally {
  over = true; service?.kill(); await supervised; site.stop(true); inner.server.stop(true); for (const link of [join(T, "node_modules"), current]) try { unlinkSync(link); } catch { /* never made */ } if (!process.env.KEEP) rmSync(T, { recursive: true, force: true });   // the links first, so that nothing behind them goes
}
const untested = [...walked].filter(([, done]) => !done).map(([what]) => what), seconds = ((performance.now() - t0) / 1000).toFixed(0);
if (!switched) console.log(`\nNOT TESTED: this run ended before its first switch, so it says NOTHING about the way back, of a page or of a whole release.\n  ${ended.join("\n  ")}`);
else for (const what of untested) console.log(`\nNOT TESTED, or it failed: ${what}`);
console.log(`release test: ${pass} passed, ${fail} failed, ${switched} deploys switched, ${walked.size - untested.length} of ${walked.size} ways back walked, ${seconds} s`);
process.exit(!switched ? 2 : fail || ended.length || untested.length ? 1 : 0);
