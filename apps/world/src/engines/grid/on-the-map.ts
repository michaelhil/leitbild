// What the picture of the grid shows of each component: which way it is drawn, its colour, its size, and from how near. Pure: no map in
// it. The visual `map` of a component says as what it is drawn:
//
//   "map": {"code": "grid-network", "as": "line", "bands": {"some": 70, "high": 90, "over": 100}, "shows": {"is": "is", "loading": "loading", …}}
//
//   as      line, bus, unit, load, link or neighbour. A link ends abroad, and a neighbour is shown where the lines go to it.
//   bands   of a line: from which loading, in %, it has the next colour: `high` and `over` are those at which the grid raises its alarms.
import type { Shown } from '../../views/drawing.ts'
import type { State } from '../../views/scenario/states.ts'
import type { LonLat } from '../../views/visuals.ts'
import { type Routes, wayOf } from './routes.ts'

type Has = Shown['follows']
/** `from`: the zoom of the map from which it is drawn; 0, always. `size`: of a point its radius and of a line its width, at zoom 8. */
export type Look = { readonly of: 'line' | 'broken' | 'link' | 'point' | 'abroad'; readonly from: 0 | 5.5 | 7 | 8; readonly colour: string; readonly size: number; readonly fill: number; readonly edge: string; readonly wide: number }
export type Feature = { readonly type: 'Feature'; readonly properties: Look & { readonly name: string; readonly pointed: boolean; readonly flows: boolean }
  readonly geometry: { readonly type: 'LineString'; readonly coordinates: readonly (readonly number[])[] } | { readonly type: 'Point'; readonly coordinates: readonly number[] } | { readonly type: 'MultiPoint'; readonly coordinates: readonly (readonly number[])[] } }

const RED = '#d92d20', GREY = '#8a94a3', PALE = '#b9c0ca', WHITE = '#ffffff'
const LOADED = { little: '#2f6fb0', some: '#b8890b', high: '#e0701a', over: RED } as const
type Bands = { readonly some: number; readonly high: number; readonly over: number }
const numberIn = (follows: Has, name: string): number => { const x = follows[name]; return typeof x === 'number' ? x : 0 }
const colourIn = ({ visual }: Shown): string => (typeof visual.colour === 'string' ? visual.colour : GREY)
const plain = { fill: 1, edge: WHITE, wide: 0 }

/** The higher its voltage, in kV, the wider a line. */
const widthOf = (nominal: number): number => (nominal >= 380 ? 3.6 : nominal >= 300 ? 2.8 : nominal >= 200 ? 2.1 : 1.4)
/** How a line stands: off, or with how much of what it may carry. */
export type Stands = 'tripped' | 'open' | 'no power' | keyof typeof LOADED
export const standsOf = ({ visual, follows }: Shown): Stands => {
  const { is, powered } = follows, { some, high, over } = visual.bands as unknown as Bands, loading = numberIn(follows, 'loading')
  return is === 'tripped' || is === 'open' ? is : powered === false ? 'no power' : loading >= over ? 'over' : loading >= high ? 'high' : loading >= some ? 'some' : 'little'
}
const COLOURS: { readonly [stands in Stands]: string } = { ...LOADED, tripped: RED, open: GREY, 'no power': PALE }
const lineLook = (shown: Shown, pointed: boolean): Look | undefined => {
  // What stands for lines that are not in the model is no line: it is drawn only while it is pointed at.
  const stands = standsOf(shown), nominal = numberIn(shown.follows, 'nominal'), isNone = shown.follows.sort === 'equivalent', urgent = stands === 'over' || stands === 'tripped'
  if (isNone && !pointed) return undefined
  return { ...plain, of: isNone || stands === 'tripped' || stands === 'open' ? 'broken' : 'line', from: urgent || nominal >= 300 ? 0 : 5.5, colour: COLOURS[stands], size: widthOf(nominal) + (urgent ? 1 : 0) }
}
/** A unit of so many MW and more is seen from far away. */
const LARGE = 300
const linkLook = (shown: Shown): Look => {
  const { is } = shown.follows
  return { ...plain, of: 'link', from: 0, colour: is === 'tripped' ? RED : is === 'blocked' ? GREY : colourIn(shown), size: 3 }
}
/** A ring where the grid meets another one: a point that lies in it is still seen, and pressed. */
const abroad = (colour: string): Look => ({ of: 'abroad', from: 0, colour: WHITE, size: 7, fill: 0.6, edge: colour, wide: 2 })
const pointLook = (shown: Shown, islands: ReadonlyMap<string, string>): Look | undefined => {
  const { visual, follows } = shown, colour = colourIn(shown), of = 'point' as const
  switch (visual.as) {
    // One with no power is hollow, and one in an island that split off has the ring of that island.
    case 'bus': {
      if (follows.powered === false) return { of, from: 5.5, colour: WHITE, size: 2.5, fill: 1, edge: RED, wide: 1.5 }
      const edge = islands.get(String(follows.island))
      return edge === undefined ? { ...plain, of, from: numberIn(follows, 'nominal') >= 300 ? 0 : 5.5, colour, size: 2.5 } : { of, from: 0, colour, size: 3, fill: 1, edge, wide: 3 }
    }
    // Its area is what it is built to give, and it is the fuller the more of that it gives.
    case 'unit': {
      const capacity = numberIn(follows, 'capacity'), isTripped = follows.is === 'tripped', now = isTripped ? RED : follows.is === 'offline' ? GREY : colour
      return { of, from: isTripped || capacity >= LARGE ? 0 : 7, colour: now, size: 2 + 0.25 * Math.sqrt(capacity), fill: 0.2 + 0.8 * Math.min(1, Math.max(0, capacity === 0 ? 0 : numberIn(follows, 'output') / capacity)), edge: now, wide: 1.5 }
    }
    case 'load': return { of, from: 8, colour: numberIn(follows, 'served') < numberIn(follows, 'demand') - 0.05 ? RED : colour, size: 3.5, fill: 1, edge: WHITE, wide: 1.5 }
    default: return undefined
  }
}
/** So many MW and more are shown to flow: less is within what the sums of the grid leave open. */
const FLOWS = 5
const isSame = (a: LonLat, b: LonLat): boolean => a.lon === b.lon && a.lat === b.lat
const pointAt = ({ lon, lat }: LonLat): Feature['geometry'] => ({ type: 'Point', coordinates: [lon, lat] })

/** The islands beside the largest, the one with most buses first: their names and their colours. The colours begin anew after so many. */
const APART = ['#c026d3', '#0891b2', '#65a30d', '#a16207', '#4f46e5', '#be123c'] as const
export type Island = { readonly name: string; readonly colour: string }
export const islandsOf = (all: readonly Shown[]): readonly Island[] => {
  const buses = new Map<string, number>()
  for (const { visual, follows: { island, powered } } of all) if (visual.as === 'bus' && powered === true && typeof island === 'string') buses.set(island, (buses.get(island) ?? 0) + 1)
  return [...buses].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1)).slice(1).map(([name], i) => ({ name, colour: APART[i % APART.length]! }))
}

/** Everything the picture draws now. `routes`: the ways of its lines, as soon as they are read; a line without one goes straight from end to end. */
export const featuresOf = (all: readonly Shown[], pointed: ReadonlySet<string>, routes?: Routes, islands = new Map(islandsOf(all).map(({ name, colour }) => [name, colour]))): readonly Feature[] => all.flatMap((shown): Feature[] => {
  const { name, ends, at } = shown, isPointed = pointed.has(name), [first, last] = ends ?? []
  // What is pointed at is drawn from however far.
  const drawn = (look: Look | undefined, geometry: Feature['geometry']): Feature[] => (look === undefined ? [] : [{ type: 'Feature', geometry, properties: { ...look, ...(isPointed ? { from: 0 as const } : {}), name, pointed: isPointed, flows: geometry.type === 'LineString' && Math.abs(numberIn(shown.follows, 'flow')) >= FLOWS } }])
  if (shown.visual.as === 'neighbour') return ends === undefined ? [] : drawn(abroad(shown.follows.powered === false ? GREY : colourIn(shown)), { type: 'MultiPoint', coordinates: ends.map(({ lon, lat }) => [lon, lat]) })
  if (shown.visual.as !== 'line' && shown.visual.as !== 'link') return at === undefined ? [] : drawn(pointLook(shown, islands), pointAt(at))
  if (first === undefined || last === undefined) return []
  const isLink = shown.visual.as === 'link', look = isLink ? linkLook(shown) : lineLook(shown, isPointed)
  // A transformer lies in one place: it is seen there only while it is pointed at.
  if (isSame(first, last)) return look === undefined || !isPointed ? [] : drawn({ ...look, of: 'point', size: 4 }, pointAt(first))
  // It is written the way its power flows: from the first end to the last, or below 0 back.
  const way = wayOf(routes, shown, first, last) ?? [[first.lon, first.lat], [last.lon, last.lat]]
  return [...drawn(look, { type: 'LineString', coordinates: numberIn(shown.follows, 'flow') < 0 ? [...way].reverse() : way }), ...(isLink ? drawn(abroad(colourIn(shown)), pointAt(last)) : [])]
})

/** So many islands are named in the legend. */
const NAMED = 6
/** A line or a link that is drawn from one place to another, and for which no route is there. */
const isStraight = (shown: Shown, routes: Routes): boolean => {
  const [first, last] = shown.ends ?? []
  return first !== undefined && last !== undefined && !isSame(first, last) && shown.follows.sort !== 'transformer' && wayOf(routes, shown, first, last) === undefined
}
/** What the colours and signs of the grid mean, of those that are on the map now. `routes`: those that were read; until then nothing is said of them. */
export const signsOf = (all: readonly Shown[], routes?: Routes): readonly State[] => {
  const of = (as: string): readonly Shown[] => all.filter(({ visual }) => visual.as === as), lines = of('line').filter(({ follows: { sort } }) => sort !== 'equivalent'), units = of('unit'), links = of('link'), loads = of('load')
  const stands = new Set(lines.map(standsOf)), { some, high, over } = (lines[0]?.visual.bands ?? {}) as Partial<Bands>, islands = islandsOf(all), labels = new Map(of('bus').map(({ name, follows: { label } }) => [name.slice(name.lastIndexOf('/') + 1), label]))
  const line = (is: Stands, says: string, sign = '━'): readonly State[] => (stands.has(is) ? [{ says, sign, colour: COLOURS[is] }] : []), any = (is: boolean, says: string, sign: string, colour: string): readonly State[] => (is ? [{ says, sign, colour }] : [])
  const first = (some: readonly Shown[]): string => (some[0] === undefined ? GREY : colourIn(some[0]))
  return [
    ...line('little', `Line loaded below ${some} %`), ...line('some', `Line loaded ${some} to ${high} %`), ...line('high', `Line loaded ${high} to ${over} %`), ...line('over', `Line loaded ${over} % or more`),
    ...line('tripped', 'Line tripped by its protection', '┅'), ...line('open', 'Line open', '┅'), ...line('no power', 'Line with no power'),
    ...any(lines.length > 0, 'The wider a line, the higher its voltage; arrows, from near by: the way the power flows', '›', GREY),
    ...any(routes !== undefined && [...lines, ...links].some(one => isStraight(one, routes)), 'Line that is drawn straight from end to end: its route is not known, or could not be read', '╱', GREY),
    ...any(links.some(({ follows: { is } }) => is === 'runs'), 'Link to another country', '╍', first(links)), ...any(links.some(({ follows: { is } }) => is === 'blocked'), 'Link that is blocked', '╍', GREY), ...any(links.some(({ follows: { is } }) => is === 'tripped'), 'Link that tripped', '╍', RED),
    ...any(links.length > 0, 'Where the grid of another country begins', '○', first(links)),
    ...any(units.length > 0, 'Generating unit: as large as it is built for, as full as what it gives', '●', first(units)), ...any(units.some(({ follows: { is } }) => is === 'tripped'), 'Generating unit that tripped', '●', RED), ...any(units.some(({ follows: { is } }) => is === 'offline'), 'Generating unit that is offline', '●', GREY),
    ...any(loads.length > 0, 'What is served, seen from near by; red: not served whole', '●', first(loads)), ...any(of('bus').some(({ follows: { powered } }) => powered === false), 'Bus with no power', '○', RED),
    ...islands.slice(0, NAMED).map(({ name, colour }): State => ({ says: `Island that split off, at ${String(labels.get(name) ?? name)}`, sign: '◉', colour })), ...any(islands.length > NAMED, `${islands.length - NAMED} islands more, in the same colours`, '◉', GREY),
  ]
}
