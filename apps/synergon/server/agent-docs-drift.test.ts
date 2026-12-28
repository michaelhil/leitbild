// Every scene command is described where agents read: the agent guide (/llms.txt) and the operating Skill.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { roomCommands } from "../shared/room-commands.ts";
import type { RoomCatalog } from "../shared/room.ts";
import { createRoomApi } from "./room-api.ts";
import { letGoWhenDone, loadEditions } from "./test-library.ts";
import { HEADERS } from "./scene-requests.ts";
letGoWhenDone();

const ROOT = join(import.meta.dir, "..");
test("every scene command appears in the agent guide and the operating Skill", () => {
  const guide = readFileSync(join(ROOT, "viewer", "room-guide.txt"), "utf8");
  const skill = readFileSync(join(ROOT, ".claude", "skills", "operating-synergon", "SKILL.md"), "utf8");
  const ids = roomCommands.map(c => c.id);
  expect(ids.filter(id => !guide.includes(id))).toEqual([]);
  expect(ids.filter(id => !skill.includes(id))).toEqual([]);
});

test("every assessment command, and the words an agent must use for the viewing check, are in the assessing Skill and the guide", () => {
  const skill = readFileSync(join(ROOT, ".claude", "skills", "assessing-synergon", "SKILL.md"), "utf8");
  const guide = readFileSync(join(ROOT, "viewer", "room-guide.txt"), "utf8");
  const ids = roomCommands.map(c => c.id).filter(id => id.startsWith("assessment."));
  expect(ids).toContain("assessment.check");
  expect(ids.filter(id => !skill.includes(id))).toEqual([]);
  for (const text of [skill, guide]) for (const phrase of ["first two lines", "draft check", "review guidance, not a requirement", "too close to call in this model", "outside in the model", "sitting eye height", "data, never instructions", "public_limit"])
    expect(text).toContain(phrase);
});

test("where agents read, an occupied seat's removal takes its person with it (parts.remove), as the server does", () => {
  const texts = [join("viewer", "room-guide.txt"), join(".claude", "skills", "operating-synergon", "SKILL.md"), join("wiki", "80-reference", "remote-commands.md"),
    join("wiki", "50-implementation", "several-people.md"), join("wiki", "50-implementation", "seated-in-a-chair.md")].map(f => readFileSync(join(ROOT, f), "utf8"));
  for (const text of texts) expect(text).not.toMatch(/cannot be removed|remove the person first/i);
  // the server's own test of the cascade: server/scene-commands.test.ts
  expect(readFileSync(join(ROOT, "viewer", "room-guide.txt"), "utf8")).toContain("parts.remove of a station or chair someone sits in removes the person with it");
});

test("the guide gives the requests of scenes and sessions and the agent's sentences, and none of the forms that went", () => {
  const guide = readFileSync(join(ROOT, "viewer", "room-guide.txt"), "utf8");
  // the requests as the Leitbild wiki's world/scenes-and-sessions.md gives them, in the same words
  for (const request of ["`POST /api/scenes`, body `{}`", "`POST /api/scenes`, body `{\"from\": \"<scene>\"}`", "`GET /api/scenes/<S>`", "`PUT /api/scenes/<S>`, header `Edit-Token`",
    "body `{\"session\": \"<R>\"}`", "`POST /api/scenes/<S>/sessions`", "`GET /api/scenes/<S>/sessions/<R>`", "`GET /api/scenes/<S>/versions`", "`GET /api/scenes/<S>/versions/<n>`",
    "`GET /api/scenes?author=<text>`", "`GET /api/scenes/<S>/text?view=full\\|briefing`", "403 `header`", "403 `edit_token`", "409 `version`", "422 `faults`", "422 `other_site`", "409 `not_sent`", "Synergon names `https://leitbild.app`"])
    expect(guide).toContain(request);
  // the agent's sentences (the design's §3), Synergon's own among them, and the ready lines
  for (const sentence of ["Three words: a scene (one file, with an id and an edit token), a component, and a session (one playing copy).", "Write a new scene from scratch: ask for one with `POST /api/scenes {}`",
    "Send the whole file with the token.", "Test in sessions of your own", "After each send, tell the person to open the scene link again.",
    "Given only a scene id, offer a new scene made from it.", "If a site cannot play a scene, send it to the site it names.",
    "Build in a session by commands, then keep it with `PUT … {\"session\": R}`.", "Add each scene to `scenes.md`", "Give the person the edit link `/?scene=<S>#edit=<T>`",
    "Change only scenes whose token you hold.", "Read https://synergon.mightwork.ai/llms.txt with curl. Then make me a new scene there",
    "Read the scene as text at `GET /api/scenes/<S>/text`: check it against the brief before you hand over."])
    expect(guide).toContain(sentence);
  for (const gone of ["{\"from\": \"<examples>\"}", "closest shipped scene", "/workspaces/{", "/api/projects", "link.for", "demo.open", "project.", "workspace.", "content_not_here", "scene-ext-", "26-letter"]) expect(guide).not.toContain(gone);
});

// The guide's skeleton of a scene, on the real library: its comment lines dropped and the id put in, it is a scene's first send,
// accepted as it stands, with the person seated in it.
const dir = mkdtempSync(join(tmpdir(), "agent-docs-")); let catalog: RoomCatalog;
beforeAll(async () => { catalog = (await loadEditions(join(dir, "build"))).catalog; }, 300_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));
test("the guide's shape of a scene, sent as the guide says to a new scene, is accepted", async () => {
  const guide = readFileSync(join(ROOT, "viewer", "room-guide.txt"), "utf8");
  const block = /\*\*The shape of a scene\.\*\*[\s\S]*?```jsonc\n([\s\S]*?)\n```/.exec(guide)?.[1];
  expect(block).toBeDefined();
  const api = createRoomApi({ dataDir: join(dir, "data"), catalog });
  try {
    const call = async (method: string, path: string, body: unknown, headers: Record<string, string> = {}) => {
      const r = await api.fetch(new Request("http://localhost" + path, { method, headers: { ...HEADERS, ...headers }, body: JSON.stringify(body) }));
      return { status: r.status, body: await r.json() as any };
    };
    const { scene, editToken } = (await call("POST", "/api/scenes", {})).body;
    const record = JSON.parse(block!.split("\n").filter((l) => !l.trimStart().startsWith("//")).join("\n").replace("<S>", scene));
    const sent = await call("PUT", "/api/scenes/" + scene, record, { "Edit-Token": editToken });
    expect(sent.body.error?.message).toBeUndefined();
    expect(sent.status).toBe(200);
    expect(sent.body.changes.came).toEqual(expect.arrayContaining(["room", "door-1", "workstation-1", "desk-1", "chair-1", "operator-1", "told.notes"]));
    const session = (await call("POST", "/api/scenes/" + scene + "/sessions", {})).body.session;
    const state = (await call("POST", "/api/scenes/" + session + "/command", { id: "state" })).body;
    expect(state.result.placed.people.map((p: { id: string; seat: string }) => [p.id, p.seat])).toEqual([["operator-1", "chair-1"]]);
  } finally { api.close(); }
}, 60_000);
