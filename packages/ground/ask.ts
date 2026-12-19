// Asking for a file over the open internet, where a connection gets lost now and then and a server is busy for a moment. A file is asked for
// until somebody answers, however long that takes: nobody loses their place over a lost connection.

/** Milliseconds to wait before asking again; the last wait goes on. */
const WAITS = [500, 1000, 2000, 4000];
/** Milliseconds without a single byte after which an answer is given up. */
const SILENT = 10_000;
/** Milliseconds a file may be missing before anybody is told. */
const QUIET = 1000;
/** Answers that say nothing about the file, only about the moment. */
const later = (status: number) => status === 403 || status === 408 || status === 425 || status === 429 || status >= 500;
/** The files that stay without an answer, and why. */
const vain = new Map<symbol, string>(); let tell: ((why?: string) => void) | undefined;
/** Who is told when files stay without an answer (which, and why), and when all have come. */
export const onVain = (to: (why?: string) => void) => { tell = to; };

async function once(url: string, init: RequestInit | undefined, silent: number) {
  const stop = new AbortController(), give = () => stop.abort(new Error(`nothing came for ${silent / 1000} s`)); let clock = setTimeout(give, silent);
  try {
    const r = await fetch(url, { ...init, signal: stop.signal }), parts: Uint8Array[] = []; let size = 0;
    if (r.body) for (const from = r.body.getReader(); ;) { const { done, value } = await from.read(); clearTimeout(clock); if (done) break; parts.push(value); size += value.length; clock = setTimeout(give, silent); }
    const bytes = new Uint8Array(size); let at = 0; for (const p of parts) { bytes.set(p, at); at += p.length; } return { status: r.status, bytes };
  } finally { clearTimeout(clock); }
}
/** A file or a part of one, whole: its status and bytes. A lost connection, a busy server and a server's own fault are asked again until
 *  there is an answer, past the browser's own store from the second time on. */
export async function ask(url: string, init?: RequestInit, waits: readonly number[] = WAITS, silent = SILENT): Promise<{ status: number; bytes: Uint8Array }> {
  const me = Symbol(), t0 = performance.now();
  try {
    for (let k = 0; ; k++) {
      let why: string;
      try { const a = await once(url, k ? { ...init, cache: "no-store" } : init, silent); if (!later(a.status)) return a; why = `answer ${a.status}`; }
      catch (e) { why = String((e as Error)?.message ?? e); }
      if (!vain.has(me) && performance.now() - t0 > QUIET) { console.warn(`no answer, asking on: ${url} (${why})`); vain.set(me, `${url} (${why})`); tell?.(vain.values().next().value); }
      await new Promise((go) => setTimeout(go, waits[Math.min(k, waits.length - 1)]));
    }
  } finally { if (vain.delete(me)) tell?.(vain.values().next().value); }
}
