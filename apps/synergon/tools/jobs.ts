// bun tools/jobs.ts [--asset <id>]
// Holds every job on a component (jobs/<component>/*.toml) against the component's facts (shared/job.ts) and against its 3-D model:
// the parts move in the job's own order, out and back in, and nothing may be in their way (tools/ways.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../server/room-library.ts";
import type { ComponentCard } from "../shared/component-card.ts";
import { faults, moves, type Job } from "../shared/job.ts";
import { ROOT } from "./timeline.ts";
import { told, ways } from "./ways.ts";

const libraryCards = async (): Promise<ComponentCard[]> => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { return (await loadRoomLibrary(join(tmp, "build"))).cards; } finally { rmSync(tmp, { recursive: true, force: true }); } };
export async function assetJobs(asset: string, buildDir = join(ROOT, "assets", asset, "build"), cards?: ComponentCard[]): Promise<{ job: Job; parts: number; wrong: string[] }[]> {
  const card = (cards ?? await libraryCards()).find((c) => c.id === asset);
  return (card?.jobs ?? []).map((job) => {
    const order = job.steps.flatMap((s) => moves(card!, s)).map((m) => ({ node: m.part.node!, back: m.back })), wrong = faults(job, card!);
    return { job, parts: order.length, wrong: [...wrong, ...(wrong.length ? [] : ways(buildDir, asset, order).meetings.map(told))] };
  });
}

if (import.meta.main) {
  const i = process.argv.indexOf("--asset"), cards = await libraryCards(); let bad = 0;
  for (const c of i > 0 ? cards.filter((x) => x.id === process.argv[i + 1]) : cards) for (const { job, parts, wrong } of await assetJobs(c.id, undefined, cards)) {
    console.log(`${c.id}, "${job.label}": ${job.steps.length} steps, ${parts} times a part moves; ${wrong.length ? wrong.length + " thing(s) wrong" : "nothing wrong"}`); for (const w of wrong) console.log("  " + w); bad += wrong.length;
  }
  process.exit(bad ? 1 : 0);
}
