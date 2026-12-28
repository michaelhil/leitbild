// What is drawn between two answers. An open look tells about ten times a second where everything is; a screen draws sixty pictures.
//
// The rule: the engine on the server decides where a vehicle is, and this decides nothing. It draws a moment a little before the last
// one told, so there is nearly always a place told before it and one after, and draws the straight way between those two. It never goes
// on past the last place it was told: when nothing comes, what is drawn stands. What it draws is told to nobody: no request holds it.

/** Where something is and how it is turned, as a look tells `at`: degrees, `turn` to the left from north. `pitch` its nose down and `roll` its
 *  left up, where its engine tells them; not set: it lies flat. `up`: metres above the ground there; not set: it is on it. */
export type Place = { readonly lon: number; readonly lat: number; readonly turn: number; readonly up?: number; readonly pitch?: number; readonly roll?: number }
type Told = { readonly time: number; readonly place: Place }

/** m/s: what would have been faster than this from one place told to the next was put there, and did not drive. */
const FASTEST = 90
/** s: a time told that is less than the last by no more than this came late, from another look; by more, the session began anew or went
 *  back to what was kept, and what was told before is of no use. */
const LATE = 1
/** So many places are held: what is drawn lies between two of them. */
const HOLDS = 12
const metres = (a: Place, b: Place): number => Math.hypot((b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180), b.lat - a.lat) * 111_195
const mix = (a: number, b: number, share: number): number => a + (b - a) * share

/** From one angle to another the short way. */
const turned = (a: number, b: number, share: number): number => a + (((b - a) % 360 + 540) % 360 - 180) * share

/** The places of one component as they were told, and where it is drawn at a moment of the session's time. */
export const createWay = () => {
  let told: readonly Told[] = []
  return {
    hear: (time: number, place: Place): void => {
      const last = told.at(-1)
      if (last !== undefined && time < last.time) { if (last.time - time <= LATE) return; told = [] }
      // Of one moment what was told last is so.
      told = [...(last?.time === time ? told.slice(0, -1) : told), { time, place }].slice(-HOLDS)
    },
    at: (time: number): Place | undefined => {
      const next = told.findIndex(one => one.time > time), after = told[next], before = next === -1 ? told.at(-1) : told[next - 1]
      if (before === undefined) return told[0]?.place
      if (after === undefined || metres(before.place, after.place) > FASTEST * (after.time - before.time) + 1) return before.place
      const share = (time - before.time) / (after.time - before.time), a = before.place, b = after.place
      return { lon: mix(a.lon, b.lon, share), lat: mix(a.lat, b.lat, share), turn: turned(a.turn, b.turn, share), ...(a.up === undefined && b.up === undefined ? {} : { up: mix(a.up ?? 0, b.up ?? 0, share) }),
        ...(a.pitch === undefined && b.pitch === undefined ? {} : { pitch: turned(a.pitch ?? 0, b.pitch ?? 0, share) }), ...(a.roll === undefined && b.roll === undefined ? {} : { roll: turned(a.roll ?? 0, b.roll ?? 0, share) }) }
    },
  }
}

/** Real seconds the picture is behind the newest time told: the engine's step, the time to the next answer, and a little for a late one. */
export const BEHIND = 0.2
/** Which moment of the session's time is drawn now. How fast the time runs is read from the answers: it may be set, or an engine may be slow. */
export const createMoment = (behind = BEHIND) => {
  let told: readonly { readonly time: number; readonly now: number }[] = [], drawn = -Infinity
  return {
    /** An answer with this time came `now`, in real seconds. */
    hear: (time: number, now: number): void => {
      const last = told.at(-1)
      if (last !== undefined && time < last.time) { if (last.time - time <= LATE) return; told = [], drawn = -Infinity }
      // The time stood, or the way to the server was lost: how fast it ran before says nothing of now.
      else if (last !== undefined && now - last.now > 1) told = []
      if (told.at(-1)?.time !== time) told = [...told, { time, now }].slice(-30)
    },
    at: (now: number): number | undefined => {
      const first = told[0], last = told.at(-1)
      if (first === undefined || last === undefined) return undefined
      const runs = last.now - first.now > 0.5 ? (last.time - first.time) / (last.now - first.now) : 1
      // The answer that was quickest on its way says best what time it is there.
      const there = Math.max(...told.map(one => one.time + (now - one.now) * runs))
      return drawn = Math.max(drawn, Math.min(last.time, there - behind * runs))
    },
  }
}
