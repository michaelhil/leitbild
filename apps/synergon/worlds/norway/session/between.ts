// Follows apps/world/src/views/3d/between.ts at 70f214500 (which moment is drawn); the way between two places is this page's own (./way.ts).
// Which moment of a session's time the page draws now. An open look tells about ten times a second where everything is; the page draws sixty pictures.
// The engine on the server decides where a vehicle is, and this decides nothing: it only says which moment lies a little before the newest one told, so
// that there is nearly always a place told before it and one after. How fast the session's time runs is read from the answers: it may be set faster or
// slower, and an engine may be slow. The same rule as the model's own 3D view (apps/world/src/views/3d/between.ts), which this page may not import.

/** s: a time told that is less than the last by no more than this came late, from another look; by more, the session began anew or went back to what was
 *  kept, and what was told before is of no use. */
export const LATE = 1;

/** `behind`: real seconds the picture is behind the newest time told. */
export function createMoment(behind: () => number) {
  let told: { time: number; now: number }[] = [], drawn = -Infinity;
  return {
    /** An answer with this time came `now`, in real seconds. False: it came late and says nothing new; "anew": the time went back, all before it is void. */
    hear(time: number, now: number): boolean | "anew" {
      const last = told.at(-1); let anew = false;
      if (last && time < last.time) { if (last.time - time <= LATE) return false; told = []; drawn = -Infinity; anew = true; }
      // the time stood, or the way to the server was lost: how fast it ran before says nothing of now
      else if (last && now - last.now > 1) told = [];
      if (told.at(-1)?.time !== time) { told.push({ time, now }); if (told.length > 30) told.shift(); }
      return anew ? "anew" : true;
    },
    /** How many seconds of the session pass in a real one, as the answers show it. */
    get runs() { const first = told[0], last = told.at(-1); return first && last && last.now - first.now > .5 ? (last.time - first.time) / (last.now - first.now) : 1; },
    /** The moment to draw, `now` in real seconds; nothing before the first answer. It never goes back. */
    at(now: number): number | undefined {
      if (!told.length) return undefined; const runs = this.runs;
      // the answer that was quickest on its way says best what time it is there
      const there = Math.max(...told.map((t) => t.time + (now - t.now) * runs)); return drawn = Math.max(drawn, there - behind() * runs);
    },
  };
}
export type Moment = ReturnType<typeof createMoment>;
