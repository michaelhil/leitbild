// Reads one table of an Esri file geodatabase (the open "OpenFileGDB" layout), row by row, straight from the file on disk: the national land
// cover is larger than memory allows. Enough for lines and areas with plain fields; curves are read as their end points.
interface Field { name: string; type: number; nullable: boolean; geo?: { x0: number; y0: number; scale: number; z: boolean; m: boolean } }
export interface Row { id: number; [field: string]: unknown; shape?: { parts: number[][] } }
const hex = (n: number) => "a" + n.toString(16).padStart(8, "0"), text = new TextDecoder();
export function table(dir: string, n: number, each: (row: Row) => void, want?: string[]) {
  const b = Bun.mmap(`${dir}/${hex(n)}.gdbtable`), v = new DataView(b.buffer, b.byteOffset, b.byteLength), x = Bun.mmap(`${dir}/${hex(n)}.gdbtablx`), xv = new DataView(x.buffer, x.byteOffset, x.byteLength); let o = 0;
  const u8 = () => b[o++]!, u16 = () => { o += 2; return v.getUint16(o - 2, true); }, i32 = () => { o += 4; return v.getInt32(o - 4, true); }, f64 = () => { o += 8; return v.getFloat64(o - 8, true); }, word = (chars: number) => { let s = ""; while (chars--) s += String.fromCharCode(u16()); return s; };
  const vu = () => { let r = 0, s = 1, c: number; do { c = b[o++]!; r += (c & 127) * s; s *= 128; } while (c & 128); return r; }, vs = () => { let c = b[o++]!; const neg = c & 64; let r = c & 63, s = 64; while (c & 128) { c = b[o++]!; r += (c & 127) * s; s *= 128; } return neg ? -r : r; };
  o = Number(v.getBigUint64(32, true)); i32(); i32(); i32(); const fields: Field[] = [];
  for (let k = u16(); k; k--) { const name = word(u8()); word(u8()); const type = u8(), f: Field = { name, type, nullable: false }, flag = () => { const c = u8(); f.nullable = !!(c & 1); return c; };
    if (type === 6 || type === 8 || type === 10 || type === 11 || type === 12) { u8(); flag(); } else if (type === 4) { o += 4; if (flag() & 4) { const d = vu(); o += d; } }
    else if (type === 7) { u8(); flag(); const l = u16(); o += l; const g = u8(), m = !!(g & 2), z = !!(g & 4), x0 = f64(), y0 = f64(), scale = f64(); o += (m ? 16 : 0) + (z ? 16 : 0) + 8 + (m ? 8 : 0) + (z ? 8 : 0) + 32; const at = o; let ok = false; for (const extra of [0, 16, 32]) { o = at + extra; const cnt = v.getInt32(o + 1, true); if (b[o]! < 2 && cnt >= 1 && cnt <= 3) { o += 5 + cnt * 8; ok = true; break; } } if (!ok) throw new Error("a geometry field this reader does not know"); f.geo = { x0, y0, scale, z, m }; }
    else if (type < 4 || type === 5) { u8(); flag(); const l = u8(); o += l; } else throw new Error("a field type this reader does not know: " + type);
    fields.push(f); }
  const bits = Math.ceil(fields.filter((f) => f.nullable).length / 8), count = xv.getInt32(8, true), size = xv.getInt32(12, true);
  const shape = (g: NonNullable<Field["geo"]>): Row["shape"] => { const t = vu(), base = t & 255; if (!base) return undefined; const X = (q: number) => q / g.scale + g.x0, Y = (q: number) => q / g.scale + g.y0; if (base === 1 || base === 9 || base === 11 || base === 21) return { parts: [[X(vu() - 1), Y(vu() - 1)]] };
    let left = vu(); if (!left) return undefined; const parts = vu(); if (t & 0x20000000) vu(); vu(); vu(); vu(); vu(); const counts: number[] = []; for (let k = 1; k < parts; k++) { const c = vu(); counts.push(c); left -= c; } counts.push(left); let i = 0, j = 0; return { parts: counts.map((c) => { const p = new Array<number>(c * 2); for (let k = 0; k < c; k++) { i += vs(); j += vs(); p[k * 2] = X(i); p[k * 2 + 1] = Y(j); } return p; }) }; };
  for (let r = 0; r < count; r++) { const at = 16 + r * size, off = size === 4 ? xv.getUint32(at, true) : size === 5 ? xv.getUint32(at, true) + x[at + 4]! * 2 ** 32 : xv.getUint32(at, true) + xv.getUint16(at + 4, true) * 2 ** 32; if (!off) continue; o = off; const end = i32() + off + 4, nulls = o; o += bits; let bit = 0; const row: Row = { id: r + 1 };
    for (const f of fields) { if (f.type === 6) continue; if (f.nullable) { const no = b[nulls + (bit >> 3)]! & 1 << (bit & 7); bit++; if (no) continue; } let val: unknown;
      switch (f.type) { case 0: o += 2; val = v.getInt16(o - 2, true); break; case 1: val = i32(); break; case 2: o += 4; val = v.getFloat32(o - 4, true); break; case 3: case 5: val = f64(); break; case 4: case 12: { const l = vu(); if (!want || want.includes(f.name)) val = text.decode(b.subarray(o, o + l)); o += l; break; }
        case 7: { const l = vu(), e = o + l; row.shape = shape(f.geo!); o = e; break; } case 8: { const l = vu(); o += l; break; } default: o += 16; } if (f.type !== 7 && (!want || want.includes(f.name))) row[f.name] = val; }
    if (o > end) throw new Error(`row ${r} ran over its end`); each(row); }
}
export const tables = (dir: string) => { const m = new Map<string, number>(); table(dir, 1, (r) => m.set(r.Name as string, r.id)); return m; };
