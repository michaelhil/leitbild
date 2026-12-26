// bun tools/cards.ts <file> — makes every component's card and writes them into the file: once in a run of the check (tools/check.ts, the row
// "component cards"), whose tests and pages read them there (server/room-library.ts loadRoomLibrary).
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../server/room-library.ts";

const file = process.argv[2], tmp = mkdtempSync(join(tmpdir(), "synergon-cards-"));
if (!file) { console.error("bun tools/cards.ts <file>"); process.exit(2); }
try { const { cards } = await loadRoomLibrary(join(tmp, "build")); writeFileSync(file, JSON.stringify(cards)); console.log(`${cards.length} cards`); }
finally { rmSync(tmp, { recursive: true, force: true }); }
