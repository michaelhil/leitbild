// What git says the program is made from (tools/source.ts): here, where it is, and in two made-up repositories: one that is the
// program, and one that holds it in apps/, beside another program and the packages it uses.
import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { extraWords, privateWordsFile } from "./banned.ts";
import { mainCheckout, placeOf, sourceCommit, sourceTree, uncommitted } from "./source.ts";
import { ROOT } from "./timeline.ts";

const T = realpathSync(mkdtempSync(join(tmpdir(), "synergon-source-")));
afterAll(() => rmSync(T, { recursive: true, force: true }));
const git = (dir: string, ...a: string[]) => { const r = Bun.spawnSync(["git", "-C", dir, ...a]); if (!r.success) throw new Error(a.join(" ") + ": " + r.stderr); return r.stdout.toString().trim(); };
const write = (dir: string, files: Record<string, string | object>) => { for (const [f, x] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof x === "string" ? x : JSON.stringify(x)); } };
const commit = (dir: string) => { git(dir, "add", "-A"); git(dir, "-c", "user.name=test", "-c", "user.email=test@localhost", "commit", "-q", "-m", "x"); };
function repository(name: string, files: Record<string, string | object>) { const dir = join(T, name); mkdirSync(dir); git(dir, "init", "-q"); write(dir, files); commit(dir); return dir; }

test("here: the tree of the program's files is the commit's when nothing is uncommitted, and the repository is left alone", () => {
  if (!placeOf()) return;   // an export without a repository
  const staged = git(ROOT, "diff", "--cached", "--name-only");
  expect(sourceTree("now")).toMatch(/^[0-9a-f]{40}$/); expect(git(ROOT, "diff", "--cached", "--name-only")).toBe(staged);
  expect(sourceTree("now") === sourceTree("commit")).toBe(uncommitted().length === 0);
});
describe("a repository that is the program", () => {
  test("everything in it counts; its tree is the commit's own", () => {
    const dir = repository("alone", { "package.json": { name: "program" }, "a.ts": "1", ".gitignore": "work/\n" });
    expect(placeOf(dir)).toEqual({ top: dir.replaceAll("\\", "/"), folder: "", files: ["."] }); expect(mainCheckout(dir)).toBe(dir);
    expect(sourceTree("commit", dir)).toBe(git(dir, "rev-parse", "HEAD^{tree}")); expect(sourceTree("now", dir)).toBe(sourceTree("commit", dir)!);
    write(dir, { "work/x": "ignored" }); expect(uncommitted(dir)).toEqual([]); expect(sourceTree("now", dir)).toBe(sourceTree("commit", dir)!);
    write(dir, { "b.ts": "new" }); expect(uncommitted(dir)).toEqual(["?? b.ts"]); const changed = sourceTree("now", dir);
    expect(changed).not.toBe(sourceTree("commit", dir)); commit(dir); expect(sourceTree("commit", dir)).toBe(changed);
  });
});
describe("a repository that holds the program beside another", () => {
  const files = { "package.json": { workspaces: ["apps/*", "packages/*"] }, "bun.lock": "{}", "README.md": "both", ".gitignore": "work/\n", "apps/other/package.json": { name: "other", dependencies: { c: "workspace:*" } }, "apps/other/a.ts": "1",
    "apps/program/package.json": { name: "program", dependencies: { "@x/a": "workspace:*", three: "1" } }, "apps/program/a.ts": "1",
    "packages/a/package.json": { name: "@x/a", dependencies: { b: "workspace:*" } }, "packages/b/package.json": { name: "b" }, "packages/c/package.json": { name: "c" } };
  test("its own folder, the packages it uses and the files that decide the install count, and nothing else", () => {
    const top = repository("house", files), dir = join(top, "apps/program"), tree = sourceTree("commit", dir);
    expect(placeOf(dir)).toEqual({ top: top.replaceAll("\\", "/"), folder: "apps/program", files: ["apps/program", "packages/a", "packages/b", "package.json", "bun.lock"] });
    expect(mainCheckout(dir)).toBe(dir); expect(sourceTree("now", dir)).toBe(tree!);
    write(top, { "apps/other/a.ts": "2", "README.md": "new", "packages/c/a.ts": "new" });
    const named = sourceCommit(dir); expect(named).toBe(git(top, "rev-parse", "--short", "HEAD"));
    expect(uncommitted(dir)).toEqual([]); expect(sourceTree("now", dir)).toBe(tree!); commit(top); expect(sourceTree("commit", dir)).toBe(tree!);
    expect(sourceCommit(dir)).toBe(named);   // a commit of another program's files names no new release of this one
    for (const f of ["apps/program/a.ts", "packages/b/a.ts", "bun.lock"]) { write(top, { [f]: "2" }); expect(uncommitted(dir).length).toBe(1); const now = sourceTree("now", dir); expect(now).not.toBe(sourceTree("commit", dir)); commit(top); expect(sourceTree("commit", dir)).toBe(now); }
  });
  test("a worktree of it finds the program's folder in the main checkout, and the private word list there", () => {
    const top = join(T, "house"), second = join(T, "second/apps/program"); git(top, "worktree", "add", "-q", "--detach", join(T, "second"));
    expect(mainCheckout(second)).toBe(join(top, "apps/program")); expect(extraWords(second)).toEqual([]);
    write(top, { "apps/program/.gitignore": "private/\n", "apps/program/private/banned-words.txt": "# one a line\nSecret Name\n\n" });
    expect(privateWordsFile(second)).toBe(join(top, "apps/program/private/banned-words.txt")); expect(extraWords(second + "/")).toEqual(["secret name"]);   // read once a program: another spelling of the folder reads it anew
  });
  test("the private check compares with the main checkout's private/, and says so where there is none", async () => {
    const { privateCopies } = await import("./dist.ts"), top = join(T, "house"), dist = join(T, "dist");
    write(dist, { "a.txt": "# one a line\nSecret Name\n\n", "wiki/b.txt": "public" });
    expect(privateCopies(dist, join(mainCheckout(join(T, "second/apps/program")), "private"))).toEqual({ copies: [join(dist, "a.txt")], compared: 1 });
    write(top, { "apps/program/private/banned-words.txt": "other" });
    expect(privateCopies(dist, join(top, "apps/program/private"))).toEqual({ copies: [], compared: 1 });
    for (const none of [join(top, "apps/other/private"), join(T, "nowhere")]) expect(privateCopies(dist, none)).toEqual({ missing: `no private/ found at ${none}, nothing compared` });
  });

  test("an export lying in another repository belongs to none", () => {
    const top = join(T, "house"); write(top, { "work/export/package.json": { name: "program" } });
    expect(placeOf(join(top, "work/export"))).toBeNull(); expect(mainCheckout(join(top, "work/export"))).toBe(join(top, "work/export")); expect(sourceTree("now", join(top, "work/export"))).toBeNull(); expect(uncommitted(join(top, "work/export"))).toEqual([]);
  });
});
