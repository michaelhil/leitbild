// The weather as the law holds it, made of what the components say, and what the components are told of it. The law lies in
// plugins/weather: the air by its areas, and the ground of each hexagon, second by second.
import type { Data, Named, Read, ReadComponent, Use } from '@leitbild/scenario'
import { geoPointFromLonLat, type IsoTimestamp } from '../../core/model/index.ts'
import { hexCellAtPoint, hexCellBoundary, hexCellCenter, hexCellId, hexCellResolution, hexParentCell, hexResolution, type HexCellId } from '../../core/spatial/index.ts'
import { coverageFor, sampleWeather, weatherLimits, type WeatherField } from '../../plugins/weather/cell-field.ts'
import { frameAt, weatherInfluenceEllipsePolygon, type WeatherInfluenceEntry } from '../../plugins/weather/influence.ts'
import { backgroundAtmosphere, initialGround, type WeatherArea, type WeatherSurface } from '../../plugins/weather/model.ts'
import { airOf, airTold, fromHeld, groundOf, held, NOWHERE, outlineOf, placeTold, rounded, severityOf } from './words.ts'

/** The law counts in dates. Time 0 of the session is the first second of 1970 to it; no date is told. */
export const dateAt = (time: number): IsoTimestamp => new Date(time * 1000).toISOString() as IsoTimestamp

/** An area at one time, as the law has it. */
export type Frame = Pick<WeatherArea, 'center' | 'semiMajorAxisM' | 'semiMinorAxisM' | 'rotationDeg' | 'atmosphere'>
/** What an area was last told to change to. `said` is what it was put at and set to then: set anew, it begins anew from that. */
export type Course = { readonly said: string; readonly began: number; readonly within: number; readonly from: Frame; readonly to: Frame }
export type Area = { readonly here: ReadComponent; readonly said: string; readonly course: Course | undefined; readonly entry: WeatherInfluenceEntry }

/** An area and its course: the one it has, or the one it is told now. */
export const areaOf = (name: string, here: ReadComponent, told?: Course): Area => {
  const { at, parameters: p } = here
  if (at === undefined || !('lon' in at)) throw new Error(`${name}: a weather area is put in lon and lat`)
  const atmosphere = airOf(p), as: Frame = {
    center: [at.lon, at.lat], semiMajorAxisM: (p['half-length'] ?? 4000) as number, semiMinorAxisM: (p['half-width'] ?? 2000) as number, rotationDeg: (p.rotation ?? 0) as number, atmosphere,
  }
  const said = JSON.stringify(as), had = told ?? here.variables.course as Course | null | undefined, course = had?.said === said ? had : undefined
  const area: WeatherArea = {
    plugin: 'weather', type: 'weather_area', id: name as never, label: name, ...(course === undefined ? as : course.within > 0 ? course.from : course.to),
    enabled: p.acts !== false, priority: (p.priority ?? 0) as number, falloff: p.falloff === 'uniform' ? 'uniform' : 'linear',
    keyframes: course !== undefined && course.within > 0 ? [{ atSeconds: course.within, ...course.to }] : [],
  }
  return { here, said, course, entry: { objectId: name, label: name, area, startsAt: dateAt(course?.began ?? 0) } }
}
export const frameNow = ({ entry }: Area, time: number): Frame => {
  const { center, semiMajorAxisM, semiMinorAxisM, rotationDeg, atmosphere } = frameAt(entry, dateAt(time))
  return { center, semiMajorAxisM, semiMinorAxisM, rotationDeg, atmosphere }
}

const isOf = (read: Read, of: string) => (name: string): boolean => read.component(name)!.ofs.includes(of)
const partsOf = (read: Read): readonly string[] => read.moves.filter(isOf(read, 'weather/ground'))
/** The part of the ground a hexagon lies in: the one hexagon that is a step larger. */
const partOf = (cell: HexCellId): HexCellId => hexParentCell(cell, hexResolution(Math.max(0, hexCellResolution(cell) - 1)))

export type Weather = { readonly field: WeatherField; readonly areas: ReadonlyMap<string, Area>; readonly from: string }
/** `coverage` holds which hexagons an ellipse covers: it follows from the ellipse alone. `checks`: whether what is said is new. */
export const weatherOf = (read: Read, time: number, coverage: WeatherField['coverage'], checks: boolean, told: ReadonlyMap<string, Course> = new Map()): Weather => {
  const { parameters, variables } = read.component(read.engine)!, resolution = (parameters['grid-resolution'] ?? 8) as number
  if (!Number.isInteger(resolution)) throw new Error(`"grid-resolution" is a whole number, and not ${resolution}`)
  const surface: WeatherSurface = { ...initialGround, ...groundOf(parameters) }, from = JSON.stringify([resolution, ...held(surface)])
  const ground = variables.ground as { readonly is: Data; readonly from: string } | null | undefined
  if (ground != null && ground.from !== from) throw new Error('the ground there is now began with another "grid-resolution" or from another ground')
  const cells = new Map<HexCellId, WeatherSurface>()
  for (const part of partsOf(read)) for (const [id, numbers] of Object.entries((read.component(part)!.variables.cells ?? {}) as Named<Data>)) {
    if (checks && (hexCellResolution(hexCellId(id)) !== resolution || !part.endsWith(`/${partOf(id as HexCellId)}`))) throw new Error(`${part}: the hexagon ${id} is not of this part of the ground`)
    cells.set(id as HexCellId, fromHeld(numbers))
  }
  const areas = new Map(read.moves.filter(isOf(read, 'weather/area')).map(name => [name, areaOf(name, read.component(name)!, told.get(name))]))
  const at = dateAt(time), field: WeatherField = {
    config: { gridResolution: resolution, atmosphere: { ...backgroundAtmosphere, ...airOf(parameters) } as WeatherField['config']['atmosphere'], surface }, at, epoch: dateAt(0), revision: 0,
    background: ground == null ? surface : fromHeld(ground.is), cells, coverage,
    influences: [...areas.values()].map(one => one.entry).filter(one => one.area.enabled).sort((a, b) => a.area.priority - b.area.priority || (a.objectId < b.objectId ? -1 : 1)),
  }
  if (checks) fits(field)
  return { field, areas, from }
}
/** What the law could not carry is refused where it is said, and not when an area has come there. */
const fits = (field: WeatherField): void => {
  if (field.influences.length > weatherLimits.maxInfluences) throw new Error(`more than ${weatherLimits.maxInfluences} weather areas act at once`)
  const all = new Set<HexCellId>(field.cells.keys())
  for (const entry of field.influences) for (const at of [entry.startsAt, dateAt(Date.parse(entry.startsAt) / 1000 + (entry.area.keyframes[0]?.atSeconds ?? 0))])
    for (const cell of coverageFor(field, entry, at)) all.add(cell)
  if (all.size > weatherLimits.maxCells) throw new Error(`the weather areas cover ${all.size} hexagons of the ground, and at most ${weatherLimits.maxCells} are worked out: make them smaller, or "grid-resolution" lower`)
}

export type Point = { readonly lon: number; readonly lat: number }
export const placeAt = (field: WeatherField, { lon, lat }: Point, label: string): Named<Data> => placeTold(sampleWeather(field, geoPointFromLonLat(lon, lat)).state, label)
export const areaTold = (field: WeatherField, area: Area, time: number): Named<Data> => {
  const { here, course, entry } = area, now = frameNow(area, time), [lon, lat] = now.center, until = course && course.began + course.within
  return {
    'half-length now': rounded(now.semiMajorAxisM, 1), 'half-width now': rounded(now.semiMinorAxisM, 1), 'rotation now': rounded(now.rotationDeg, 1),
    air: airTold(now.atmosphere), severity: severityOf(sampleWeather(field, geoPointFromLonLat(lon, lat)).state),
    outline: entry.area.enabled ? outlineOf(weatherInfluenceEllipsePolygon({ ...entry.area, ...now }), 3) : null,
    'changes until': until !== undefined && until > time ? until : null, course: (course ?? null) as unknown as Data,
    ...(course !== undefined ? { at: { lon: rounded(lon, 6), lat: rounded(lat, 6) } } : here.variables.at == null ? {} : { at: null }),
  }
}
/** Everything the components are told of the weather at this time: each probe, each area, and the parts of the ground, which come and go. */
export const allTold = ({ field, areas, from }: Weather, read: Read, time: number): { readonly variables: Named<Named<Data>>; readonly takesIn: Named<Use>; readonly takesOut: readonly string[] } => {
  const parts = new Map<string, { [cell: string]: Data }>(), severity = new Map<string, string>(), RANKS = ['normal', 'notice', 'adverse', 'hazard']
  for (const [cell, ground] of field.cells) {
    const part = partOf(cell), now = severityOf(sampleWeather(field, hexCellCenter(cell)).state)
    const cells = parts.get(part) ?? {}
    cells[cell] = held(ground), parts.set(part, cells)
    if (RANKS.indexOf(now) >= RANKS.indexOf(severity.get(part) ?? 'normal')) severity.set(part, now)
  }
  const there = partsOf(read), inside = (part: string): string => `${read.engine}/${part}`, variablesOf = (part: string): Named<Data> => ({ cells: parts.get(part)!, severity: severity.get(part)! })
  return {
    variables: {
      [read.engine]: { ground: { is: held(field.background), from } },
      ...Object.fromEntries(read.moves.filter(isOf(read, 'weather/probe')).map(name => {
        const { where, parameters } = read.component(name)!
        return [name, where !== undefined && 'lon' in where ? placeAt(field, where, String(parameters.label ?? name)) : NOWHERE]
      })),
      ...Object.fromEntries([...areas].map(([name, area]) => [name, areaTold(field, area, time)])),
      ...Object.fromEntries([...parts.keys()].filter(part => there.includes(inside(part))).map(part => [inside(part), variablesOf(part)])),
    },
    takesIn: Object.fromEntries([...parts.keys()].filter(part => !there.includes(inside(part))).map(part =>
      [part, { of: 'weather/ground', parameters: { outline: outlineOf(hexCellBoundary(part as HexCellId)) }, variables: variablesOf(part) }])),
    takesOut: there.filter(name => !parts.has(name.slice(name.lastIndexOf('/') + 1))),
  }
}

/** The part of the ground a place lies in, where there is one: its ground is not as it is elsewhere. */
export const partAt = (field: WeatherField, { lon, lat }: Point, read: Read): string | undefined => {
  const cell = hexCellAtPoint(geoPointFromLonLat(lon, lat), hexResolution(field.config.gridResolution))
  return field.cells.has(cell) ? `${read.engine}/${partOf(cell)}` : undefined
}
