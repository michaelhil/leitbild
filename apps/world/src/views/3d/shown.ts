// What the view holds of a session: the body of each component that is somewhere, and the places it was told of it. It is told by open
// looks alone, and is asked for each picture what to draw. No page, no map and no session in it.
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { type Definitions, calledIn, definitionOf } from '../scenario/shown.ts'
import { dataOf, isLonLat, visualOf } from '../visuals.ts'
import { type Place, createMoment, createWay } from './between.ts'
import { type Body, bodyOf, momentOf, visual3d } from './visual.ts'

export type Drawn = { readonly name: string; readonly body: Body; readonly place: Place }
/** Where a component is now, as its engine says it; one that says nothing is nowhere, and is not drawn. */
const placeOf = (held: Held): Place | undefined => {
  const at: unknown = dataOf(held, 'at')
  return isLonLat(at) ? { lon: at.lon, lat: at.lat, turn: (at as { readonly turn?: number }).turn ?? 0 } : undefined
}

export const createShown = (behind?: number) => {
  const ways = new Map<string, { readonly body: Body; readonly way: ReturnType<typeof createWay> }>(), moment = createMoment(behind)
  return {
    /** All that the roles see at this time of the session. What is not among it any more is not drawn any more. */
    hear: (all: ReadonlyMap<string, Held>, definitions: Definitions, time: number, now: number): void => {
      moment.hear(time, now)
      for (const name of ways.keys()) if (!all.has(name)) ways.delete(name)
      for (const [name, held] of all) {
        const visual = visual3d(definitionOf(held, definitions)), body = bodyOf(visual, held), place = body && placeOf(held)
        if (body === undefined || place === undefined) { ways.delete(name); continue }
        const way = ways.get(name)?.way ?? createWay()
        way.hear(momentOf(visual, time), place)
        ways.set(name, { body, way })
      }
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
  return (visual?.shows as { readonly label?: string } | undefined)?.label === undefined || bodyOf(visual, held) === undefined || placeOf(held) === undefined ? [] : [{ name: held.name, label: calledIn(held, definition) }]
})
/** What is somewhere and is shown on a map, but says no body for this view: what it means, each once (110). */
export const notDrawn = (all: ReadonlyMap<string, Held>, definitions: Definitions): readonly string[] => [...new Set([...all.values()].flatMap(held => {
  const definition: Definition | undefined = definitionOf(held, definitions)
  return definition === undefined || visualOf(definition, 'map') === undefined || held.role !== undefined || held.name === '/' || bodyOf(visual3d(definition), held) !== undefined || placeOf(held) === undefined ? [] : [definition.means]
}))]
