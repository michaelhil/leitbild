// bun test viewer/src — the edit link's token goes with every command the page posts, and only there.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { commandHeaders, editing, editWith, EDIT_REFUSED, refusalText } from "./edit-link.ts";

test("a session's commands carry no token; at the edit link every command carries it", () => {
  expect(editing()).toBe(false);
  expect(commandHeaders()).toEqual({ "Content-Type": "application/json", "X-Synergon": "1", "X-Synergon-Client": "person" });
  editWith("7c6b5a4f-3e2d-4c1b-9a0f-8e7d6c5b4a3f");
  expect(editing()).toBe(true);
  expect(commandHeaders()["Edit-Token"]).toBe("7c6b5a4f-3e2d-4c1b-9a0f-8e7d6c5b4a3f");
  editWith("");
});

test("every command the page posts takes its headers from commandHeaders", () => {
  // a file that writes X-Synergon itself posts something the edit token would miss; the viewers' reports (room-frames.ts, …/seen)
  // change no scene, and a session start (scene-address.ts) needs no token
  const here = import.meta.dir, own = new Set(["edit-link.ts", "room-frames.ts", "scene-address.ts"]);
  const by = readdirSync(here).filter(f => f.endsWith(".ts") && !f.endsWith(".test.ts") && !own.has(f))
    .filter(f => /["']X-Synergon["']/i.test(readFileSync(join(here, f), "utf8")));
  expect(by).toEqual([]);
  for (const f of readdirSync(here).filter(f => f.endsWith(".ts") && !f.endsWith(".test.ts")))
    if (/\/command["'`]/.test(readFileSync(join(here, f), "utf8")) && /method: *["']POST["']/.test(readFileSync(join(here, f), "utf8")))
      expect([f, readFileSync(join(here, f), "utf8").includes("commandHeaders()")]).toEqual([f, true]);
});

test("a token that does not fit gets the page's sentence; other refusals keep the server's", () => {
  expect(refusalText({ code: "edit_token", message: "Send the scene's Edit-Token, or POST /api/scenes {\"from\": \"S\"}." }, "x")).toBe(EDIT_REFUSED);
  expect(refusalText({ code: "version", message: "The scene has moved on." }, "x")).toBe("The scene has moved on.");
  expect(refusalText(null, "The server could not complete the request.")).toBe("The server could not complete the request.");
});
