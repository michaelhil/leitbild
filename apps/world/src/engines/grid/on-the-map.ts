// What the picture of the grid shows of each component: which way it is drawn, its colour, its size, and from how near. Pure: no map in
// it. The visual `map` of a component says as what it is drawn:
//
//   "map": {"code": "grid-network", "as": "line", "bands": {"some": 70, "high": 90, "over": 100}, "shows": {"is": "is", "loading": "loading", …}}
//
//   as      line, bus, unit, load, link or neighbour. A link ends abroad, and a neighbour is shown where the lines go to it.
//   bands   of a line: from which loading, in %, it has the next colour: `high` and `over` are those at which the grid raises its alarms.
import type { Shown } from '../../views/drawing.ts'
import type { LonLat } from '../../views/visuals.ts'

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
  return { ...plain, of: isNone || stands === 'tripped' || stands === 'open' ? 'broken' : 'line', from: pointed || urgent || nominal >= 300 ? 0 : 5.5, colour: COLOURS[stands], size: widthOf(nominal) + (urgent ? 1 : 0) }
}
/** A unit of so many MW and more is seen from far away. */
const LARGE = 300
const linkLook = (shown: Shown): Look => {
  const { is } = shown.follows
  return { ...plain, of: 'link', from: 0, colour: is === 'tripped' ? RED : is === 'blocked' ? GREY : colourIn(shown), size: 3 }
}
/** A ring where the grid meets another one: a point that lies in it is still seen, and pressed. */
const abroad = (colour: string): Look => ({ of: 'abroad', from: 0, colour: WHITE, size: 7, fill: 0.6, edge: colour, wide: 2 })
const pointLook = (shown: Shown): Look | undefined => {
  const { visual, follows } = shown, colour = colourIn(shown), of = 'point' as const
  switch (visual.as) {
    // One with no power is hollow.
    case 'bus': return follows.powered === false ? { of, from: 5.5, colour: WHITE, size: 2.5, fill: 1, edge: RED, wide: 1.5 } : { ...plain, of, from: numberIn(follows, 'nominal') >= 300 ? 0 : 5.5, colour, size: 2.5 }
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

/** Everything the picture draws now. */
export const featuresOf = (all: readonly Shown[], pointed: ReadonlySet<string>): readonly Feature[] => all.flatMap((shown): Feature[] => {
  const { name, ends, at } = shown, isPointed = pointed.has(name), [first, last] = ends ?? []
  const drawn = (look: Look | undefined, geometry: Feature['geometry']): Feature[] => (look === undefined ? [] : [{ type: 'Feature', geometry, properties: { ...look, name, pointed: isPointed, flows: geometry.type === 'LineString' && Math.abs(numberIn(shown.follows, 'flow')) >= FLOWS } }])
  if (shown.visual.as === 'neighbour') return ends === undefined ? [] : drawn(abroad(shown.follows.powered === false ? GREY : colourIn(shown)), { type: 'MultiPoint', coordinates: ends.map(({ lon, lat }) => [lon, lat]) })
  if (shown.visual.as !== 'line' && shown.visual.as !== 'link') return at === undefined ? [] : drawn(pointLook(shown), pointAt(at))
  if (first === undefined || last === undefined) return []
  const isLink = shown.visual.as === 'link', look = isLink ? linkLook(shown) : lineLook(shown, isPointed)
  // A transformer lies in one place: it is seen there only while it is pointed at.
  if (isSame(first, last)) return look === undefined || !isPointed ? [] : drawn({ ...look, of: 'point', size: 4 }, pointAt(first))
  // It is written the way its power flows: from the first end to the last, or below 0 back.
  const way = numberIn(shown.follows, 'flow') < 0 ? [last, first] : [first, last]
  return [...drawn(look, { type: 'LineString', coordinates: way.map(({ lon, lat }) => [lon, lat]) }), ...(isLink ? drawn(abroad(colourIn(shown)), pointAt(last)) : [])]
})
