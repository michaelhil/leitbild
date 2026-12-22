// A Synergon scene as people read it (packages/components, sceneText, with Synergon's words: scene-words.ts): the demo as the
// store holds it renders in both views, the same every time, and says no word that is in neither the scene, the common
// components nor the renderer's own sentences. The catalogue here has no releases, so a release's words are said by name.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sceneText } from "@shared/components";
import { NO_EDITIONS } from "../shared/room.ts";
import { sceneWords } from "./scene-words.ts";

const record = JSON.parse(readFileSync(join(import.meta.dir, "fixtures", "scene-demo.json"), "utf8")).record;
const words = sceneWords({ releases: [], editions: NO_EDITIONS });
const tokens = (text: string) => new Set(text.toLowerCase().match(/\p{L}{3,}/gu) ?? []);

test("the demo's text: both views, the same every time, in the scene's and its declarations' words", () => {
  const full = sceneText(record, words), briefing = sceneText(record, words, "briefing");
  expect(sceneText(structuredClone(record), words)).toBe(full);
  expect(full).toStartWith(`# ${record.arranged.label}\n`);
  expect(full).toContain("## What is there");
  expect(full).toContain("## Connections");
  expect(full).toContain("```mermaid\ngraph LR\n");
  const renderer = readFileSync(Bun.resolveSync("@shared/components/scene-text", import.meta.dir), "utf8");
  const declared = JSON.stringify(Object.keys(record.arranged.parts).concat(["room", "wall", "door", "person", "workstation", "cable-way"]).map((is) => [words.label?.(is), words.settings?.(is)]));
  const known = tokens(renderer + declared + JSON.stringify(record));
  expect([...tokens(full)].filter((w) => !known.has(w))).toEqual([]);
  expect(briefing).not.toContain("## What is there");
  expect(briefing).not.toContain("W001");
});
