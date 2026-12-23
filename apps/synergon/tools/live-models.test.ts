// What a visitor sees does not change because another computer built it (tools/live-models.ts), against a live release made up here.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../generator/build.ts";
import { releaseInventory } from "../server/room-installed.ts";
import { editionSources } from "../server/room-library.ts";
import { keepLive, modelsLine } from "./live-models.ts";
import { ROOT } from "./timeline.ts";

const temp = mkdtempSync(join(tmpdir(), "synergon-live-models-")), made = join(temp, "made"), kept = join(temp, "live"), asset = "floor-box", version = "1", o = { asset, version, ...editionSources({ asset, version }) };
const model = join(made, asset + ".glb"), manifest = join(made, asset + ".manifest.json"), sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const git = (...args: string[]) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" }).stdout.trim();
// the commit before the generator last changed (none in a clone of one commit), and whether it is being changed now
const head = git("rev-parse", "HEAD"), before = git("rev-parse", "--verify", "--quiet", git("log", "-1", "--format=%H", "--", "generator/kit.ts") + "^"), dirty = !!git("status", "--porcelain", "--", "generator", "shared", "assets/" + asset, ":!generator/lift.ts", ":!generator/*.test.ts");
let glb: Buffer, told: Buffer, digest = "";
const release = (revision: string, id = asset) => writeFileSync(join(kept, "version.json"), JSON.stringify({ revision, server: { releases: [{ id: `${id}@${version}#${digest}`, digest }] } }));
const again = () => { const dir = mkdtempSync(join(temp, "build-")); cpSync(made, dir, { recursive: true }); return dir; };
beforeAll(async () => {
  expect((await build({ asset, ...editionSources({ asset, version }), outDir: made, quiet: true })).ok).toBe(true);
  // the same model as another computer would build it: other bytes
  glb = Buffer.concat([readFileSync(model), Buffer.from("else")]); const m = JSON.parse(readFileSync(manifest, "utf8")); m.glb.sha256 = sha(glb); m.glb.bytes = glb.length; told = Buffer.from(JSON.stringify(m));
  digest = releaseInventory(new Map([["model.glb", glb], ["manifest.json", told]])).digest; const at = join(kept, "server", "library", digest); mkdirSync(at, { recursive: true }); writeFileSync(join(at, "model.glb"), glb); writeFileSync(join(at, "manifest.json"), told);
}, 60_000);
afterAll(() => rmSync(temp, { recursive: true, force: true }));

test.skipIf(dirty)("a model whose sources are the live release's is the live one, byte for byte, and its lifted view names it", async () => {
  release(head); const dir = again(); expect(await keepLive(o, dir, kept)).toEqual({ kept: true });
  expect(readFileSync(join(dir, asset + ".glb")).equals(glb)).toBe(true); expect(readFileSync(join(dir, asset + ".manifest.json")).equals(told)).toBe(true); expect(readFileSync(join(dir, "lifted", asset, "build.toml"), "utf8")).toContain("sha256:" + sha(glb));
  expect(modelsLine({ server: { releases: [{ id: `${asset}@1#x`, digest }, { id: "desk@1#y", digest: "y" }] } }, kept)).toBe(`models: 1 are the live ones, byte for byte (${head}); 1 built here: desk@1`);
});
test("a new one, one of an unknown commit and one without a kept release stay as built here, and it is said why", async () => {
  const dir = again(), why = async () => { const r = await keepLive(o, dir, kept); return r.kept ? "kept" : r.why; };
  release(head, "desk"); expect(await why()).toBe("new"); release("0".repeat(40)); expect(await why()).toContain("is not in this repository");
  expect(await keepLive(o, dir, join(temp, "nowhere"))).toEqual({ kept: false, why: "no copy of the live release is kept here" }); expect(readFileSync(join(dir, asset + ".glb")).equals(readFileSync(model))).toBe(true);
});
test.skipIf(!before)("one made with another generator than the live release's stays as built here", async () => {
  release(before); const r = await keepLive(o, again(), kept); expect(!r.kept && r.why).toStartWith("changed: ");
});
test.skipIf(dirty)("a damaged copy stops the build", async () => {
  release(head); const at = join(kept, "server", "library", digest, "model.glb"); writeFileSync(at, "broken");
  try { await expect(keepLive(o, again(), kept)).rejects.toThrow("is damaged"); } finally { writeFileSync(at, glb); }
});
