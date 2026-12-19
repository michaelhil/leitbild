// Asking for a file over the open internet, where a connection gets lost now and then and a server is busy for a moment.

/** Milliseconds to wait before asking again: four times, each wait twice the last. */
const WAITS = [500, 1000, 2000, 4000];
/** A file or a part of one, whole: its status and bytes. A lost connection, a busy server (429) and a server's own fault (5xx) are asked again;
 *  after the last try the fault is thrown or the status told. */
export async function ask(url: string, init?: RequestInit, waits: readonly number[] = WAITS): Promise<{ status: number; bytes: Uint8Array }> {
  for (let k = 0; ; k++) {
    const last = k === waits.length;
    try { const r = await fetch(url, init), bytes = new Uint8Array(await r.arrayBuffer()); if (last || r.status !== 429 && r.status < 500) return { status: r.status, bytes }; }
    catch (e) { if (last) throw e; }
    await new Promise((go) => setTimeout(go, waits[k]));
  }
}
