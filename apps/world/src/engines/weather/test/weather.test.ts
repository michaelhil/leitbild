import { expect, test } from 'bun:test'
import { checkDefinition, checkEngine, type Data, type Definition, type Named, type Use } from '@leitbild/scenario'
import { allIn, laidOver } from '@leitbild/view'
import { COMMON, read } from '@shared/components'
import { geoPointFromLonLat } from '../../../core/model/index.ts'
import { advanceWeather, createWeatherField, sampleWeather } from '../../../plugins/weather/cell-field.ts'
import { backgroundAtmosphere, weatherAreaSchema, weatherPluginConfigSchema } from '../../../plugins/weather/model.ts'
import { unitFaults } from '../../../scenarios/tools/units.ts'
import { areasOf, linesIn, onMap } from '../../../views/scenario/shown.ts'
import { legendOf, stateOf } from '../../../views/scenario/states.ts'
import { engine } from '../engine.ts'
import { dateAt } from '../field.ts'
import { definitions, SHOWER, start, written } from './definitions.ts'

const here = { lon: 11.42, lat: 59.12 }, far = { lon: 11.9, lat: 59.4 }
const cellsOf = (parts: Named<Named<Data>>): number => Object.values(parts).reduce((sum, cells) => sum + Object.keys(cells).length, 0)
/** The law alone, with an area in the form of plugins/weather, for so many seconds. */
const lawAlone = (area: object, seconds: number) => {
  const field = createWeatherField(weatherPluginConfigSchema.parse({}), dateAt(0))
  field.influences = [{ objectId: 'a', label: 'a', startsAt: dateAt(0), area: weatherAreaSchema.parse({ plugin: 'weather', type: 'weather_area', id: 'a', label: 'a', ...area }) }]
  for (let time = 1; time <= seconds; time++) advanceWeather(field, dateAt(time))
  return field
}
const rain = { center: [11.42, 59.12], semiMajorAxisM: 3000, semiMinorAxisM: 2000, falloff: 'uniform', atmosphere: { precipitation: { type: 'rain', intensityMmPerHour: 30 }, visibilityM: 1500 } }

test('its definitions are whole, and their units are in the table', () => {
  const units = read([COMMON]).words.units
  for (const one of written) { expect(checkDefinition(one).faults).toBeUndefined(); expect(unitFaults(units, one as never)).toEqual([]) }
})

test('a probe tells the weather and the ground where it is, from time 0 on; the ground is as the law alone has it', async () => {
  const { session, at, ground, look } = await start()
  expect((await look('/')).faults).toBeUndefined()
  expect(await at('/probe')).toMatchObject({ precipitation: 'rain', rain: 30, visibility: 1500, 'air-temperature': 281.15, wetness: 0, severity: 'adverse', advisories: ['Visibility low (adverse): Weather probe'] })
  await session.pass(120)
  const law = lawAlone(rain, 120), state = sampleWeather(law, geoPointFromLonLat(11.42, 59.12)).state
  expect((await at('/probe')).wetness).toBe(+state.surface.wetness.toFixed(3))
  const all = Object.assign({}, ...Object.values(await ground())) as Named<readonly number[]>
  expect(Object.keys(all).sort()).toEqual([...law.cells.keys()].sort())
  for (const [cell, one] of law.cells) expect(all[cell]).toEqual([one.groundTemperatureC, one.wetness, one.standingWater, one.snow, one.ice, one.frost])
})

test('the ground is looked at in part: a look names the part it wants, and what a place lies in is told', async () => {
  const { session, look, act, ground } = await start()
  await session.pass(30)
  const told = await act('/weather', 'weather at', { places: { list: [here, far] } }) as unknown as { tells: { places: Named<Data>[] } }, [wet, dry] = told.tells.places
  expect(dry).not.toHaveProperty('ground')
  const part = await look(wet!.ground as string), parts = await ground()
  expect(part.seen).toMatchObject({ name: wet!.ground, of: 'weather/ground#1', 'moved by': '/weather', variables: { severity: 'adverse' } })
  expect(Object.keys(part.seen!.variables!.cells!).length).toBeLessThanOrEqual(7)
  expect(cellsOf(parts)).toBeGreaterThan(15)
  // The engine itself holds only what is so everywhere else.
  expect(JSON.stringify((await look('/weather')).seen!.variables).length).toBeLessThan(200)
})

test('a large ground is given in several answers, each below the limit', async () => {
  const wide = { of: 'weather/area', at: here, parameters: { 'half-length': 12000, 'half-width': 9000, falloff: 'uniform', precipitation: 'rain', rain: 10 } }
  const { session, look } = await start(definitions({ shower: wide }), { limits: { answer: 20_000 } })
  await session.pass(3)
  const seen = new Set<string>()
  let after: string | undefined, answers = 0
  do {
    const answer = await look('/weather', after === undefined ? {} : { after })
    expect(JSON.stringify(answer).length).toBeLessThanOrEqual(20_000)
    for (const name of Object.keys(answer.seen!.contains ?? {})) seen.add(name)
    after = answer.cut?.after, answers++
  } while (after !== undefined && answers < 100)
  expect(answers).toBeGreaterThan(1)
  expect(seen.size).toBeGreaterThan(50)
})

test('an action that only tells is written as a line and changes nothing', async () => {
  const { session, act, look, ground } = await start()
  await session.pass(10)
  const before = { ground: await ground(), weather: (await look('/weather')).seen, n: (await look('/')).n! }
  const answer = await act('/weather', 'weather at', { places: { list: [here] } })
  expect(answer).toMatchObject({ done: true, n: before.n + 1, tells: { places: [{ ...here, precipitation: 'rain', rain: 30, severity: 'adverse' }] } })
  expect(answer).not.toHaveProperty('now')
  expect({ ground: await ground(), weather: (await look('/weather')).seen }).toEqual({ ground: before.ground, weather: before.weather })
  expect((await look('/weather')).written).toMatchObject([{ n: before.n + 1, action: 'weather at', answer: { done: true } }])
  expect(await act('/weather', 'weather at', { places: { list: [{ lon: 'x' }] } })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('"places"') })
  expect(await act('/weather', 'weather at', { places: { list: Array(513).fill(here) } })).toMatchObject({ done: false, instead: expect.stringContaining('512') })
})

test('told to change, an area moves and changes evenly, and changes once more from where it is', async () => {
  const { session, act, at } = await start()
  expect(await act('/shower', 'change', { where: { lon: 11.5, lat: 59.15 }, within: 100, rain: 10, precipitation: 'rain' })).toMatchObject({ done: true, told: expect.stringContaining('time 100') })
  await session.pass(50)
  expect(await at('/shower')).toMatchObject({ at: { lon: 11.46, lat: 59.135 }, air: { rain: 20, visibility: 1500 }, 'changes until': 100 })
  await act('/shower', 'change', { where: { lon: 11.46, lat: 59.2 }, within: 50, 'half-length': 1000 })
  await session.pass(25)
  expect(await at('/shower')).toMatchObject({ at: { lon: 11.46, lat: 59.1675 }, 'half-length now': 2000, air: { rain: 20 } })
  await session.pass(100)
  expect(await at('/shower')).toMatchObject({ at: { lon: 11.46, lat: 59.2 }, 'half-length now': 1000, 'changes until': null })
})
test('the ground under a moving area is as the law has it with one keyframe', async () => {
  const { session, act, ground } = await start()
  await act('/shower', 'change', { where: { lon: 11.5, lat: 59.15 }, within: 100, precipitation: 'none', rain: 0 })
  await session.pass(130)
  const law = lawAlone({ ...rain, keyframes: [{ atSeconds: 100, center: [11.5, 59.15], atmosphere: { precipitation: { type: 'none', intensityMmPerHour: 0 } } }] }, 130)
  const all = Object.assign({}, ...Object.values(await ground())) as Named<readonly number[]>
  expect(Object.keys(all).sort()).toEqual([...law.cells.keys()].sort())
  for (const [cell, one] of law.cells) expect(all[cell]![1]).toBe(one.wetness)
})
test('what an area did not say begins as it is outside; set anew, it begins anew; what does not fit is refused', async () => {
  const { session, act, at } = await start()
  await act('/shower', 'change', { wind: 23, within: 10 })
  await session.pass(5)
  expect(await at('/shower')).toMatchObject({ air: { wind: (backgroundAtmosphere.windSpeedMps + 23) / 2 } })
  expect(await act('/shower', 'set', { at: { lon: 11.3, lat: 59.1 } })).toMatchObject({ done: true })
  const anew = await at('/shower')
  expect(anew).toMatchObject({ 'changes until': null, at: null }); expect(anew.air).not.toHaveProperty('wind')
  expect(await act('/shower', 'change', { rain: 5 })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('say both') })
  expect(await act('/shower', 'change', { 'half-length': 100_000, 'half-width': 100_000 })).toMatchObject({ done: false, because: 'engine' })
  expect(await act('/shower', 'set', { parameters: { acts: false } })).toMatchObject({ done: true })
  expect(await at('/shower')).toMatchObject({ outline: null })
  expect(await at('/probe')).toMatchObject({ precipitation: 'none' })
  expect(await act('/weather', 'set', { parameters: { 'grid-resolution': 7 } })).toMatchObject({ done: false, because: 'engine', instead: expect.stringContaining('"of"') })
  expect(await act('/weather', 'set', { of: 'weather/weather', parameters: { 'grid-resolution': 7 } })).toMatchObject({ done: true })
})

test('ice is laid on the ground inside an outline; tried, nothing is changed; the parts go when the ground is as elsewhere again', async () => {
  const { act, ground, at, session } = await start(definitions({ shower: null }), {})
  const outline = { list: [{ lon: 11.4, lat: 59.11 }, { lon: 11.44, lat: 59.11 }, { lon: 11.44, lat: 59.13 }, { lon: 11.4, lat: 59.13 }] }
  expect(await act('/weather', 'set ground', { outline, ice: 0.05 }, { tried: true })).toMatchObject({ done: true })
  expect(await ground()).toEqual({})
  expect(await act('/weather', 'set ground', { outline, ice: 0.05 })).toMatchObject({ done: true })
  expect(cellsOf(await ground())).toBeGreaterThan(3)
  await session.pass(1)
  expect((await at('/probe')).ice).toBeGreaterThan(0.04)
  expect(await act('/weather', 'set ground', { outline: { list: outline.list.slice(2) }, ice: 1 })).toMatchObject({ done: false, why: expect.stringContaining('3 corners') })
  await session.pass(3600)
  expect(await ground()).toEqual({})
  expect((await at('/probe')).ice).toBe(0)
})

test('kept in the middle of a change and gone on from, everything is exactly as in the session that went on', async () => {
  const change = { time: 40, component: '/shower', action: 'change', with: { where: { lon: 11.5, lat: 59.15 }, within: 100, wind: 20 } }
  const ice = { time: 60, component: '/weather', action: 'set ground', with: { outline: { list: [{ lon: 11.3, lat: 59.0 }, { lon: 11.4, lat: 59.0 }, { lon: 11.4, lat: 59.05 }] }, ice: 0.7 } }
  // Before the change, and in the middle of it between two steps.
  for (const [keptAt, step] of [[30, 1], [77.5, 0.3]] as const)
    expect(await checkEngine({ definitions: definitions(), code: { weather: engine }, scenario: 'try/region', 'kept at': keptAt, further: 90, step, requests: [change, ice].filter(one => one.time < keptAt) })).toEqual([])
}, 60_000)
test('the session\'s step changes nothing', async () => {
  const run = async (each: number) => { const { session, ground, at } = await start(); for (let time = 0; time < 60; time += each) await session.pass(each); return { ground: await ground(), probe: await at('/probe') } }
  expect(await run(0.25)).toEqual(await run(20))
})
test('what was kept with other data of the ground written into it starts with the engine standing, and says why', async () => {
  const store = definitions(), one = await start(store)
  await one.session.pass(20)
  await one.act('/', 'keep', { as: 'agent/one/wet', means: 'After 20 seconds of rain.' })
  const kept = JSON.parse(JSON.stringify(await store.read('agent/one/wet')))
  kept.contains.weather.parameters = { 'grid-resolution': 7 }
  await store.write({ ...kept, name: 'agent/one/coarser' })
  const { look } = await start(store, { scenario: 'agent/one/coarser', name: 'two' })
  expect(await look('/')).toMatchObject({ faults: [{ component: '/weather', why: expect.stringContaining('grid-resolution') }] })
})

test('another engine reads the weather of a probe in what it moves, of one connected with it, and by asking; it imports nothing', async () => {
  const { session, at, look } = await start(definitions({
    roads: { of: 'road/roads' },
    car: { of: 'road/car', at: here, contains: { weather: { of: 'weather/probe' } } },
    // The car is in another scenario: its engine reads the probe because it is connected with what it moves.
    yard: { of: 'try/yard', at: { lon: 11.3, lat: 59.0 }, contains: { car: { connected: ['../probe'] } } },
  }, { }))
  await session.pass(60)
  const probe = await at('/probe'), car = await at('/car')
  expect((await look('/')).faults).toBeUndefined()
  expect(probe.wetness).toBeGreaterThan(0.1)
  expect(car['reads wetness']).toBeGreaterThan(0.1)
  expect(car['told rain']).toBe(30)
  expect((await at('/yard/car'))['reads wetness']).toBeGreaterThan(0.1)
  // The probe went along with the car, out of the shower: there it is dry air.
  await session.pass(400)
  expect(await at('/car/weather')).toMatchObject({ precipitation: 'none' })
  expect(await at('/probe')).toMatchObject({ precipitation: 'rain' })
  expect(SHOWER.parameters.rain).toBe(30)
})
test('on the map the shower and the ground it wets are areas in the colour of how bad it is there, and only what stands somewhere has a mark', async () => {
  const { session } = await start(definitions({ fog: { of: 'weather/area', at: { lon: 11.6, lat: 59.2 }, parameters: { 'half-length': 1000, 'half-width': 1000, falloff: 'uniform', visibility: 300 } } }))
  await session.pass(60)
  const closes = new AbortController(), answer = await session.look('person one', { from: '/desk', component: '/', open: true }, () => {}, closes.signal); closes.abort()
  if (!answer.done || answer.seen === undefined) throw new Error(JSON.stringify(answer))
  const all = allIn('/', laidOver(undefined, answer.seen as Use)!), known = new Map([...all.values()].flatMap(({ of }) => { const its = written.find(({ name }) => name === of?.replace(/#.*/, '')); return its === undefined ? [] : [[of!, its as unknown as Definition] as const] }))
  const shown = onMap(all, known, 60), one = (name: string) => shown.find(each => each.name === name)!, ground = shown.filter(({ name }) => name.startsWith('/weather/'))
  expect([stateOf(one('/shower'))?.says, stateOf(one('/fog'))?.says]).toEqual(['Weather is adverse', 'Weather is a hazard'])
  expect(ground.length).toBeGreaterThan(0)
  for (const each of [one('/shower'), one('/fog'), ...ground]) { expect(each.visual.filled).toBe(true); const [[ring] = []] = areasOf(linesIn(each.follows.line)); expect(ring!.length).toBeGreaterThan(3); expect(ring!.at(-1)).toEqual(ring![0]!) }
  expect(areasOf(linesIn({ points: [{ at: here }, { at: far }] }))).toEqual([])
  expect([one('/shower').at !== undefined, ...ground.map(({ at }) => at)]).toEqual([true, ...ground.map(() => undefined)])
  expect(legendOf(shown).map(({ sign }) => sign)).toContain('‼')
})
