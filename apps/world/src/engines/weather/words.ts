// The weather's data in the words of its definitions, and as the law holds it: the names, the units, and the order of the numbers
// of one hexagon of the ground.
import type { Data, Named } from '@leitbild/scenario'
import type { GeoJsonPolygon } from '../../core/model/index.ts'
import { weatherAdvisories, weatherPresentationSeverityForState } from '../../plugins/weather/conditions.ts'
import type { WeatherAtmosphere, WeatherAtmospherePatch, WeatherState, WeatherSurface } from '../../plugins/weather/model.ts'

type Numbers = Exclude<keyof WeatherAtmosphere, 'precipitation'>
const AIR: readonly (readonly [string, Numbers, places: number])[] = [
  ['air-temperature', 'airTemperatureC', 2], ['humidity', 'humidity', 3], ['wind', 'windSpeedMps', 2],
  ['wind-from', 'windDirectionDeg', 1], ['visibility', 'visibilityM', 0], ['clouds', 'cloudCover', 3],
]
const GROUND: readonly (readonly [string, keyof WeatherSurface, places: number])[] = [
  ['ground-temperature', 'groundTemperatureC', 2], ['wetness', 'wetness', 3], ['standing-water', 'standingWater', 3],
  ['snow', 'snow', 3], ['ice', 'ice', 3], ['frost', 'frost', 3],
]
/** The law counts in degrees Celsius, the definitions in K, the one unit of temperature. */
const KELVIN = 273.15
const isWarmth = (name: string): boolean => name.endsWith('temperature')
export const rounded = (x: number, places: number): number => +x.toFixed(places)
const toLaw = (name: string, x: number): number => (isWarmth(name) ? rounded(x - KELVIN, 6) : x)
const told = (name: string, x: number, places: number): number => rounded(isWarmth(name) ? x + KELVIN : x, places)
const said = (all: Named<Data>, name: string): number | undefined => (all[name] ?? undefined) as number | undefined

/** What is said of the air, for the law: what is not set is left out. */
export const airOf = (all: Named<Data>): WeatherAtmospherePatch => {
  const type = all.precipitation as string | null | undefined ?? undefined, rain = said(all, 'rain')
  if ((type === undefined && rain !== undefined) || (type !== undefined && (type === 'none' ? (rain ?? 0) !== 0 : rain === undefined)))
    throw new Error(`it says precipitation ${type ?? 'not at all'} and rain ${rain ?? 'not at all'}: say both, and rain 0 where nothing falls`)
  return {
    ...Object.fromEntries(AIR.flatMap(([name, law]) => { const x = said(all, name); return x === undefined ? [] : [[law, toLaw(name, x)]] })),
    ...(type === undefined ? {} : { precipitation: { type: type.replace(' ', '_') as WeatherAtmosphere['precipitation']['type'], intensityMmPerHour: rain ?? 0 } }),
  }
}
export const airTold = (air: WeatherAtmospherePatch): Named<Data> => ({
  ...Object.fromEntries(AIR.flatMap(([name, law, places]) => { const x = air[law]; return x === undefined ? [] : [[name, told(name, x, places)]] })),
  ...(air.precipitation === undefined ? {} : { precipitation: air.precipitation.type.replace('_', ' '), rain: rounded(air.precipitation.intensityMmPerHour, 2) }),
})
export const groundOf = (all: Named<Data>): Partial<WeatherSurface> =>
  Object.fromEntries(GROUND.flatMap(([name, law]) => { const x = said(all, name); return x === undefined ? [] : [[law, toLaw(name, x)]] }))

/** One hexagon as it is held: its numbers as the law has them, not rounded, so that what is kept goes on exactly. */
export const held = (ground: WeatherSurface): readonly number[] => GROUND.map(([, law]) => ground[law])
export const fromHeld = (x: unknown): WeatherSurface => {
  if (!Array.isArray(x) || x.length !== GROUND.length || !x.every((one, i) => Number.isFinite(one) && (i === 0 ? Math.abs(one) <= 100 : one >= 0 && one <= 1)))
    throw new Error(`${JSON.stringify(x)} is not the ground of a hexagon: a temperature in degrees Celsius and five numbers from 0 to 1`)
  return Object.fromEntries(GROUND.map(([, law], i) => [law, x[i]])) as WeatherSurface
}

export const severityOf = (state: WeatherState): string => weatherPresentationSeverityForState(state)
/** What a probe tells. `label` is what its advisories call the place. */
export const placeTold = (state: WeatherState, label: string): Named<Data> => ({
  ...airTold(state.atmosphere), ...Object.fromEntries(GROUND.map(([name, law, places]) => [name, told(name, state.surface[law], places)])),
  severity: severityOf(state),
  advisories: weatherAdvisories({ id: label, label, alerts: [] } as never, state, '' as never).map(one => one.message),
})
/** What a probe tells where nothing says where it is: nothing is set. */
export const NOWHERE: Named<Data> = {
  ...Object.fromEntries([...AIR, ...GROUND].map(([name]) => [name, null])), precipitation: null, rain: null, severity: null, advisories: [],
}
/** An outline as a line on the map: the points of its edge. */
export const outlineOf = (edge: GeoJsonPolygon, every = 1): Data => ({
  points: edge.coordinates[0]!.filter((_, i) => i % every === 0).map(([lon, lat]) => ({ at: { lon: rounded(lon!, 5), lat: rounded(lat!, 5) } })),
})
