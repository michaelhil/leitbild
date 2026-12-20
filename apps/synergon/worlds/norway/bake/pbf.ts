// Reads an OpenStreetMap extract (.osm.pbf, https://wiki.openstreetmap.org/wiki/PBF_Format) block by block, without keeping any of it.
// The file is sorted: points, then ways, then relations. So the blocks of one kind can be read without unpacking the others.
import { closeSync, fstatSync, openSync, readSync } from "node:fs"; import { inflateSync } from "node:zlib";
export type Tags = Record<string, string>; export interface Member { kind: "node" | "way" | "relation"; ref: number; role: string }
export interface Visit { /** Every point of a block at once, in order of their ids; positions in ten-millionths of a degree. */ points?: (ids: Float64Array, lon: Int32Array, lat: Int32Array, n: number) => void; /** Only points that carry tags. */ tagged?: (id: number, lon: number, lat: number, tags: Tags) => void; way?: (id: number, refs: number[], tags: Tags) => void; relation?: (id: number, members: Member[], tags: Tags) => void }
const text = new TextDecoder();

/** A cursor over packed protocol-buffer bytes. Numbers may pass 2^32 (point ids do), so the high part is kept by multiplying, not by shifting. */
class Cursor {
  constructor(readonly b: Uint8Array, public at = 0, public end = b.length) {}
  u() { const b = this.b; let c = b[this.at++]!, v = c & 127; if (c < 128) return v; c = b[this.at++]!; v |= (c & 127) << 7; if (c < 128) return v; c = b[this.at++]!; v |= (c & 127) << 14; if (c < 128) return v; c = b[this.at++]!; v |= (c & 127) << 21; if (c < 128) return v; let k = 2 ** 28; do { c = b[this.at++]!; v += (c & 127) * k; k *= 128; } while (c >= 128); return v; }
  /** Zigzag: signed and small. */
  s() { const v = this.u(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  sub() { const n = this.u(), c = new Cursor(this.b, this.at, this.at + n); this.at += n; return c; }
  skip(wire: number) { if (wire === 0) this.u(); else if (wire === 2) { const n = this.u(); this.at += n; } else if (wire === 5) this.at += 4; else if (wire === 1) this.at += 8; else throw new Error("unknown wire type " + wire); }
  /** Calls `f` with the number of every field; what it does not take is skipped. */
  fields(f: (tag: number) => boolean | void) { while (this.at < this.end) { const k = this.u(); if (f(k >>> 3) !== true) this.skip(k & 7); } }
}
export interface Blob { at: number; size: number }
export class Extract {
  readonly blobs: Blob[] = []; readonly size: number; /** The day the map was as it is here. */ date = ""; private readonly fd: number; private firstWay = -1; private firstRelation = -1;
  constructor(readonly file: string) {
    this.fd = openSync(file, "r"); this.size = fstatSync(this.fd).size; const four = new Uint8Array(4);
    for (let at = 0; at < this.size;) { readSync(this.fd, four, 0, 4, at); const n = new DataView(four.buffer).getUint32(0), head = new Uint8Array(n); readSync(this.fd, head, 0, n, at + 4); const c = new Cursor(head); let kind = "", size = 0; c.fields((t) => { if (t === 1) { const s = c.sub(); kind = text.decode(s.b.subarray(s.at, s.end)); return true; } if (t === 3) { size = c.u(); return true; } }); if (kind === "OSMData") this.blobs.push({ at: at + 4 + n, size }); else if (kind === "OSMHeader") { const h = new Cursor(this.raw({ at: at + 4 + n, size })); h.fields((t) => { if (t === 32) { this.date = new Date(h.u() * 1000).toISOString().slice(0, 10); return true; } }); } at += 4 + n + size; }
  }
  close() { closeSync(this.fd); }
  private raw({ at, size }: Blob): Uint8Array { const b = new Uint8Array(size); readSync(this.fd, b, 0, size, at); const c = new Cursor(b); let out: Uint8Array | undefined; c.fields((t) => { if (t === 1 || t === 3) { const s = c.sub(), part = b.subarray(s.at, s.end); out = t === 1 ? part : inflateSync(part); return true; } if (t >= 4 && t <= 7) throw new Error("this extract is packed in a way this reader does not know"); }); return out!; }
  /** What a block holds: 0 points, 1 ways, 2 relations. */
  private kind(k: number): number { const c = new Cursor(this.raw(this.blobs[k]!)); let kind = 0; c.fields((t) => { if (t !== 2) return; const g = c.sub(); g.fields((u) => { if (u === 3) kind = Math.max(kind, 1); if (u === 4) kind = 2; }); return true; }); return kind; }
  private first(kind: number): number { let lo = 0, hi = this.blobs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.kind(m) >= kind) hi = m; else lo = m + 1; } return lo; }
  /** The blocks that can hold what `v` asks for. A block may hold the end of one kind and the start of the next. */
  range(v: Visit): [number, number] { if (this.firstWay < 0) { this.firstWay = this.first(1); this.firstRelation = this.first(2); } const from = v.points || v.tagged ? 0 : v.way ? this.firstWay : this.firstRelation, to = v.relation ? this.blobs.length : v.way ? this.firstRelation + 1 : this.firstWay + 1; return [from, Math.min(to, this.blobs.length)]; }
  read(v: Visit, [from, to] = this.range(v)) { for (let k = from; k < to; k++) { this.block(this.raw(this.blobs[k]!), v); if (k % 256 === 255) Bun.gc(true); } }   // a block unpacks to megabytes that the engine does not count as its own, so they are cleared away by hand
  private block(b: Uint8Array, v: Visit) {
    const c = new Cursor(b), words: Uint8Array[] = [], groups: Cursor[] = []; let grain = 100, lat0 = 0, lon0 = 0; const known: (string | undefined)[] = [];
    c.fields((t) => { if (t === 1) { const s = c.sub(); s.fields((u) => { if (u === 1) { const w = s.sub(); words.push(b.subarray(w.at, w.end)); return true; } }); return true; } if (t === 2) { groups.push(c.sub()); return true; } if (t === 17) { grain = c.u(); return true; } if (t === 19) { lat0 = c.u(); return true; } if (t === 20) { lon0 = c.u(); return true; } });
    if (lat0 || lon0 || grain !== 100) throw new Error("positions in other steps than ten-millionths of a degree"); const word = (i: number) => known[i] ??= text.decode(words[i]!);
    const list = (c: Cursor, f: () => number) => { const o: number[] = []; while (c.at < c.end) o.push(f()); return o; };
    for (const g of groups) g.fields((t) => {
      if (t === 1 && (v.points || v.tagged)) throw new Error("single points are not expected in a sorted extract");
      if (t === 2 && (v.points || v.tagged)) { const d = g.sub(); let ids = new Float64Array(0), lon = new Int32Array(0), lat = new Int32Array(0), n = 0;
        d.fields((u) => { if (u === 1) { const s = d.sub(); ids = new Float64Array(s.end - s.at); let x = 0; while (s.at < s.end) ids[n++] = x += s.s(); return true; } if (u === 8 || u === 9) { const s = d.sub(), o = new Int32Array(n); let x = 0, i = 0; while (s.at < s.end) o[i++] = x += s.s(); if (u === 8) lat = o; else lon = o; return true; }
          if (u === 10 && v.tagged) { const s = d.sub(); for (let i = 0; s.at < s.end; i++) { let k = s.u(); if (!k) continue; const tags: Tags = {}; for (; k; k = s.u()) tags[word(k)] = word(s.u()); v.tagged(ids[i]!, lon[i]!, lat[i]!, tags); } return true; } });
        v.points?.(ids, lon, lat, n); return true; }
      if (t === 3 && v.way) { const w = g.sub(); let id = 0, keys: number[] = [], vals: number[] = []; const refs: number[] = []; w.fields((u) => { if (u === 1) { id = w.u(); return true; } if (u === 2 || u === 3) { const s = w.sub(), l = list(s, () => s.u()); if (u === 2) keys = l; else vals = l; return true; } if (u === 8) { const s = w.sub(); let x = 0; while (s.at < s.end) refs.push(x += s.s()); return true; } }); const tags: Tags = {}; keys.forEach((k, i) => { tags[word(k)] = word(vals[i]!); }); v.way(id, refs, tags); return true; }
      if (t === 4 && v.relation) { const r = g.sub(); let id = 0, keys: number[] = [], vals: number[] = [], roles: number[] = [], ids: number[] = [], kinds: number[] = []; r.fields((u) => { if (u === 1) { id = r.u(); return true; } if (u === 2 || u === 3 || u === 8 || u === 10) { const s = r.sub(), l = list(s, () => s.u()); if (u === 2) keys = l; else if (u === 3) vals = l; else if (u === 8) roles = l; else kinds = l; return true; } if (u === 9) { const s = r.sub(); let x = 0; ids = list(s, () => x += s.s()); return true; } }); const tags: Tags = {}; keys.forEach((k, i) => { tags[word(k)] = word(vals[i]!); }); v.relation(id, ids.map((ref, i) => ({ kind: (["node", "way", "relation"] as const)[kinds[i]!]!, ref, role: word(roles[i]!) })), tags); return true; }
    });
  }
}
