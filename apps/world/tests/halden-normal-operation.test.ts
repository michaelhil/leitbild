import { describe, expect, test } from 'bun:test'
import { geoPointFromLonLat, type IsoTimestamp } from '../src/core/model/index.ts'
import { atmosphereAt } from '../src/packs/weather/influence.ts'
import { weatherAreaSchema, weatherPackConfigSchema } from '../src/packs/weather/model.ts'
import { builtinScene, worldForm } from '../src/scenarios/definitions.ts'
import { sceneConfigs } from '../src/core/scenes/compile.ts'
import { textsOf } from '../src/core/scenes/stored.ts'

const { arranged: quiet, told } = builtinScene('halden-normal-operation')
const { arranged: offsite } = builtinScene('halden-offsite-power-restoration')

// The walkthrough Scenario: the loss-of-offsite-power demo's setup with
// nothing scheduled, plus a rain shower that drifts over the units.
describe('Halden: normal operation', () => {
  test('keeps the offsite demo\'s units, grid, connections, start time and view', () => {
    expect(quiet.label).toBe('Halden: normal operation')
    const plants = Object.entries(offsite.parts).filter(([, thing]) => ['pwr', 'halden-four-unit-grid'].includes(thing.is))
    expect(plants).toHaveLength(5)
    for (const [id, thing] of plants) expect(quiet.parts[id]).toEqual(thing)
    expect(quiet.connections).toEqual(offsite.connections)
    expect(quiet.conditions.date).toBe(offsite.conditions.date!)
    expect(quiet.opens).toEqual(offsite.opens)
  })

  test('schedules nothing: no events and nothing said, so no brief, fault or guidance', () => {
    expect([quiet.events, told.says]).toEqual([undefined, undefined])
  })

  test('moves a rain shower over the four units and on past them', () => {
    const scene = builtinScene('halden-normal-operation')
    const baseline = weatherPackConfigSchema.parse(sceneConfigs(quiet, textsOf(scene), worldForm).packConfigs.weather).atmosphere
    const startsAt = quiet.conditions.date! as IsoTimestamp
    const [id, shower] = Object.entries(quiet.parts).find(([, thing]) => thing.is === 'weather-area')!
    const centre = shower.at as { readonly lon: number; readonly lat: number }
    const area = weatherAreaSchema.parse({ type: 'weather_area', pack: 'weather', id, label: shower.label, center: [centre.lon, centre.lat], ...shower.set })
    const entries = [{ objectId: area.id, label: area.label, area, startsAt }]
    const units = Object.values(quiet.parts).filter(thing => thing.is === 'pwr').map(({ at }) => { const { lon, lat } = at as { lon: number; lat: number }; return [lon, lat] as [number, number] })
    expect(units).toHaveLength(4)
    const rainAt = (seconds: number): number[] => units.map(([lon, lat]) => atmosphereAt(
      baseline, entries, geoPointFromLonLat(lon, lat), new Date(Date.parse(startsAt) + seconds * 1000).toISOString(),
    ).atmosphere.precipitation.intensityMmPerHour)
    expect(rainAt(0).every(rain => rain === 0)).toBe(true)
    expect(rainAt(900).every(rain => rain > 5)).toBe(true)
    expect(rainAt(2700).every(rain => rain === 0)).toBe(true)
  })
})
