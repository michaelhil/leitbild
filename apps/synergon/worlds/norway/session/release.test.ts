// The page of a session as a release holds it (../release.ts): beside the visitor's page, told where the sessions are, with the grounds its
// sessions may name under their checksums. The visitor's page is told nothing of the sessions.
import { afterAll, expect, test } from "bun:test"; import { createHash } from "node:crypto"; import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { placeForEngine, placesWorkedIn } from "../../../packages/place/for-engine.ts"; import { buildNorway, PAGE, PUBLIC } from "../release.ts"; import { fileOf } from "./ground.ts"; import { handedOn } from "./told.ts";

const out = mkdtempSync(join(tmpdir(), "norway-release-")), dir = join(out, PAGE); afterAll(() => rmSync(out, { recursive: true, force: true }));
/** What a page of the release is told, and the script it loads. */
const pageOf = (name: string) => { const html = readFileSync(join(dir, name), "utf8"), told = JSON.parse(/<script>window\.PUBLIC=(\{.*?\})<\/script>/.exec(html)![1]!) as Record<string, unknown>, script = /<script type="module" src="([^"]+)"><\/script>/.exec(html)![1]!; return { told, script }; };

test("a release holds the page of a session beside the visitor's page: told where the sessions are, with each ground under its checksum", async () => {
  const said = await buildNorway(out); expect(said).toContain("the page of a session");
  const session = pageOf("session.html"), visitor = pageOf("index.html");
  // its own script, named by its content; the same files otherwise; and the site of the sessions, which the visitor's page is not told
  expect(session.script).toMatch(/^session\.[0-9a-f]{10}\.js$/); expect(existsSync(join(dir, session.script))).toBe(true); expect(session.script).not.toBe(visitor.script);
  expect(session.told.sessions).toBe(PUBLIC.sessions); expect(new URL(PUBLIC.sessions).pathname).toBe("/"); expect(PUBLIC.sessions.endsWith("/")).toBe(false);
  // where a page round it is asked who the person is: at the two addresses of Leitbild, each as a browser names an origin, and at no other
  expect(session.told.askedAt).toEqual(["https://leitbild.ai", "https://leitbild.app"]); expect(PUBLIC.askedAt).toContain(PUBLIC.sessions); for (const at of PUBLIC.askedAt) expect(new URL(at).origin).toBe(at);
  for (const own of ["sessions", "askedAt"]) expect(visitor.told).not.toHaveProperty(own); expect(session.told).not.toHaveProperty("line"); expect(visitor.told.line).toBe("/api/places/");
  for (const key of ["facts", "heights", "builder", "people", "atlas", "sets"]) expect(session.told[key]).toEqual(visitor.told[key]);
  // what the page hands on to the visitor's page of what it is told (./page.ts): all of it but the site of the sessions. So too the files of the places
  // with things of their own, each under the name the release gave it, which the release holds; left out, the page asked for places/<name>, which no
  // release holds (two 404 on the live site, 28 December 2026)
  const files = handedOn(session.told as { sessions: string; askedAt: string[]; sets: Record<string, string> }, 1, []); for (const own of ["sessions", "askedAt"]) expect(files).not.toHaveProperty(own); expect(files.sets).toEqual(session.told.sets as Record<string, string>); expect(Object.keys(files.sets).length).toBeGreaterThan(0);
  for (const key of Object.keys(session.told)) if (key !== "sessions" && key !== "askedAt") expect(files).toHaveProperty(key);
  expect(existsSync(join(dir, "places"))).toBe(false); for (const as of Object.values(files.sets)) expect(existsSync(as.startsWith("/") ? join(out, as) : join(dir, as))).toBe(true);
  // the script is the session's page and nothing of the lab (whose settings are kept for the tab); the visitor's has nothing of the session's
  const script = readFileSync(join(dir, session.script), "utf8"); expect(script).toContain("/letting-in"); expect(script).not.toContain("sessionStorage"); expect(readFileSync(join(dir, visitor.script), "utf8")).not.toContain("/letting-in");
  // every place that is worked in has its file where a session's ground looks for it, and the file is the one an engine reads
  const grounds = readdirSync(join(dir, "session-grounds")); expect(grounds.length).toBe(placesWorkedIn().length); expect(grounds.length).toBeGreaterThan(0);
  for (const id of placesWorkedIn()) { const file = placeForEngine(id)!, at = fileOf(`sha256:${file.sha256}`)!, text = readFileSync(join(dir, at), "utf8"); expect(text).toBe(file.text); expect(createHash("sha256").update(text).digest("hex")).toBe(file.sha256); }
}, 180_000);
