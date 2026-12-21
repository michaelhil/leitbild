// A deployed-mode restart using two disposable release folders and one data folder. The first release seeds the
// example and a session of it; the second is a later release that ships the same library under a new revision. The session, the
// seated operator's chair with its model's bytes, and the operator's eyes must survive, and the live-site checks of
// tools/deploy.ts must pass against the first release. What a release that drops an edition does to a scene is the
// library's rule of today (a scene follows it and says what went): server/unseen-edition.test.ts and the housekeeping tests.
import { copyFileSync, mkdtempSync, mkdirSync, readdirSync, symlinkSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveFolder, type startBuiltServer } from "../dist.ts";
import { verifySite } from "../deploy.ts";
import type { RoomRelease } from "../../shared/room.ts";
import { viewOf } from "../scene-read.ts";

export async function verifyRoomRestart(out: string, start: typeof startBuiltServer) {
  const tmp = mkdtempSync(join(tmpdir(), "room-release-restart-"));
  const data = join(tmp, "data"), next = join(tmp, "next");
  let server: Awaited<ReturnType<typeof start>> | undefined;
  try {
    const settings = {data, mode:"deployed" as const};
    server = await start(out, settings);
    const version = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
    const proxy = serveFolder(out, "/", {api:server.origin});
    try {
      const checks = await verifySite({host:"loopback",publicUrl:proxy.origin + "/",remoteRoot:"/unused"}, {
        version, glb:{path:"asset/" + version.model.asset + ".glb",bytes:version.model.bytes,sha256:version.model.sha256},wikiPages:["README.html"],
      });
      const failed = checks.filter(c=>c.required && !c.ok);
      if (failed.length) throw new Error(failed.map(c=>c.what + ": " + c.detail).join("; "));
    } finally {proxy.server.stop(true);}
    const read = async (path: string) => (await fetch(server!.origin + path)).json();
    // a session of the example: the room a visitor gets, which every command changes
    const { examples } = await read("/api/health");
    const id: string = (await (await fetch(server.origin + "/api/scenes/" + examples + "/sessions", { method: "POST", headers: { "x-synergon":"1", "content-type":"application/json" }, body: "{}" })).json()).session;
    const scene = await read("/api/scenes/" + id + "/state");
    const hosts: RoomRelease[] = (await read("/api/catalog")).releases;
    const placed = viewOf(scene, hosts);
    const seated = placed.people.find(p => p.seat !== undefined) as { id: string; seat: string };
    const chair = hosts.find(r => r.id === placed.byId.get(seated.seat)!.release)!;
    const eye = async () => {
      const result = await (await fetch(server!.origin + "/api/scenes/" + id + "/command", {
        method: "POST", headers: { "x-synergon":"1", "content-type":"application/json" },
        body: JSON.stringify({ id: "person.measure", args: { person: seated.id, to: { part:"wall-display", member:"floor" } } }),
      })).json();
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.result.metres;
    };
    const before = await eye(), bytes = await (await fetch(server.origin + chair.modelUrl)).arrayBuffer();
    if (!chair.modelUrl.startsWith("/api/library/") || !Number.isFinite(before)) throw new Error("release lacks immutable public URLs or solved eyes");
    await server.stop(); server = undefined;
    // No server file or GLB is modified: the next release is this one under a new revision, every file of it there (the
    // server reads some only when a scene is read: server/units.toml, server/common). server.js is a copy, so that it
    // finds its folder in the next release and not through a link back to this one.
    mkdirSync(join(next, "server"), {recursive:true});
    for (const entry of readdirSync(out)) if (!["server", "version.json"].includes(entry)) symlinkSync(join(out, entry), join(next, entry));
    for (const entry of readdirSync(join(out, "server"))) if (entry !== "server.js") symlinkSync(join(out, "server", entry), join(next, "server", entry));
    copyFileSync(join(out, "server", "server.js"), join(next, "server", "server.js"));
    const revision = version.revision + "-restart-check";
    writeFileSync(join(next, "version.json"), JSON.stringify({...version, revision}));
    server = await start(next, settings);
    if ((await read("/api/health")).revision !== revision) throw new Error("second server did not load the replacement release");
    const fresh = await read("/api/scenes/" + id + "/state"), again = (await read("/api/health")).examples;
    const url = (await read("/api/catalog")).releases.find((r:RoomRelease)=>r.id===chair.id)?.modelUrl;
    const after = await eye(), changed = [
      url !== chair.modelUrl && `the chair's model (${chair.modelUrl} → ${url})`,
      JSON.stringify(fresh) !== JSON.stringify(scene) && `its scene (${firstDifference(scene, fresh)})`,
      again !== examples && `the example (${examples} → ${again})`,
      before !== after && `the operator's eyes (${before} → ${after} m)`,
    ].filter(Boolean);
    if (changed.length) throw new Error("changed across restart: " + changed.join("; "));
    const response = await fetch(server.origin + url);
    if (!response.ok || !Buffer.from(await response.arrayBuffer()).equals(Buffer.from(bytes))) throw new Error("the chair's model did not keep its bytes across restart");
  } finally { await server?.stop(); rmSync(tmp, {recursive:true, force:true}); }
}

/** Where two answers first differ, as a path and both values, so that a failure says what changed. */
function firstDifference(a: unknown, b: unknown, path = ""): string {
  if (JSON.stringify(a) === JSON.stringify(b)) return "";
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = firstDifference((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], path + "/" + k);
      if (d) return d;
    }
  }
  return `${path || "/"}: ${JSON.stringify(a)?.slice(0, 120)} → ${JSON.stringify(b)?.slice(0, 120)}`;
}
