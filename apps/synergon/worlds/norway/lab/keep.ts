// Finished scenery kept by the lab's server: ../kept.ts in each builder of the lab's page, with that server for a store.
// The server says whether it keeps and under what name (./serve.ts, `KEEP` before the script); that name holds the hash of the builder script as built and of the map's edition,
// so that any change of code, table or map is a new name and nothing old is shown for new. The rest of the name is what the builder was started with: the server is
// told it once and answers with a short name for it, as a railway's line is too long for an address. A server that does not answer keeps nothing.
// The builder reads no setting that changes what it makes, but the level (in the name): ./keep.test.ts watches that.
import { keeping, type Own } from "../kept.ts";

const own = globalThis as unknown as Own & { KEEP?: string }, KEEP = own.KEEP;
if (KEEP && typeof document === "undefined") keeping(own, async (s) => {
  const said = await fetch(KEEP, { method: "POST", body: JSON.stringify([s.facts, s.heights, s.level, s.places, s.course]) }).catch(() => undefined); if (!said?.ok) return undefined; const base = `${KEEP}/${await said.text()}/`;
  return { async read(name) { const r = await fetch(base + name); return r.status === 200 ? r.arrayBuffer() : undefined; }, write(name, b) { fetch(base + name, { method: "PUT", body: b }).catch(() => {}); } };
});
