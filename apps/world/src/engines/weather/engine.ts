// The weather: the engine that lets it wet, dry, freeze and thaw the ground, and tells what it is at a place. The law lies in
// plugins/weather. Nothing is held between two computings but which hexagons an ellipse covers: the ground is the variable "cells" of its
// parts, components in this engine, so a look names the part it wants, and what is kept goes on from there.
import type { CarriedOut, Data, EngineCode, Named, Read, ReadComponent, Refusal, Requested } from '@leitbild/scenario'
import { hexCellsForPolygon, hexResolution, type HexCellId } from '../../core/spatial/index.ts'
import { geoPointFromLonLat } from '../../core/model/index.ts'
import { advanceWeather, interveneGround, weatherLimits, type WeatherField } from '../../plugins/weather/cell-field.ts'
import { allTold, areaOf, areaTold, type Course, dateAt, frameNow, partAt, placeAt, type Point, weatherOf } from './field.ts'
import { airOf, groundOf } from './words.ts'

const no = (why: string, instead?: string): Refusal => ({ done: false, why, ...(instead === undefined ? {} : { instead }) })
/** What the law refuses, and what the components' data do not allow, comes as a failure in words. */
const orRefuse = <T extends object>(does: () => T): T | Refusal => {
  try { return does() } catch (fault) { return no((fault as Error).message, 'Send what fits. Another "grid-resolution", or another ground to begin from, is set together with "of" of the weather: it then begins anew.') }
}
/** The law goes by whole seconds, counted from 0: nothing is left over between two computings. */
const second = (time: number): number => Math.floor(time + 1e-6)

export const engine: EngineCode = started => {
  const coverage: WeatherField['coverage'] = new Map()
  const unfit = orRefuse(() => weatherOf(started, second(started.computedTo), coverage, true))
  if ('done' in unfit) return unfit
  return {
    compute: (until, read) => orRefuse(() => {
      const from = second(read.computedTo), to = second(until), isNew = until === read.computedTo
      if (from === to && !isNew) return {}
      const weather = weatherOf(read, from, coverage, isNew)
      // One second at a time: the law has a limit on how much it does at once, and the session waits for as long as it takes.
      for (let time = from + 1; time <= to; time++) advanceWeather(weather.field, dateAt(time))
      return allTold(weather, read, to)
    }),
    carryOut: (request, read) => orRefuse(() => carriedOut(request, read, second(read.computedTo), coverage)),
  }
}

const listOf = (x: Data | undefined, what: string): readonly Point[] => {
  const list = (x as { readonly list?: unknown } | null | undefined)?.list
  if (!Array.isArray(list) || !list.every((one): one is Point => typeof one?.lon === 'number' && typeof one?.lat === 'number' && Math.abs(one.lon) <= 180 && Math.abs(one.lat) <= 90))
    throw new Error(`"${what}" has under "list" the places, each with lon and lat`)
  return list
}
const carriedOut = ({ component, action, with: sent, where }: Requested, read: Read, time: number, coverage: WeatherField['coverage']): CarriedOut | Refusal => {
  if (action === 'change') return changed(component, sent, where?.where, read, time, coverage)
  const weather = weatherOf(read, time, coverage, false), { field } = weather
  if (action === 'weather at') {
    const places = listOf(sent.places, 'places')
    if (places.length > weatherLimits.maxSamples) return no(`${places.length} places were sent.`, `Send at most ${weatherLimits.maxSamples} at once.`)
    return { done: true, told: `The weather at ${places.length === 1 ? 'one place' : `${places.length} places`}.`, tells: { places: places.map(place => {
      const ground = partAt(field, place, read)
      return { lon: place.lon, lat: place.lat, ...placeAt(field, place, `${place.lat}, ${place.lon}`), ...(ground === undefined ? {} : { ground }) }
    }) } }
  }
  const corners = listOf(sent.outline, 'outline').map(({ lon, lat }) => geoPointFromLonLat(lon, lat).coordinates), ground = groundOf(sent)
  if (corners.length < 3) return no('An outline has at least 3 corners.')
  if (Object.keys(ground).length === 0) return no('Nothing of the ground was sent.', 'Send its temperature, wetness, standing water, snow, ice or frost.')
  const cells: readonly HexCellId[] = hexCellsForPolygon({ type: 'Polygon', coordinates: [[...corners, corners[0]!]] }, hexResolution(field.config.gridResolution))
  if (cells.length === 0) return no('No hexagon of the ground has its middle inside this outline.', 'Send a larger outline, or a finer "grid-resolution" from the beginning.')
  interveneGround(field, cells, ground)
  return { done: true, told: `The ground is set in ${cells.length === 1 ? 'one hexagon' : `${cells.length} hexagons`}, and goes on from there.`, ...allTold(weather, read, time) }
}
/** An area is told to change: from what it is now, evenly, to what is sent. */
const changed = (name: string, sent: Named<Data>, where: ReadComponent['where'], read: Read, time: number, coverage: WeatherField['coverage']): CarriedOut | Refusal => {
  const area = areaOf(name, read.component(name)!), from = frameNow(area, time), within = (sent.within ?? 0) as number, air = airOf(sent)
  if (sent.where != null && (where === undefined || !('lon' in where))) return no('"where" is no place on the earth.', 'Send it with lon and lat.')
  const { field } = weatherOf(read, time, coverage, false), outside = field.config.atmosphere
  const to = {
    center: where !== undefined && 'lon' in where ? [where.lon, where.lat] as [number, number] : from.center, semiMajorAxisM: (sent['half-length'] ?? from.semiMajorAxisM) as number,
    semiMinorAxisM: (sent['half-width'] ?? from.semiMinorAxisM) as number, rotationDeg: (sent.rotation ?? from.rotationDeg) as number, atmosphere: { ...from.atmosphere, ...air },
  }
  // What the area did not say until now begins as it is outside.
  const begins = Object.fromEntries(Object.keys(air).map(of => [of, outside[of as keyof typeof outside]]))
  const course: Course = { said: area.said, began: time, within, from: { ...from, atmosphere: { ...begins, ...from.atmosphere } }, to }
  const now = weatherOf(read, time, coverage, true, new Map([[name, course]]))
  return {
    done: true, told: within > 0 ? `It changes, and is there at time ${time + within}.` : 'It is changed.',
    variables: { [name]: areaTold(now.field, now.areas.get(name)!, time) },
  }
}
