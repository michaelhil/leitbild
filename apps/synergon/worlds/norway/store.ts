// Where a visitor's browser keeps finished scenery (./kept.ts): its Cache store, one cache a square, which holds the square, what it was made into and its pieces, and goes as a whole.
// A name holds the builder script (its own name carries its hash), the map's edition and the browser, as engines round some sums differently in the last bit: after a change of a rule,
// a table, the map or the browser nothing old is found, and what lies under another such name goes at the next start. Then come the files, level, places and line this page was started with.
// The heights have no edition: what is older than DAYS is made again. Over the cap (settings.keepMost) the squares made longest ago go. Whoever reads a square that has just gone makes it.
import type { Start } from "./builder.ts"; import type { Store } from "./kept.ts"; import { settings } from "./settings.ts";
const HOME = "norway-kept/", DAYS = 7, MADE = "x-made";
/** What the store asks of the browser. */
export interface Browser { caches: CacheStorage; /** Bytes this site keeps in all. */ used(): Promise<number>; now(): number; agent: string }
const here = (): Browser => ({ caches, used: async () => (await navigator.storage.estimate()).usage ?? 0, now: () => Date.now(), agent: navigator.userAgent });

/** `say`: told once whether scenery is kept ("on", "off", "refused: …") and once when the oldest begins to go ("full"). */
export async function browserStore(s: Start, say: (word: string) => void, browser = here): Promise<Store | undefined> {
  if (!s.keep) { say("off"); return undefined; }
  try {
    const { caches, used, now, agent } = browser(), sum = async (v: unknown) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(v))))].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
    const version = `${HOME}${await sum([s.keep, agent])}/`, start = version + await sum([s.facts, s.heights, s.level, s.places, s.course]) + "/", square = (name: string) => name.split("_").slice(0, 2).join("_");
    /** When a cache's square was made; 0 where it holds none. */
    const made = async (cache: string) => Number((await caches.match("/" + cache.split("/").at(-1)!, { cacheName: cache }))?.headers.get(MADE) ?? 0), old = (t: number) => now() - t > DAYS * 864e5;
    const all = async () => (await caches.keys()).filter((c) => c.startsWith(HOME)); await caches.keys();
    // what is out of date goes beside the work: the first square does not wait for it, and whoever reads looks at the age too
    const tidy = async () => { for (const c of await all()) if (!c.startsWith(version) || old(await made(c))) await caches.delete(c); }; tidy().catch((e) => console.warn("scenery: " + (e as Error).message));
    let full = false, refused = false; const cap = () => settings.keepMost * 1e9;
    /** Lets the square go that was made longest ago, but not `but`; false where there is none. */
    const less = async (but: string) => { if (!full) { full = true; say("full"); } const by = (await Promise.all((await all()).filter((c) => c !== but).map(async (c) => ({ c, t: await made(c) })))).sort((a, b) => a.t - b.t)[0]; return !!by && caches.delete(by.c); };
    const put = async (name: string, b: Uint8Array<ArrayBuffer>) => {
      const c = start + square(name); for (;;) try { await (await caches.open(c)).put("/" + name, new Response(b, { headers: { [MADE]: String(now()) } })); break; } catch (e) { if ((e as Error).name !== "QuotaExceededError" || !await less(c)) throw e; }
      if (name === square(name)) while (await used() > cap() && await less(c)); };
    say("on");
    return { async read(name) { const c = start + square(name), r = await caches.match("/" + name, { cacheName: c }); if (r && old(Number(r.headers.get(MADE)))) { await caches.delete(c); return undefined; } return r?.arrayBuffer(); },
      write(name, b) { if (!refused) put(name, b).catch((e) => { if (!refused) { refused = true; say("refused: " + (e as Error).message); } }); } };
  } catch (e) { say("refused: " + (e as Error).message); return undefined; }
}
