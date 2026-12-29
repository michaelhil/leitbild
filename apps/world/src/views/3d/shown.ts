// What the view holds of a session: the body of each component that is somewhere, and the places it was told of it. It is told by open
// looks alone, and is asked for each picture what to draw. No page, no map and no session in it.
import type { Definition, Visual } from '@leitbild/scenario'
import { type Held, placeOf } from '@leitbild/view'
import { type Definitions, calledIn, definitionOf } from '../scenario/shown.ts'
import { dataOf, followed, isLonLat, visualOf } from '../visuals.ts'
import { type Place, createMoment, createWay } from './between.ts'
import { A_CAR, type Body, bodyOf, momentOf, nearOf, visual3d } from './visual.ts'

export type Drawn = { readonly name: string; readonly body: Body; readonly place: Place }
/** Where a component is now; one that says no place of its own is nowhere, and is not drawn, also where what it is in has one. A heading
 *  that its visual shows is how it is turned: to the right from north, as a vessel tells it. So with how it is tilted. Its place
 *  says how far `up` it is, over the ground there. */
const standsAt = (held: Held, visual?: Visual): Place | undefined => {
  const at: unknown = dataOf(held, 'at') === undefined ? undefined : placeOf(held), { heading, pitch, roll } = visual === undefined ? {} : followed(visual, held)
  const { turn = 0, up = 0 } = (at ?? {}) as { readonly turn?: number; readonly up?: number }
  return isLonLat(at) ? { lon: at.lon, lat: at.lat, turn: typeof heading === 'number' ? -heading : turn, ...(up === 0 ? {} : { up }),
    ...(typeof pitch === 'number' ? { pitch } : {}), ...(typeof roll === 'number' ? { roll } : {}) } : undefined
}

export const createShown = (behind?: number) => {
  const ways = new Map<string, { readonly body: Body; readonly way: ReturnType<typeof createWay> }>(), moment = createMoment(behind)
  /** What was heard last: all that the roles saw, and the time it was. */
  let last: { readonly all: ReadonlyMap<string, Held>; readonly time: number } | undefined
  /** Where a component is at this time, on its way or as the beginning of one. One that has no body or is nowhere has no way. */
  const goes = (name: string, held: Held, definitions: Definitions, time: number): void => {
    const visual = visual3d(definitionOf(held, definitions)), body = bodyOf(visual, held), place = body && standsAt(held, visual)
    if (body === undefined || place === undefined) { ways.delete(name); return }
    const way = ways.get(name)?.way ?? createWay()
    way.hear(momentOf(visual, time), place)
    ways.set(name, { body, way })
  }
  return {
    /** All that the roles see at this time of the session. What is not among it any more is not drawn any more. */
    hear: (all: ReadonlyMap<string, Held>, definitions: Definitions, time: number, now: number): void => {
      last = { all, time }
      moment.hear(time, now)
      for (const [name, held] of all) goes(name, held, definitions, time)
      // What another sees near it, and no role sees by itself.
      const near = new Set<string>()
      for (const held of all.values()) {
        const visual = visual3d(definitionOf(held, definitions))
        for (const { name, at } of nearOf(visual, held)) if (!all.has(name) && !near.has(name)) {
          const { lon, lat, turn = 0 } = at as unknown as Place, way = ways.get(name)?.way ?? createWay()
          near.add(name), way.hear(momentOf(visual, time), { lon, lat, turn }), ways.set(name, { body: A_CAR, way })
        }
      }
      for (const name of ways.keys()) if (!all.has(name) && !near.has(name)) ways.delete(name)
    },
    /** A definition came: what was heard before it and is not drawn yet may be drawn now. While the time stands nothing is told again, and it
     *  would never be. What is drawn already goes on its way as it was. */
    learn: (definitions: Definitions): void => {
      if (last !== undefined) for (const [name, held] of last.all) if (!ways.has(name)) goes(name, held, definitions, last.time)
    },
    /** What to draw now, in real seconds. */
    at: (now: number): readonly Drawn[] => {
      const time = moment.at(now)
      return time === undefined ? [] : [...ways].flatMap(([name, { body, way }]) => { const place = way.at(time); return place === undefined ? [] : [{ name, body, place }] })
    },
  }
}
/** What somebody may want to go along with: it has a body, and a label of its own. */
export const toGoAlong = (all: ReadonlyMap<string, Held>, definitions: Definitions): readonly { readonly name: string; readonly label: string }[] => [...all.values()].flatMap(held => {
  const definition = definitionOf(held, definitions), visual = visual3d(definition)
  return (visual?.shows as { readonly label?: string } | undefined)?.label === undefined || bodyOf(visual, held) === undefined || standsAt(held) === undefined ? [] : [{ name: held.name, label: calledIn(held, definition) }]
})
/** What is somewhere and is shown on a map, but says no body for this view: what it means, each once (110). */
export const notDrawn = (all: ReadonlyMap<string, Held>, definitions: Definitions): readonly string[] => [...new Set([...all.values()].flatMap(held => {
  const definition: Definition | undefined = definitionOf(held, definitions)
  return definition === undefined || visualOf(definition, 'map') === undefined || held.role !== undefined || held.name === '/' || bodyOf(visual3d(definition), held) !== undefined || standsAt(held) === undefined ? [] : [definition.means]
}))]
