// Finished scenery kept for the next time: what stands in a builder between the page and the builder itself (./builder.ts). A square or a piece that was made before is handed
// to the page as it was made then; any other is made, handed on and kept. Where it is kept is a store's business: the visitor's browser (./store.ts), or the lab's server (./lab/keep.ts).
// With a square goes what it was made into before its plan (./make.ts), so that a piece nobody has asked for before costs the plan of its square, not the whole square again.
import type { Ask, Start, Told } from "./builder.ts"; import type { Made } from "./make.ts"; import { pack, unpack } from "./pack.ts"; import { now, span, timing } from "./trace.ts";

/** By name, whole or not at all: `<i>_<j>` a square, `<i>_<j>_made` what it was made into, `<i>_<j>_<a>_<b>_<level>` a piece. */
export interface Store { read(name: string): Promise<ArrayBuffer | undefined>; write(name: string, bytes: Uint8Array<ArrayBuffer>): void }
export type Own = { onmessage: ((m: { data: Ask }) => unknown) | null; postMessage: (m: unknown, t?: Transferable[]) => void };
type Whole = Omit<Made, "onto"> & { onto: [string, Made["onto"] extends Map<string, infer D> ? D : never][] };

/** `store`: where this start's scenery is kept; undefined: nowhere, and the builder works as if this were not here. */
export function keeping(own: Own, store: (s: Start) => Store | undefined | Promise<Store | undefined>) {
  const make = own.onmessage!, post = own.postMessage.bind(own); let coming: Promise<unknown> = Promise.resolve(), at: Store | undefined;
  /** The squares handed over as kept, which the builder itself has not opened. */
  const kept = new Set<string>(), closed = new Set<string>(); /** Squares opened again whole for a piece of theirs, as what they were made into is gone: the page has them. */ const silent = new Set<string>();
  /** What the builder is making a piece for, while it does. */ let piece = ""; let line: Promise<unknown> = Promise.resolve(); const busy = new Map<string, number>();
  const read = async (name: string) => { const T = now(), b = await at!.read(name).catch(() => undefined); if (!b) return undefined; const v = unpack(b); if (timing) span("kept", T, name); return v; };
  const write = (name: string, v: unknown) => { let b; try { b = pack(v); } catch (e) { console.warn(`scenery: ${name} ${(e as Error).message}`); return; } at!.write(name, b); };
  const buffers = (o: unknown, out = new Set<Transferable>()): Transferable[] => { if (ArrayBuffer.isView(o)) out.add(o.buffer as ArrayBuffer); else if (o && typeof o === "object") for (const v of Object.values(o)) buffers(v, out); return [...out]; };
  const hand = (m: Told) => post(m, buffers(m));
  own.postMessage = (m, t) => {
    const told = m as Told;
    if ("opened" in told) { const { i, j } = told.opened; if (silent.has(i + "/" + j)) return; if (at) write(`${i}_${j}`, told); }
    else if ("left" in told && silent.has(told.left.join("/"))) return;
    else if ("piece" in told && piece) write(piece, told);
    post(m, t);
  };
  /** The builder opens one square at a time, as the page itself asks it to. */
  const open = (sq: [number, number], from?: Made) => line = line.then(() => make({ data: { open: sq, from, made: ({ place, bed, onto }) => write(`${sq.join("_")}_made`, { place, bed, onto: [...onto] } satisfies Whole) } }));
  const close = (key: string, sq: [number, number]) => { if (!kept.delete(key)) make({ data: { close: sq } }); };
  own.onmessage = async ({ data }) => {
    if ("paint" in data || "land" in data) return make({ data });
    if ("start" in data) { make({ data }); coming = Promise.resolve(store(data.start)).then((s) => { at = s; }); return; }
    await coming; if (!at) return make({ data });
    if ("open" in data) {
      const sq = data.open, key = sq.join("/"); closed.delete(key); const m = await read(sq.join("_")) as Told | undefined;
      if (closed.delete(key)) return hand({ left: sq }); if (!m) return open(sq); kept.add(key); return hand(m);
    }
    if ("close" in data) { const key = data.close.join("/"); closed.add(key); if (!busy.has(key)) close(key, data.close); return; }   // a piece on its way comes first: the page waits for it
    const [i, j, a, b, level] = data.piece, key = i + "/" + j, name = `${i}_${j}_${a}_${b}_${level}`; busy.set(key, (busy.get(key) ?? 0) + 1);
    try {
      const m = await read(name) as Told | undefined; if (m) return hand(m);
      if (kept.has(key)) { const w = await read(`${i}_${j}_made`) as Whole | undefined; if (kept.delete(key)) { silent.add(key); await open([i, j], w && { ...w, onto: new Map(w.onto) }); silent.delete(key); } else await line; }
      piece = name; await make({ data }); piece = "";
    } finally { const n = busy.get(key)! - 1; if (n) busy.set(key, n); else { busy.delete(key); if (closed.has(key)) close(key, [i, j]); } }
  };
}
