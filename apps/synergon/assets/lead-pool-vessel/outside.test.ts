// The outside that others build round: the sizes and the places on the lid that the reactor building was given, held on the model as built, and the room between the machines.
import { beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { Manifest } from "../../shared/manifest.ts";

let m: Manifest;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-vessel-")); try { const l = await loadRoomLibrary(join(tmp, "b")), r = l.catalog.releases.find((x) => x.id === l.cards.find((c) => c.id === "lead-pool-vessel")!.release)!; m = JSON.parse(l.files.get(r.manifestUrl)!.toString()); } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);
const box = (id: string) => { const b = m.components.find((c) => c.id === id)!.bbox!; return { lo: b.min, hi: b.max }; };

test("the outer sizes, within 5 mm", () => {
  const near = (what: string, is: number, should: number) => { if (Math.abs(is - should) > .005) throw new Error(`${what} is ${is.toFixed(4)}, not ${should}`); };
  near("lid across", box("C_lid").hi[0] * 2, 6.6); near("top of the lid", box("C_lid").hi[2], 0); near("rim across", box("C_vessel").hi[0] * 2, 6.9); near("rim of the guard vessel", box("C_guard_vessel").hi[0] * 2, 7.1);
  near("lowest point", box("C_guard_vessel").lo[2], -7.62); near("lowest of all", m.totals.bbox.min[2]!, -7.62); near("flange of the plug", box("C_centre_plug").hi[0] * 2, 2.94);
  near("pumps", box("C_pumps").hi[2], 1.6); near("steam generators", box("C_steam_generators").hi[2], .9); near("drives", box("C_rod_drives").hi[2], 2.5); near("heaters", box("C_heaters").hi[2], .4); near("relief", box("C_small_places").hi[2], 2.15);
});
test("no two things on the lid are nearer than 2 cm", () => {
  const p = Bun.TOML.parse(readFileSync(join(import.meta.dir, "params/lid.toml"), "utf8")) as Record<string, Record<string, { value: number[] }>>, at = [{ kind: "centre plug", x: 0, y: 0, f: 1.47 }, ...["generator", "pump", "outer", "inner"].flatMap((kind) => Array.from({ length: 8 }, (_, i) => { const [r, , f] = p.places![kind]!.value as [number, number, number], a = (i + (kind === "generator" ? .5 : 0)) * Math.PI / 4; return { kind, x: r * Math.cos(a) / 1000, y: r * Math.sin(a) / 1000, f: f / 1000 }; }))];
  let least = 9, which = ""; for (const [i, a] of at.entries()) for (const b of at.slice(i + 1)) { const d = Math.hypot(a.x - b.x, a.y - b.y) - a.f - b.f; if (d < least) { least = d; which = `${a.kind}, ${b.kind}`; } }
  if (least < .0199) throw new Error(`${which}: ${least.toFixed(4)}`);
});
