// Command-line client for the same command catalogue and scene writer as the viewer. A scene command needs --scene (an
// id, or a link /?scene=<S>, /?scene=<S>&session=<R> or /?scene=<S>#edit=<T>); a change to a scene, not a session, needs
// its edit token (--edit-token, or the #edit= of the link).
import { at } from "../server/scene-requests.ts";
const words = process.argv.slice(2);
function option(key: string): string | undefined {
  const at = words.indexOf(key);
  if (at < 0) return;
  const [, value] = words.splice(at, 2);
  if (!value || value.startsWith("--")) throw new Error(key + " requires a value");
  return value;
}
const ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

async function main() {
  const suppliedBase = option("--server") ?? process.env.RIG_URL;
  const scene = option("--scene") ?? process.env.RIG_SCENE;
  const revision = option("--expected-version");
  const url = scene && /^https?:\/\//.test(scene) ? new URL(scene) : undefined;
  const base = new URL(suppliedBase ?? url?.origin ?? "http://127.0.0.1:4173");
  if (url && url.origin !== base.origin) throw new Error("Scene link and server refer to different installations");
  if (revision !== undefined && !/^\d+$/.test(revision)) throw new Error("Expected a non-negative integer for --expected-version");
  const token = option("--edit-token") ?? (url ? /^#edit=([^&]+)$/.exec(url.hash)?.[1] : undefined);
  const [command, arg, ...extra] = words;
  if (extra.length) throw new Error("Unexpected arguments: " + extra.join(" "));
  if (!command || command === "--help") {
    console.log([
      "bun run rig list                          the scene command catalogue",
      "bun run rig script <file.toml> [--server URL]   run a scene script into a new scene (it prints the scene's edit link)",
      "bun run rig <command> [JSON] --scene <scene id or link> [--edit-token T] [--server URL] [--expected-version N]",
    ].join("\n"));
    return;
  }
  const request = async (path: string, body?: object) => {
    const response = await fetch(new URL(path, base), body ? { method: "POST", headers: { "content-type": "application/json", "X-Synergon": "1", ...(token ? { "Edit-Token": token } : {}) }, body: JSON.stringify(body) } : undefined);
    const data = await response.json();
    if (!response.ok || data.ok === false) throw new Error(JSON.stringify(data.error ?? data));
    return data;
  };
  if (command === "script") {
    if (!arg) throw new Error("Usage: bun run rig script <file.toml> [--server URL]");
    const { runScript } = await import("./scene-script.ts");
    const done = await runScript(Bun.TOML.parse(await Bun.file(arg).text()), at(base.origin), base.origin);
    return { ...done, view: new URL(done.view, base).href, edit: new URL(done.edit, base).href };
  }
  if (command === "list") return request("/api/commands");
  if (!scene) throw new Error("Choose --scene with a scene id or link.");
  const id = url ? (url.searchParams.get("session") ?? url.searchParams.get("scene")) : scene;
  if (!id || !(ID.test(id) || /^[a-z0-9][a-z0-9-]{0,63}$/.test(id))) throw new Error("Expected a Synergon scene id or a link such as /?scene=<scene id>");
  return request("/api/scenes/" + id + "/command", { id: command, args: arg ? JSON.parse(arg) : {}, ...(revision === undefined ? {} : {expectedVersion: Number(revision)}) });
}
try {
  const result = await main();
  if (result !== undefined) console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1;
}
export {};
