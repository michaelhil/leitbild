// From what a source gave to reports as components: which definition each is of, its variables, and where it is. What the text of a
// source means is read by the decoders of the situation monitor; this file says it in the words of the definitions.

import { createHash } from 'node:crypto'
import type { Data, Named, ReadComponent } from '@leitbild/scenario'
import { minimumIntervalFor, recordForSource, sourceRequestUrl } from '../../plugins/situation-monitor/adapters/catalog.ts'
import { decodeSource } from '../../plugins/situation-monitor/adapters/decode.ts'
import { type ExternalRecord as Decoded, geometryBounds, intersectsBounds, type SituationSource, situationSourceSchema } from '../../plugins/situation-monitor/model.ts'

/** A feed as it is to be read. `reads` says in a text what its reports are read from: where it changes, they are another source's. */
export type Feed = {
  readonly source: SituationSource; readonly address: string; readonly reads: string; readonly on: boolean; readonly most: number
  /** In seconds: how often it is read, and how often its sort of source may be read at most. */
  readonly every: number; readonly least: number
}
export type Bounds = readonly [west: number, south: number, east: number, north: number]
export type Report = { readonly of: string; readonly variables: Named<Data> }

const lonLat = (here: ReadComponent): [number, number] | undefined => (here.where !== undefined && 'lon' in here.where ? [here.where.lon, here.where.lat] : undefined)

/** Reads the parameters of a feed, or says in words what does not fit. */
export const feedOf = (here: ReadComponent): Feed | string => {
  const { label, adapter, interval, retention, attribution, url, dataset, format, mapping, on, most } = here.parameters, point = lonLat(here)
  if (adapter === undefined) return 'it does not say its sort of source: set "adapter"'
  if (adapter === 'met-forecast' && point === undefined) return 'a forecast is for where the feed is put, and it is put nowhere on the earth: set its "at"'
  const said = Object.fromEntries(Object.entries({ url, dataset, format, mapping, point: adapter === 'met-forecast' || adapter === 'media' ? point : undefined }).filter(([, x]) => x !== undefined))
  const read = situationSourceSchema.safeParse({ id: 'feed', name: label, adapter, intervalSeconds: interval, retentionHours: retention, ...(attribution === undefined ? {} : { attribution }), ...said })
  if (!read.success) return read.error.issues.map(({ path, message }) => (path.length === 0 ? message : `${path.join('.')}: ${message}`)).join('; ')
  const source = read.data, least = minimumIntervalFor(source)
  return { source, on: on !== false, most: most as number, address: sourceRequestUrl(source), reads: `${source.adapter} ${sourceRequestUrl(source)}${mapping === undefined ? '' : ` ${JSON.stringify(mapping)}`}`, least, every: Math.max(least, source.intervalSeconds) }
}
export const boundsOf = ({ parameters: { west, south, east, north } }: ReadComponent): Bounds | string =>
  [west, south, east, north].some(edge => typeof edge !== 'number') ? 'it does not say all four of its edges: set "west", "south", "east" and "north"'
    : (south as number) >= (north as number) ? 'its southern edge is not south of its northern one' : [west, south, east, north] as unknown as Bounds

const timeOf = (one: Decoded): number => Date.parse(saidTime(one) ?? one.retrievedAt)
const measuresOf = (one: Decoded): Data => Object.fromEntries(one.measurements.map(({ id, value, unit }) => [id, { is: value, unit }]))

/** Notices of a road and of the weather are told apart by their source, so that they look different on the map. */
const NOTICES: Named<string> = { vegvesen: 'monitor/report/road', 'met-alerts': 'monitor/report/warning' }
/** The definition a report is of, by what its decoder found it to be, and by the sort of its source. */
const definitionOf = (one: Decoded, adapter: string): string => ({
  report: 'monitor/report', event: NOTICES[adapter] ?? 'monitor/report/notice', observation: 'monitor/report/measurement', forecast: 'monitor/report/forecast',
  feature: 'monitor/report/place', media: one.category === 'camera' ? 'monitor/report/camera' : 'monitor/report/recording',
})[one.kind]

type Coordinates = readonly (number | Coordinates)[]
/** Every line in the coordinates of a line or an area, each as its points: of an area its edge, and that of each hole in it. */
const linesIn = (coordinates: Coordinates): Data[] => (typeof (coordinates[0] as Coordinates)[0] === 'number'
  ? [{ points: (coordinates as [number, number][]).map(([lon, lat]) => ({ at: { lon, lat } })) }] : (coordinates as Coordinates[]).flatMap(linesIn))
const placeOf = ({ geometry }: Decoded): { at?: Data; shape?: Data } => {
  if (geometry === undefined) return {}
  if (geometry.type === 'Point') return { at: { lon: geometry.coordinates[0], lat: geometry.coordinates[1] } }
  const [west, south, east, north] = geometryBounds(geometry)
  // Single points are no way from one to the next: each is a line of its own.
  const shape = geometry.type === 'MultiPoint' ? { is: 'points', lines: geometry.coordinates.flatMap(one => linesIn([one])) }
    : { is: geometry.type.endsWith('Polygon') ? 'area' : 'line', lines: linesIn(geometry.coordinates) }
  return { at: { lon: (west + east) / 2, lat: (south + north) / 2 }, shape }
}
/** When a report is of, as far as its source says: the hour a forecast is for, else when it was measured, given out, or holds from. */
const saidTime = (one: Decoded): string | undefined => one.validAt ?? one.observedAt ?? one.publishedAt ?? one.validFrom
/** The source gives numbers and no words. */
const FORECAST = 'A forecast for this place. Nothing of it was measured. What is said of the next hours is counted from the hour it is a forecast for.'
const reportOf = (one: Decoded, { adapter }: SituationSource, address: string, later: readonly Decoded[]): Report => {
  const details = Object.fromEntries(Object.entries(one.details).filter(([, said]) => said !== ''))
  const said = {
    label: one.title, says: one.kind === 'forecast' ? FORECAST : one.summary, link: one.url === address ? undefined : one.url, about: one.category, severity: one.severity, time: saidTime(one), event: details.situationId,
    'measured at': one.observedAt, 'published at': one.publishedAt, 'changed at': one.updatedAt, 'valid at': one.validAt, 'valid from': one.validFrom, 'valid until': one.validUntil,
    details: Object.keys(details).length > 0 ? details : undefined, measures: one.measurements.length > 0 ? measuresOf(one) : undefined,
    later: later.length > 0 ? { samples: later.map(each => ({ 'valid at': each.validAt!, measures: measuresOf(each) })) } : undefined,
    media: one.media.length > 0 ? { list: one.media as unknown as Data } : undefined, ...placeOf(one),
  }
  return { of: definitionOf(one, adapter), variables: Object.fromEntries(Object.entries(said).filter(([, x]) => x !== undefined && x !== '')) as Named<Data> }
}

/** So many earlier measurements of one report are held at most. */
const EARLIER = 24
/** What was measured before, in columns, for there are hundreds of stations: `was` says the last, and those before it. Only what is older than what is
 *  told now, and not from before `since`. Undefined: nothing, or it is nothing that is measured. */
export const earlierIn = (was: Named<Data>, now: Named<Data>, since: number): Data | undefined => {
  const at = now['measured at'], last = was['measured at']
  if (typeof at !== 'string' || now.measures === undefined) return undefined
  const { at: times, is: columns } = (was.earlier ?? { at: [], is: {} }) as unknown as { readonly at: readonly string[]; readonly is: Named<readonly (number | null)[]> }
  const all = times.map((time, i): { readonly time: string; readonly is: Named<number | null> } => ({ time, is: Object.fromEntries(Object.entries(columns).map(([name, each]) => [name, each[i] ?? null])) }))
  if (typeof last === 'string') all.push({ time: last, is: Object.fromEntries(Object.entries((was.measures ?? {}) as unknown as Named<{ readonly is: number }>).map(([name, { is }]) => [name, is])) })
  const held = all.filter(({ time }) => Date.parse(time) < Date.parse(at) && Date.parse(time) >= since).slice(-EARLIER)
  if (held.length === 0) return undefined
  return { at: held.map(({ time }) => time), is: Object.fromEntries([...new Set(held.flatMap(({ is }) => Object.keys(is)))].map(name => [name, held.map(({ is }) => is[name] ?? null)])) }
}

/** How many of the hours that follow a forecast says. */
const HOURS_ON = 48
/** The samples of a forecast are one report: the one nearest to now, and those after it. */
const asOne = (samples: readonly Decoded[], now: number): [Decoded, readonly Decoded[]][] => {
  const all = [...samples].sort((a, b) => timeOf(a) - timeOf(b)), far = (one: Decoded): number => Math.abs(timeOf(one) - now)
  const nearest = all.reduce((best, one, i) => (far(one) < far(all[best]!) ? i : best), 0)
  return all.length === 0 ? [] : [[{ ...all[nearest]!, id: 'forecast' }, all.slice(nearest + 1, nearest + 1 + HOURS_ON)]]
}

/** The reports in what a source gave, by the name each has in the monitor: the newest `most` of those in the areas. It fails where the text is not what the feed says it is. */
export const reportsIn = (name: string, { source, address }: Feed, text: string, at: number, areas: readonly Bounds[], most: number): { readonly gave: number; readonly reports: ReadonlyMap<string, Report> } => {
  const all = decodeSource(source, text, new Date(at).toISOString()).map(one => recordForSource(one, source))
  if (new Set(all.map(one => one.id)).size !== all.length) throw new Error('two of its reports have one id')
  const each = source.adapter === 'met-forecast' ? asOne(all, at) : all.map((one): [Decoded, readonly Decoded[]] => [one, []])
  const inAreas = each.filter(([{ geometry }]) => geometry === undefined || areas.length === 0 || areas.some(area => intersectsBounds(geometryBounds(geometry), [...area])))
  const held = inAreas.sort(([a], [b]) => timeOf(b) - timeOf(a) || (a.id < b.id ? -1 : 1)).slice(0, most)
  // The name of a report follows from its feed and the id its source gives it, so it is the same each time it is read.
  const called = name.slice(name.lastIndexOf('/') + 1).slice(0, 40).trimEnd().replace(/-$/, '')
  const nameOf = (id: string): string => `${called} ${createHash('sha256').update(`${name}\n${id}`).digest('hex').slice(0, 12)}`
  return { gave: each.length, reports: new Map(held.map(([one, later]) => [nameOf(one.id), reportOf(one, source, address, later)])) }
}
