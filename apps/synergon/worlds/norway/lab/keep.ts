// Finished scenery kept by the lab's server: in each builder of the lab's page, between the page and the builder itself (../builder.ts, unchanged).
// A square or a piece that was made before by the same builder script from the same map, heights and level is handed to the page as it was made then;
// any other is made, handed on, and kept. The server says whether it keeps and under what name (./serve.ts, `KEEP` before the script); that name holds
// the hash of the builder script as built and of the map's edition, so that any change of code, table or map is a new name and nothing old is shown for new.
// The builder reads no setting but `heightTiles` (how much it holds, not what it makes) and the level (in the name): ./keep.test.ts watches that.
import type { Ask, Told } from "../builder.ts"; import { now, span, timing } from "../trace.ts"; import { pack, unpack } from "./pack.ts";

type Own = { onmessage: ((m: { data: Ask }) => unknown) | null; postMessage: (m: unknown, t?: Transferable[]) => void; KEEP?: string };
const own = globalThis as unknown as Own, KEEP = own.KEEP;
if (KEEP && typeof document === "undefined") {
  const make = own.onmessage!, post = own.postMessage.bind(globalThis); let base = "";
  /** The squares handed over as kept, which the builder itself has not opened. */
  const kept = new Set<string>(), closed = new Set<string>(); /** Squares being opened only for a piece of theirs: the page has them already. */ const silent = new Set<string>();
  /** What the builder is making a piece for, while it does. */ let piece = ""; let line: Promise<unknown> = Promise.resolve(); const busy = new Map<string, number>();
  const read = async (name: string) => { const T = now(), r = await fetch(base + name); if (r.status !== 200) return undefined; const v = unpack(await r.arrayBuffer()) as Told; if (timing) span("kept", T, name); return v; };
  const write = (name: string, m: Told) => { let b; try { b = pack(m); } catch (e) { console.warn(`drive lab: ${name} ${(e as Error).message}`); return; } fetch(base + name, { method: "PUT", body: b }).catch(() => {}); };
  const buffers = (o: unknown, out = new Set<Transferable>()): Transferable[] => { if (ArrayBuffer.isView(o)) out.add(o.buffer as ArrayBuffer); else if (o && typeof o === "object") for (const v of Object.values(o)) buffers(v, out); return [...out]; };
  const hand = (m: Told) => post(m, buffers(m));
  own.postMessage = (m, t) => {
    const told = m as Told;
    if ("opened" in told) { const key = told.opened.i + "/" + told.opened.j; if (silent.has(key)) return; write(`${told.opened.i}_${told.opened.j}`, told); }
    else if ("left" in told && silent.has(told.left.join("/"))) return;
    else if ("piece" in told && piece) write(piece, told);
    post(m, t);
  };
  /** The builder opens one square at a time, as the page itself asks it to. */
  const open = (at: [number, number]) => line = line.then(() => make({ data: { open: at } }));
  const close = (key: string, at: [number, number]) => { if (!kept.delete(key)) return void make({ data: { close: at } }); };
  own.onmessage = async ({ data }) => {
    if ("paint" in data) return make({ data });
    if ("start" in data) { const s = data.start; base = `${KEEP}/${encodeURIComponent(s.facts + " " + s.heights + " " + s.level)}/`; return make({ data }); }
    if ("open" in data) {
      const at = data.open, key = at.join("/"); closed.delete(key); const m = await read(at.join("_")).catch(() => undefined);
      if (closed.delete(key)) return hand({ left: at }); if (!m) return open(at); kept.add(key); return hand(m);
    }
    if ("close" in data) { const key = data.close.join("/"); closed.add(key); if (!busy.has(key)) close(key, data.close); return; }   // a piece on its way comes first: the page waits for it
    const [i, j, a, b, level] = data.piece, key = i + "/" + j, name = `${i}_${j}_${a}_${b}_${level}`; busy.set(key, (busy.get(key) ?? 0) + 1);
    try {
      const m = await read(name).catch(() => undefined); if (m) return hand(m);
      if (kept.has(key)) { silent.add(key); await open([i, j]); silent.delete(key); kept.delete(key); }
      piece = name; await make({ data }); piece = "";
    } finally { const n = busy.get(key)! - 1; if (n) busy.set(key, n); else { busy.delete(key); if (closed.has(key)) close(key, [i, j]); } }
  };
}
