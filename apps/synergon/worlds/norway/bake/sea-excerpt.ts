// bun worlds/norway/bake/sea-excerpt.ts <edition folder> <out folder> <lon,lat> [<lon,lat> …]
// A small sea file for a reader's tests, cut from a real edition: the cells that hold the positions given, byte for byte, the national
// rows that reach those cells (with the quays their ferry links and ramps name), and of the level grids the values there. It reads as any
// edition does, and its `says.notes` tells that it is an excerpt and of which edition. Never served.
import { mkdirSync } from "node:fs"; import { join } from "node:path"; import { seaFile } from "@leitbild/sea";
const { CELL, UNIT } = seaFile;
type Box = [number, number, number, number];

export async function excerpt(read: seaFile.Read, places: seaFile.At[], of: string): Promise<Record<string, Uint8Array>> {
  const sea = await seaFile.openSea(read), keys = [...new Set(places.map((p) => seaFile.cellAt(p)))].sort((a, b) => a - b), boxes: Box[] = keys.map((k) => { const [w, s] = seaFile.cornerOf(k); return [w, s, w + CELL, s + CELL]; });
  const meets = (b: Box) => boxes.some((c) => b[0] <= c[2] && b[2] >= c[0] && b[1] <= c[3] && b[3] >= c[1]), at = (p: seaFile.At) => meets([p[0], p[1], p[0], p[1]]), runs = (r: seaFile.Run[]) => r.length > 0 && meets(seaFile.boxOf(r));
  const links = sea.links.filter((l) => runs(l.lines)), named = new Set(links.flatMap((l) => l.quays)), quays = sea.quays.filter((q) => at(q.at) || named.has(q.id)), kept = new Set(quays.map((q) => q.id)), ramps = sea.ramps.filter((r) => kept.has(r.quay));
  for (const l of links) l.quays = l.quays.filter((q) => kept.has(q));
  // of a level grid: the nodes in the cells and one ring of nodes round them
  const cropped = (g: seaFile.Levels): seaFile.Levels => ({ ...g, rows: g.rows.flatMap((row) => { const [down, first, ...values] = row as [number, number, ...number[]], lat = g.north - down * g.dLat, out: number[][] = [];
    for (const c of boxes) { if (lat < c[1] - g.dLat || lat > c[3] + g.dLat) continue; const a = Math.max(first, Math.floor((c[0] - g.west) / g.dLon) - 1), b = Math.min(first + values.length - 1, Math.ceil((c[2] - g.west) / g.dLon) + 1); if (a <= b) out.push([down, a, ...values.slice(a - first, b - first + 1)]); } return out; }) });
  const rows: seaFile.Rows = { says: { ...sea.says, notes: { ...sea.says.notes, excerpt: `for tests only: the cells ${keys.join(", ")} of the edition made ${of}, with the national rows that reach them; the counts above are the whole edition's` } },
    marks: sea.marks.filter((m) => at(m.at)), racons: sea.racons.filter((m) => at(m.at)), pilot: sea.pilot.filter((m) => at(m.at)), leading: sea.leading.filter((l) => runs(l.lines)), fairways: sea.fairways.filter((l) => runs(l.lines)), recommended: sea.recommended.filter((l) => runs(l.lines)), routes: sea.routes.filter((l) => runs(l.lines)),
    lanes: sea.lanes.filter((a) => runs(a.rings)), separations: sea.separations.filter((a) => runs(a.rings)), precaution: sea.precaution.filter((a) => runs(a.rings)), service: sea.service.filter((a) => runs(a.rings)), twoWay: sea.twoWay.filter((a) => runs(a.rings)), anchorages: sea.anchorages.filter((a) => runs(a.rings)), quays, ramps, links, nn2000: cropped(sea.nn2000), mean: cropped(sea.mean) };
  const parts: Uint8Array[] = [], index: [number, number][] = []; for (const k of keys) { const where = sea.cells.get(k); if (!where) continue; const b = await read("sea.cells", where[0], where[1]); parts.push(b); index.push([k, b.length]); }
  const cells = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { cells.set(p, o); o += p.length; }
  const packed = await seaFile.squeeze(seaFile.rowsText(rows, index)), sha = (b: Uint8Array) => new Bun.CryptoHasher("sha256").update(b).digest("hex"), edition: seaFile.Edition = { ...sea.edition, trial: true, files: { "sea.rows": { bytes: packed.length, sha256: sha(packed) }, "sea.cells": { bytes: cells.length, sha256: sha(cells) } } };
  return { "edition.json": new TextEncoder().encode(JSON.stringify(edition, null, 1)), "sea.rows": packed, "sea.cells": cells };
}

if (import.meta.main) {
  const [from, to, ...places] = process.argv.slice(2); if (!from || !to || !places.length) { console.error("bun worlds/norway/bake/sea-excerpt.ts <edition folder> <out folder> <lon,lat> [<lon,lat> …]"); process.exit(2); }
  const read: seaFile.Read = async (file, a, b) => { const f = Bun.file(join(from, file)); return new Uint8Array(await (a === undefined ? f : f.slice(a, b)).arrayBuffer()); }, made = (JSON.parse(new TextDecoder().decode(await read("edition.json"))) as seaFile.Edition).made;
  const files = await excerpt(read, places.map((p) => { const [lon, lat] = p.split(",").map(Number); if (!Number.isFinite(lon) || !Number.isFinite(lat)) throw new Error(`${p}: not a longitude and a latitude`); return [Math.round(lon! * UNIT), Math.round(lat! * UNIT)]; }), made);
  mkdirSync(to, { recursive: true }); for (const [name, bytes] of Object.entries(files)) { await Bun.write(join(to, name), bytes); console.log(`${name}: ${bytes.length} bytes`); }
}
