// A lost connection is not the end of a visit (ask.ts), and a tile that is not there is no fault (heights.ts).
import { expect, test } from "bun:test"; import { ask } from "./ask.ts"; import { tilesAt } from "./heights.ts";
/** A server that answers with these, one after the other; 0 breaks the connection off. */
const says = (...answers: number[]) => { let k = 0; const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch() { const a = answers[Math.min(k++, answers.length - 1)]!; return a ? new Response(a === 204 ? null : "abc", { status: a }) : new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(1)); c.error(new Error("lost")); } })); }, error: () => new Response(null, { status: 500 }) }); return { url: `http://127.0.0.1:${s.port}`, asked: () => k, stop: () => s.stop(true) }; };
test("a busy or faulty server is asked again, and what it says at last is what counts", async () => {
  const s = says(503, 429, 200); expect(await ask(s.url, undefined, [1, 1, 1])).toEqual({ status: 200, bytes: new TextEncoder().encode("abc") }); expect(s.asked()).toBe(3); s.stop();
  const t = says(500); expect((await ask(t.url, undefined, [1, 1])).status).toBe(500); expect(t.asked()).toBe(3); t.stop();
});
test("nobody there: asked as often as it may be, then the fault is thrown", async () => {
  const s = says(200), { url } = s; s.stop(); const t0 = performance.now(); expect(ask(url, undefined, [20, 20])).rejects.toThrow(); await ask(url, undefined, [20, 20]).catch(() => {}); expect(performance.now() - t0).toBeGreaterThan(35);
});
test("a file that is not there is answered at once, and to the height pyramid it is a hole, whether the server says 404 or 204", async () => {
  for (const no of [404, 204]) { const s = says(no); expect((await ask(s.url)).status).toBe(no); expect(await tilesAt(s.url)(15, 0, 0)).toBeUndefined(); expect(s.asked()).toBe(2); s.stop(); }
});
