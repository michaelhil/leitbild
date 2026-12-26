// The card of one component, for the tests of its jobs. Every card is made at once and that takes half a minute, so each process makes them
// once for all its files, and in a run of the check they are read from the file that run has made (tools/check.ts, the row "component cards").
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../server/room-library.ts";
import type { ComponentCard } from "../shared/component-card.ts";

let all: Promise<ComponentCard[]> | undefined;
async function made(): Promise<ComponentCard[]> {
  const ready = process.env.SYNERGON_CARDS; if (ready) return JSON.parse(readFileSync(ready, "utf8"));
  const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-"));
  try { return (await loadRoomLibrary(join(tmp, "build"))).cards; } finally { rmSync(tmp, { recursive: true, force: true }); }
}
/** A copy of its own for each file: what a test changes in it no other test sees. */
export async function cardOf(id: string): Promise<ComponentCard> {
  const card = (await (all ??= made())).find((c) => c.id === id); if (!card) throw new Error(`there is no component "${id}"`);
  return structuredClone(card);
}
