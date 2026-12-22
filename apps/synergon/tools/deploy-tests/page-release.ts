// Local test of the Norway page released by itself (tools/deploy.ts --page), on a copy of the dist/ of `bun run dist` or SYNERGON_DIST_TEST_DIR.
// No row of `bun run check` starts it.
//   bun tools/deploy-tests/page-release.ts
// The releaser's side is a throwaway repository with this folder's files as they are now, so that commits can be made and a working tree is clean.
// The server's side is a folder: a stand-in `ssh` runs each remote command here, serveFolder (tools/dist.ts) stands for Caddy, and the dist/'s own
// server runs from the live link and is started again 2 s after it ends, as systemd does. No network beyond 127.0.0.1.
// On Windows, which lets no ordinary user make a symbolic link, the live link is a junction, and the stand-in `ssh` moves it in two steps.
import { spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { replaceRefusal } from "../deploy.ts";
import { serveFolder } from "../dist.ts";
import { distDigest, type CheckReceipt } from "../gate.ts";
import { mainCheckout } from "../source.ts";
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
const live = () => existsSync(current) ? basename(readlinkSync(current)) : "nothing", tail = (s: string) => s.trim().split("\n").slice(-6).join(" | ");

// ---- the releaser's side
copy(GIVEN, DIST);
const base = json(join(DIST, "version.json")) as Version;
mkdirSync(join(T, "bin")); mkdirSync(releases, { recursive: true });
run(["git", "clone", "-q", "-s", "-n", run(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], REPO), repo], T);
run(["git", "config", "core.autocrlf", "false"]); run(["git", "config", "core.longpaths", "true"]);
run(["git", "update-ref", "--no-deref", "HEAD", run(["git", "rev-parse", "HEAD"], REPO)]);
for (const f of run(["git", "ls-files", "-z", "-co", "--exclude-standard", "--", ".gitignore", "package.json", "tools", "worlds", "packages", "shared", "server", "generator", "viewer", "simulations", "assets/library.toml", "assets/manikin/params"], REPO).split("\0")) if (f && existsSync(join(REPO, f))) { mkdirSync(dirname(join(repo, f)), { recursive: true }); copyFileSync(join(REPO, f), join(repo, f)); }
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
async function deploy(how: "page" | "whole" | "page, put together already", dist?: string) {
  const script = join(T, "run.ts"), checked = JSON.stringify({ dist: { digest: distDigest(DIST) }, forced: [] });
  writeFileSync(script, `import { doDeploy, loadConfig, publish } from ${JSON.stringify(join(repo, "tools", "deploy.ts"))};\nawait ${how === "page" ? "doDeploy(loadConfig())" : `publish(loadConfig(), ${how === "whole" ? checked : "null"})`};\nprocess.exit(0);\n`);
  const p = Bun.spawn([process.execPath, script, "--config", config, ...(how === "whole" ? [] : ["--page"])], { cwd: repo, stdout: "pipe", stderr: "pipe", env: { ...process.env, ...(WINDOWS ? { SYNERGON_UNIX_TEST_DIR: join(T, "bin") } : { PATH: `${join(T, "bin")}:${process.env.PATH}` }), SYNERGON_AGENT: "deploy-test", SYNERGON_DIST_TEST_DIR: dist ?? "" } });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]), code = await p.exited;
  return { code, out: out + err, uploaded: /^  \$ rsync/m.test(out), refused: code !== 0 && /refusing to/.test(err) };
}
/** What differs between two folders, by `diff`. */
const differ = (a: string, b: string) => String(unix(["diff", "-rq", a, b], { encoding: "utf8" }).stdout).trim().split("\n").filter(Boolean);

try {
  console.log(`page release test (in ${T}, removed at the end)`);
  const first = commit("the files as they are now");

  step("1. a whole release goes live, and its dist/ is kept");
  const whole = await deploy("whole", DIST), wholeName = live();
  expect("live", whole.code === 0 && wholeName.endsWith(`Z-${base.revision}${base.dirty ? "-dirty" : ""}`), tail(whole.out));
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
  expect("live, under a name with both commits", page.code === 0 && pageName.endsWith(`-page-${second}`) && pageName.includes(`Z-${base.revision}`), tail(page.out));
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
  expect("switched back, and the one before passes its checks", live() === pageName && back.out.includes(`switched back to ${there(releases)}/${pageName} (which passes its checks)`), tail(back.out));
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
} finally {
  over = true; service?.kill(); await supervised; site.stop(true); inner.server.stop(true); for (const link of [join(T, "node_modules"), current]) try { unlinkSync(link); } catch { /* never made */ } if (!process.env.KEEP) rmSync(T, { recursive: true, force: true });   // the links first, so that nothing behind them goes
}
console.log(`page release test: ${pass} passed, ${fail} failed, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
process.exit(fail ? 1 : 0);
