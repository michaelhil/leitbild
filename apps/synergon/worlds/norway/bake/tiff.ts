// Reads a GeoTIFF of the kind the mapping authority publishes its level grids in: one image, cut in tiles, each tile deflated, 64-bit floats,
// the samples of a cell side by side, positions in degrees. Anything else is refused by name: this is no general reader.
import { inflateSync } from "node:zlib";

export interface Grid { across: number; down: number; /** Degrees: the west and north edge of the first cell, and a cell's size. */ west: number; north: number; dLon: number; dLat: number; bands: number; /** Whether a value stands at a point (the grid's lines cross there) or for a cell's whole area. */ points: boolean; /** The value the file uses for "nothing here". */ nothing: number; /** Words the file says about itself. */ says: Record<string, string>; /** Band `k` of the cell `across` from the west, `down` from the north; undefined where the file has nothing. */ at: (i: number, j: number, k?: number) => number | undefined }

export function grid(b: Uint8Array): Grid {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), le = b[0] === 0x49; if (!(le || b[0] === 0x4d) || v.getUint16(2, le) !== 42) throw new Error("not a TIFF of the plain kind");
  const u16 = (o: number) => v.getUint16(o, le), u32 = (o: number) => v.getUint32(o, le), SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8], ifd = u32(4), tags = new Map<number, { type: number; count: number; at: number }>();
  for (let k = 0, n = u16(ifd); k < n; k++) { const e = ifd + 2 + k * 12, type = u16(e + 2), count = u32(e + 4); tags.set(u16(e), { type, count, at: SIZE[type]! * count <= 4 ? e + 8 : u32(e + 8) }); }
  const many = (tag: number): number[] => { const t = tags.get(tag); if (!t) throw new Error(`the TIFF lacks tag ${tag}`); return Array.from({ length: t.count }, (_, q) => t.type === 3 ? u16(t.at + q * 2) : t.type === 4 ? u32(t.at + q * 4) : t.type === 12 ? v.getFloat64(t.at + q * 8, le) : t.type === 1 ? b[t.at + q]! : NaN); };
  const one = (tag: number) => many(tag)[0]!, text = (tag: number) => { const t = tags.get(tag); return t ? new TextDecoder().decode(b.subarray(t.at, t.at + t.count - 1)) : ""; };
  const across = one(256), down = one(257), bands = one(277), tw = one(322), th = one(323), offs = many(324), lens = many(325), [dLon, dLat] = many(33550), tie = many(33922);
  const must = (what: string, ok: boolean) => { if (!ok) throw new Error(`the TIFF is not as expected: ${what}`); };
  must("deflated", one(259) === 8); must("no predictor", !tags.has(317) || one(317) === 1); must("samples side by side", !tags.has(284) || one(284) === 1); must("64-bit floats", many(258).every((x) => x === 64) && many(339).every((x) => x === 3));
  must("tied at its first cell", tie[0] === 0 && tie[1] === 0 && dLon! > 0 && dLat! > 0); must("in degrees", /ETRS89|WGS/.test(text(34737))); const geo = many(34735); let points = false; for (let k = 4; k + 3 < geo.length; k += 4) if (geo[k] === 1025) points = geo[k + 3] === 2;
  const perRow = Math.ceil(across / tw), tiles = new Map<number, Float64Array>(), nothing = parseFloat(text(42113)), says: Record<string, string> = {};
  for (const m of text(42112).matchAll(/<Item name="([^"]+)"[^>]*>([^<]*)<\/Item>/g)) says[m[1]!] = m[2]!.replace(/&amp;/g, "&").trim();
  const tile = (n: number) => { let t = tiles.get(n); if (!t) { const raw = inflateSync(b.subarray(offs[n]!, offs[n]! + lens[n]!)); must("a whole tile", raw.length === tw * th * bands * 8); t = new Float64Array(tw * th * bands); const d = new DataView(raw.buffer, raw.byteOffset, raw.byteLength); for (let q = 0; q < t.length; q++) t[q] = d.getFloat64(q * 8, le); tiles.set(n, t); if (tiles.size > perRow + 1) tiles.delete(tiles.keys().next().value!); } return t; };   // a row of tiles is kept, no more: a grid read row by row never unpacks a tile twice, and never holds the whole grid (200 MB)
  return { across, down, west: tie[3]!, north: tie[4]!, dLon: dLon!, dLat: dLat!, bands, points, nothing, says,
    at: (i, j, k = 0) => { if (i < 0 || j < 0 || i >= across || j >= down) return undefined; const x = tile(Math.floor(j / th) * perRow + Math.floor(i / tw))[((j % th) * tw + i % tw) * bands + k]!; return Math.abs(x - nothing) < 1e-6 ? undefined : x; } };
}
