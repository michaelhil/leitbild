// The shared places by themselves, for the page as it is made (worlds/norway/lab/serve.ts); a release has them in Synergon's own server.
//   bun packages/place/serve.ts [--port 4341] [--library http://127.0.0.1:4340]      `library`: a Synergon that serves its components' cards
import { openPlaces } from "./host.ts";
const word = (name: string, otherwise: string) => { const k = process.argv.indexOf("--" + name); return k < 0 ? otherwise : process.argv[k + 1]!; }, library = word("library", "http://127.0.0.1:4340");
const places = openPlaces(async (is) => { const r = await fetch(`${library}/components/${is}.json`); if (!r.ok) throw new Error(`${library} has no component ${is}`); return r.json(); });
const server = Bun.serve({ port: Number(word("port", "4341")), hostname: "127.0.0.1", websocket: places.websocket, fetch: (q, s) => places.answer(q, s, new URL(q.url).pathname.slice(1), /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(q.headers.get("origin") ?? "")) });
console.log(`Shared places at ws://127.0.0.1:${server.port}/<place>/<session>`);
