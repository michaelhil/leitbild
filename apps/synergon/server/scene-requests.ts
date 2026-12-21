// For tests and tools: scenes and sessions made through the requests both sites answer (the Leitbild wiki's
// world/scenes-and-sessions.md), on a server's fetch or on an address.
import type { Written } from "../shared/scene-reader.ts";

export type Fetch = (req: Request) => Response | Promise<Response>;
export const HEADERS = { "Content-Type": "application/json", "X-Synergon": "1" } as const;
/** A request on a fetch at `base` (an origin), as the site's own page sends it. */
export const ask = (fetch: Fetch, base: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  Promise.resolve(fetch(new Request(base + path, { method, headers: { ...HEADERS, ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) })));
const ok = async (r: Response, what: string) => { if (!r.ok) throw new Error(what + ": " + r.status + " " + await r.text()); return r.json() as Promise<any>; };

/** A new scene, and when a record is given its first send: the record under the scene's own id. */
export async function newScene(fetch: Fetch, record?: Written, base = "http://localhost"): Promise<{ scene: string; token: string }> {
  const made = await ok(await ask(fetch, base, "POST", "/api/scenes", {}), "new scene");
  if (record) await ok(await ask(fetch, base, "PUT", "/api/scenes/" + made.scene, { arranged: { ...record.arranged, id: made.scene }, told: { ...record.told, version: 0 } }, { "Edit-Token": made.editToken }), "first send");
  return { scene: made.scene, token: made.editToken };
}
/** A fresh session of a scene: its id. */
export async function newSession(fetch: Fetch, scene: string, base = "http://localhost", body: object = {}): Promise<string> {
  return (await ok(await ask(fetch, base, "POST", "/api/scenes/" + scene + "/sessions", body), "session")).session;
}
/** A fresh session of the installation's furnished example: what a visitor opening the demo gets. */
export async function exampleSession(fetch: Fetch, base = "http://localhost"): Promise<string> {
  const { examples } = await ok(await fetch(new Request(base + "/api/health")), "health");
  return newSession(fetch, examples, base);
}
/** A session of a scene first sent as `record`: a room of the test's own that every command may change without a token. */
export async function sessionOf(fetch: Fetch, record: Written, base = "http://localhost"): Promise<string> {
  return newSession(fetch, (await newScene(fetch, record, base)).scene, base);
}
/** A fetch at an address (a running server). */
export const at = (origin: string): Fetch => req => globalThis.fetch(new Request(req.url.replace(/^https?:\/\/[^/]+/, origin), req));
