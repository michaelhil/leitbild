// The undo replay (FORM-NATIVE.md, plan 2, step 2): a stored scene with its real history is undone one edit after another,
// newest first, and each edit undo offers is undone alone; every scene in between and every answer must be what the code
// before the change gave. The scenes are files under work/ as the store writes them ({portableId, sourceRevision, record}),
// copies of real scenes or local stand-ins, never committed (partners' data). The answers of the code before the change are
// written beside each scene once, by this test at a commit before the change (SYNERGON_WRITE_FIXTURE=1), as <name>.replay.json;
// the test then compares with them. Without a scene there is nothing to replay, and the test says so: the release of plan 2
// does not go without it. Another folder: SYNERGON_UNDO_REPLAY=<folder under the checkout>.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { canonical } from "../shared/components/src/index.ts";
import type { RoomCatalog } from "../shared/room.ts";
import { loadRoomLibrary } from "./room-library.ts";
import { parseRoom, RoomError, roomCommand, type RoomRecord } from "./room-model.ts";

const DIR = resolve(import.meta.dir, "..", process.env.SYNERGON_UNDO_REPLAY ?? "work/undo-replay");
const WRITE = process.env.SYNERGON_WRITE_FIXTURE === "1";
const scenes = existsSync(DIR) ? readdirSync(DIR).filter(f => f.endsWith(".json") && !f.endsWith(".replay.json")).sort() : [];
/** At most this many undos in a row: a history is bounded far below it (storedRecord). */
const CHAIN_MAX = 1000;

const root = mkdtempSync(join(tmpdir(), "undo-replay-"));
let catalog: RoomCatalog;
beforeAll(async () => { if (scenes.length) catalog = (await loadRoomLibrary(join(root, "build"))).catalog; }, 300_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** The scene as stored, as a short fingerprint: its arrangement and what is told of it, in a canonical order. */
const print = (r: RoomRecord) => createHash("sha256").update(canonical({ arranged: r.arranged, told: r.told })).digest("hex");
interface Step { undo: number | null; scene?: string; result?: unknown; recorded?: number | null; refused?: { code: string; message: string }; undoable?: number[] }
/** One undo on a record: the scene it leaves and what it answers, or the refusal, and what undo offers next. An undo that
 *  takes nothing back (recorded: null) ends a chain as a refusal does. */
function undo(r: RoomRecord, version?: number): { step: Step; next?: RoomRecord } {
  try {
    const out = roomCommand(r, catalog, { id: "undo", args: version === undefined ? {} : { version } });
    const offered = (roomCommand(out.record, catalog, { id: "state" }).result as { undoable: number[] }).undoable;
    return { step: { undo: version ?? null, scene: print(out.record), result: out.result, recorded: out.recorded, undoable: offered }, ...(out.recorded !== null && { next: out.record }) };
  } catch (e) {
    if (!(e instanceof RoomError)) throw e;
    return { step: { undo: version ?? null, refused: { code: e.code, message: e.message } } };
  }
}
/** Every answer of a scene's replay: undo newest first until nothing is left, then each offered edit alone from the start. */
function replay(record: RoomRecord) {
  const offered = (roomCommand(record, catalog, { id: "state" }).result as { undoable: number[] }).undoable;
  const chain: Step[] = [];
  for (let r: RoomRecord | undefined = record; r && chain.length < CHAIN_MAX;) { const { step, next } = undo(r); chain.push(step); r = next; }
  return { start: print(record), offered, chain, alone: offered.map(v => undo(record, v).step) };
}

describe("the undo replay of stored scenes with their history", () => {
  test.skipIf(scenes.length > 0)("no scene to replay under " + DIR + ": the release of plan 2 needs one", () => {});
  for (const file of scenes) test(file + (WRITE ? ": the answers of this code, written beside it" : ": the same answers as the code before the change"), () => {
    const stored = JSON.parse(readFileSync(join(DIR, file), "utf8")) as { record: unknown };
    const record = parseRoom(JSON.stringify(stored.record), catalog.editions), got = replay(record), beside = join(DIR, file.replace(/\.json$/, ".replay.json"));
    expect(got.offered.length).toBeGreaterThan(0);
    if (WRITE) { writeFileSync(beside, JSON.stringify(got, null, 1) + "\n"); return; }
    if (!existsSync(beside)) throw new Error(beside + " is missing: write it first at a commit before the change, with SYNERGON_WRITE_FIXTURE=1.");
    const was = JSON.parse(readFileSync(beside, "utf8")) as typeof got;
    expect(got.start).toBe(was.start);
    expect(got.offered).toEqual(was.offered);
    got.chain.forEach((step, n) => expect({ n, ...step }).toEqual({ n, ...was.chain[n]! }));
    expect(got.chain.length).toBe(was.chain.length);
    got.alone.forEach((step, n) => expect({ n, ...step }).toEqual({ n, ...was.alone[n]! }));
  }, 300_000);
});
