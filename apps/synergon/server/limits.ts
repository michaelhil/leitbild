// Limits of the synergon server, in one place. The guards apply in deployed mode only (step-1 design,
// "D1 guards in step 1"); a local server has none. Values from PLAN-v7 D1 unless noted.
export const LIMITS = {
  /** PLAN-v7 D1 "Request size": the body of a scene's making or a session's start is at most 64 kB; a send and a command (scene.write
   *  carries a whole record) take sceneBytes. Caddy lets 1 MiB through (deploy/synergon.caddy, request_body). */
  bodyBytes: 64 * 1024,
  /** PLAN-v7 D1 "Live connections": 6 live streams per visitor ... */
  streamsPerVisitor: 6,
  /** ... and 150 in all (PLAN-v7 D1 said 300; lowered after host check H14 of 2026-11-24, with streamBytesMax: at most
   *  150 × 0.5 MB = 75 MB in socket buffers, well under the host's TCP memory pressure threshold of about 240 MB). */
  streamsTotal: 150,
  /** Security review S7: one network block (IPv6 /48, IPv4 /24) holds at most 12 live streams (was 30; H14) ... */
  streamsPerBlock: 12,
  /** Security review M2: bytes queued for one live stream before it is closed as too slow (the browser reconnects and catches up). */
  streamQueueBytes: 1024 * 1024,
  /** Host check H14 (2026-11-24): a live stream is ended after it has been given this many bytes in all, whether or not its
   *  client reads (Linux took about 770 kB per non-reading stream into socket buffers, so the queue limit above never
   *  triggered and TCP memory passed its pressure threshold). The browser reconnects and gets the
   *  scene as it is then. Counted as sent: a change is some 100 to 600 bytes compressed (server/live-stream.ts), so a reading
   *  page gets about a thousand changes or more; to a client that does not take gzip it is the whole scene each time. */
  streamBytesMax: 512 * 1024,
  /** ... and its place still counts in the stream limits until its connection is gone, at most this long (above
   *  idleTimeoutS, after which Bun ends a connection that takes no more bytes), or until its client returns the token of
   *  the stream's last event and so shows that it has read everything (server/room-public.ts). */
  streamDrainMs: 45_000,
  /** PLAN-v7 D1 "Live connections": a heartbeat comment on every stream every 15 s. */
  heartbeatMs: 15_000,
  /** PLAN-v7 D1 (implied by the heartbeat): Bun closes a connection idle longer than this; must stay above the heartbeat. */
  idleTimeoutS: 40,
  /** PLAN-v7 D1 "Edits; queries": 60 edits a minute per visitor (view commands count as edits) ... */
  editsPerMinutePerVisitor: 60,
  /** ... 50 edits a second in all ... */
  editsPerSecondTotal: 50,
  /** ... and 600 queries a minute per visitor (every other request under api/ counts as a query). */
  queriesPerMinutePerVisitor: 600,
  /** Posted commands that only read (campaign B3): 300 a minute per visitor, so that five viewers at one address may each ask
   *  once after every edit of the minute ... */
  postReadsPerMinutePerVisitor: 300,
  /** ... and 60 a second in all: the dearest of them (layer.list) costs 5.9 ms on a hostile scene (data review 4.9), so about
   *  a third of the one thread at worst. */
  postReadsPerSecondTotal: 60,
  /** People in person.report, on the public site: each is one solve, 1 to 17 ms when it is not in memory (the demo's seven: 52 ms,
   *  measured on an M2, 2026-12-02), where the dearest other read costs 6. So a minute of one visitor is at most 2 s of the one
   *  thread and of everyone 16 s; asking for the whole demo 17 times a minute is still fine. */
  reportedPeoplePerMinutePerVisitor: 120,
  reportedPeoplePerMinuteTotal: 960,
  /** Every post, before its body is read and its kind is known: 60 a second per network block (ten edits, and five open pages
   *  that each ask once after every one of them) and 200 in all; each also counts as one of the 600 queries a minute above. */
  postsPerSecondPerBlock: 60,
  postsPerSecondTotal: 200,
  /** Library files: opening the demo for the first time asks for about 120 of the 225 current ones (a rig edition has about 200),
   *  and a browser keeps them for good. 2,400 a minute is 20 people behind one address opening it for the first time in the same
   *  minute; the whole archive (about 3,800 files on 2026-12-02) is more. No limit stood here before (data review S5). */
  libraryFilesPerMinutePerVisitor: 2_400,
  libraryFilesPerMinutePerBlock: 7_200,
  /** Security review S7: ... and makes at most 10 edits a second. */
  editsPerSecondPerBlock: 10,
  /** Security review S2: a request body must arrive within this time. */
  bodyTimeoutMs: 10_000,
  /** PLAN-v7 D1 "Disk": refuse writes when the data disk is nearly full: less than 5 % ... */
  diskMinFreeFraction: 0.05,
  /** ... or less than 200 MB free (step-1 design). */
  diskMinFreeBytes: 200 * 1024 * 1024,
  /** Step-1 design, release watch: how often the deployed server looks where `current` points (it exits when it moved). */
  releaseWatchMs: 2_000,
  /** Step-1 design, after a stream drops: the reconnect delay the browser is told (the `retry:` field of the live channel). */
  retryMs: 2_000,
  /** ... and the one it is told when the server stops for a restart (systemd starts the next after 2 s, which then opens its library). */
  restartRetryMs: 8_000,
  /** How long a stopping server waits for the live streams' last words to leave. */
  stopMs: 150,
  /** The pause between two stored scenes of the self-check after a start (5,000 scenes are then read in under two minutes). */
  selfCheckPauseMs: 20,

  /** A stored public scene itself, without its undo history: the history is bounded on its own (room-model.ts HISTORY_BYTES). */
  sceneBytes: 1024 * 1024,
  /** A whole record sent (PUT) to a local installation, which has no scene limit: 413 too_large above it. */
  sendBytesLocal: 16 * 1024 * 1024,
  sceneInstances: 300,

  // ---- scenes and sessions (the public site holds many; each is a file on disk and, while in use, a scene in memory)
  /** Scenes and sessions made per visitor and hour: enough to try the site and make a few scenes, too few to fill the disk
   *  from one address. Not counted: sends and commands (they are edits, editsPerMinutePerVisitor). */
  createsPerHourPerVisitor: 10,
  /** ... per network block (IPv6 /48, IPv4 /24): a school or an office shares one, so three times the visitor's number (security review S7). */
  createsPerHourPerBlock: 30,
  /** ... and in all per day: even a crowd of visitors adds at most 200 files (each starts under 100 kB) a day. */
  createsPerDayTotal: 200,
  /** The most scenes and sessions on the server. A scene is never deleted automatically; at the limit the least recently
   *  written session nobody has open goes first (server/scene-store.ts). 5,000 × the few hundred kB of a busy scene is about
   *  a gigabyte, which the data disk holds many times over. */
  scenesMax: 5_000,
  /** A session nobody had open and nothing changed for this many days is deleted (owner, 21 December 2026), at the start and
   *  once a day (server/housekeeping.ts). */
  sessionUnusedDays: 7,
  /** A name is 1 to 80 characters: long enough for a sentence, short enough for a title bar and a list on a phone. */
  nameChars: 80,
};
export type Limits = typeof LIMITS;
