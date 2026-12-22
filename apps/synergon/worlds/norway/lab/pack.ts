// A builder's word (plain objects, lists, numbers, texts and typed arrays) as bytes and back, exactly: how the lab keeps finished scenery (./keep.ts).
// A first number says how long the text part is; it is JSON in which a value JSON cannot say stands as { "$": … }; the arrays' bytes follow, each from a multiple of 8.
const KINDS = { Float32Array, Float64Array, Int8Array, Int16Array, Int32Array, Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array } as const;
type Kind = keyof typeof KINDS; const up = (n: number) => n + 7 & ~7;
export function pack(value: unknown): Uint8Array<ArrayBuffer> {
  const arrays: ArrayBufferView[] = []; let end = 0;
  const plain = (v: unknown): unknown => {
    if (v === undefined) return { $: "undefined" }; if (typeof v === "number") return Number.isFinite(v) && !Object.is(v, -0) ? v : { $: "number", v: Object.is(v, -0) ? "-0" : String(v) };
    if (v === null || typeof v === "string" || typeof v === "boolean") return v; if (Array.isArray(v)) return Array.from(v, plain);
    if (ArrayBuffer.isView(v)) { const kind = v.constructor.name; if (!Object.hasOwn(KINDS, kind)) throw new Error("cannot be kept: " + kind); const at = end; arrays.push(v); end = up(end + v.byteLength); return { $: kind, at, n: (v as Uint8Array).length }; }
    if (typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype && !Object.hasOwn(v, "$")) return Object.fromEntries(Object.entries(v).map(([k, w]) => [k, plain(w)]));
    throw new Error("cannot be kept: " + String(v));
  };
  const text = new TextEncoder().encode(JSON.stringify(plain(value))), head = up(4 + text.length), out = new Uint8Array(head + end); new DataView(out.buffer).setUint32(0, text.length, true); out.set(text, 4);
  let at = head; for (const a of arrays) { out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at); at = up(at + a.byteLength); } return out;
}
/** What was packed; every array has a buffer of its own, to be handed on. */
export function unpack(b: ArrayBuffer): unknown {
  const n = new DataView(b).getUint32(0, true), head = up(4 + n);
  const full = (v: unknown): unknown => { if (Array.isArray(v)) return v.map(full); if (!v || typeof v !== "object") return v; const o = v as Record<string, unknown>, kind = o.$ as string | undefined;
    if (kind === undefined) return Object.fromEntries(Object.entries(o).map(([k, w]) => [k, full(w)])); if (kind === "undefined") return undefined; if (kind === "number") return Number(o.v);
    const K = KINDS[kind as Kind], from = head + (o.at as number); return new K(b.slice(from, from + (o.n as number) * K.BYTES_PER_ELEMENT)); };
  return full(JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))));
}
