// A lost connection is not the end of a visit (ask.ts), and a tile that is not there is no fault (heights.ts).
import { expect, test } from "bun:test"; import { ask, onVain } from "./ask.ts"; import { tilesAt } from "./heights.ts";
const ABC = { status: 200, bytes: new TextEncoder().encode("abc") };
/** A server that answers with these, one after the other, the last one on and on; 0 breaks the connection off, 1 says nothing more. */
const says = (...answers: number[]) => { let k = 0; const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch() { const a = answers[Math.min(k++, answers.length - 1)]!; return a > 1 ? new Response(a === 204 ? null : "abc", { status: a }) : new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(1)); if (!a) c.error(new Error("lost")); } })); }, error: () => new Response(null, { status: 500 }) }); return { url: `http://127.0.0.1:${s.port}`, port: s.port!, asked: () => k, stop: () => s.stop(true) }; };
test("a busy or faulty server is asked again until it answers", async () => {
  const s = says(503, 429, 500, 502, 200); expect(await ask(s.url, undefined, [1])).toEqual(ABC); expect(s.asked()).toBe(5); s.stop();
});
test("nobody there: asked on until somebody is, and which file waits is told after a second, and that it has come", async () => {
  const told: (string | undefined)[] = []; onVain((why) => told.push(why)); const s = says(200), { url, port } = s; s.stop(); let done = false; const a = ask(url, undefined, [5]).then((v) => { done = true; return v; }); await Bun.sleep(500); expect(told).toHaveLength(0); await Bun.sleep(800); expect(done).toBe(false); expect(told).toHaveLength(1); expect(told[0]).toContain(url);
  const again = Bun.serve({ port, hostname: "127.0.0.1", fetch: () => new Response("abc") }); expect(await a).toEqual(ABC); expect(told).toHaveLength(2); expect(told[1]).toBeUndefined(); again.stop(true); onVain(() => {});
});
test("an answer that stops half way is given up and asked for again", async () => { const s = says(1, 200); expect(await ask(s.url, undefined, [1], 100)).toEqual(ABC); expect(s.asked()).toBe(2); s.stop(); });
test("a file that is not there is answered at once, and to the height pyramid it is a hole, whether the server says 404 or 204", async () => {
  for (const no of [404, 204]) { const s = says(no); expect((await ask(s.url)).status).toBe(no); expect(await tilesAt(s.url)(15, 0, 0)).toBeUndefined(); expect(s.asked()).toBe(2); s.stop(); }
});
