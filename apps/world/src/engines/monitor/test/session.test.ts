// The situation monitor in a session in memory, on made-up answers from outside.
import { expect, test } from 'bun:test'
import { type Data, type Named, checkEngine } from '@leitbild/scenario'
import { AREAS, monitorOver } from '../engine.ts'
import { all, definitions, scenario, start, written } from './definitions.ts'
import { cameras, hour, madeUp, stations } from './outside.ts'
import { sourceAdapters } from '../../../plugins/situation-monitor/adapters/catalog.ts'

const feed = (parameters: Named<Data>, more: object = {}) => ({ of: 'monitor/feed', parameters, ...more })
const rss = (...titles: string[]): string => `<rss><channel>${titles.map((title, i) => `<item><title>${title}</title><link>https://example.org/${title.length}</link><guid>${title}</guid><pubDate>${new Date(hour(-i)).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`

test('the definitions name every sort of source that is read', () => {
  const { adapter } = written.find(one => one.name === 'monitor/feed').parameters
  expect([...adapter['one of']].sort()).toEqual(sourceAdapters.map(one => String(one.id)).sort())
})

test('the prepared scenario starts, and a look tells every feed, and every report with its place, its words and its own times', async () => {
  const outside = madeUp(), one = await start(outside)
  expect(one.answer).toMatchObject({ done: true }); expect(await one.faults()).toBeUndefined()
  expect(await one.variables('/cameras')).toMatchObject({ does: 'waits', holds: 0 }); expect(outside.asked).toEqual([])
  await one.pass(3)
  expect([...outside.asked].sort()).toEqual(['cameras', 'road-weather', 'traffic', 'warnings'])
  expect(await one.variables('/cameras')).toMatchObject({ does: 'has read', 'read at': hour(0), 'next at': hour(1 / 12), gave: 2, holds: 2 })
  expect(await one.variables('/warnings')).toMatchObject({ does: 'has read', 'next at': hour(1 / 6), holds: 1 })
  const reports = await one.reports()
  expect([...reports.keys()].sort()).toEqual(['Camera a', 'Camera b', 'Gale warning', 'The bridge', 'The pass'])
  expect(await one.look(reports.get('Camera a')!.name)).toMatchObject({ of: 'monitor/report/camera#1', parameters: { feed: '/cameras' }, variables: { at: { lon: 10, lat: 60 }, 'measured at': hour(-0.1), media: { list: [{ format: 'image', url: 'https://example.org/a.jpg', available: true }] } } })
  expect(await one.variables(reports.get('The pass')!.name)).toMatchObject({ measures: { 'air-temperature': { is: 0, unit: '°C' }, 'wind-speed': { is: 4, unit: 'm/s' } }, 'measured at': hour(-0.2) })
  expect(await one.look(reports.get('Gale warning')!.name)).toMatchObject({ of: 'monitor/report/warning#1', variables: { at: { lon: 6, lat: 59 }, severity: 'moderate', 'valid from': hour(2), 'valid until': hour(20), link: 'https://example.org/gale', details: { instruction: 'Keep small boats in the harbour.' }, shape: { is: 'area', lines: [{ points: [{ at: { lon: 5, lat: 58 } }, { at: { lon: 7, lat: 58 } }, { at: { lon: 7, lat: 60 } }, { at: { lon: 5, lat: 58 } }] }] } } })
  expect(await one.look(reports.get('The bridge')!.name)).toMatchObject({ of: 'monitor/report/road#1', variables: { 'valid from': hour(5) } })
  expect(await one.faults()).toBeUndefined()
})

test('a feed is read again by the hour outside, not by the time of the session; reports come, change and go', async () => {
  const outside = madeUp(), one = await start(outside)
  await one.pass(3)
  const before = await one.reports()
  await one.pass(900); expect(outside.asked).toHaveLength(4)
  outside.hours = 0.2
  outside.gives.set('cameras', cameras(['b', 'c'])), outside.gives.set('road-weather', stations(17))
  await one.pass(3); expect(outside.asked).toHaveLength(8)
  const after = await one.reports()
  expect([...after.keys()].sort()).toEqual(['Camera b', 'Camera c', 'Gale warning', 'The bridge', 'The pass'])
  expect(after.get('Camera b')!.name).toBe(before.get('Camera b')!.name)
  expect(after.get('The pass')).toMatchObject({ name: before.get('The pass')!.name, variables: { measures: { 'wind-speed': { is: 17 } } } })
  // While the time stands nothing is read, whatever the hour is outside.
  await one.act('/', 'set', { session: { speed: 0 } }); outside.hours = 5; await one.pass(60)
  expect(outside.asked).toHaveLength(8)
})

test('what a station measured before stays beside what it measures now, for as long as its reports are held', async () => {
  const outside = madeUp(), one = await start(outside)
  await one.pass(3)
  const { name } = (await one.reports()).get('The pass')!, reads = async (hours: number, wind: number, measured: number) => { outside.hours = hours, outside.gives.set('road-weather', stations(wind, measured)); await one.pass(3); return (await one.variables(name)).earlier }
  expect((await one.variables(name)).earlier).toBeUndefined()
  expect(await reads(0.5, 7, 0.25)).toEqual({ at: [hour(-0.2)], is: { 'air-temperature': [0], 'wind-speed': [4] } })
  const two = { at: [hour(-0.2), hour(0.25)], is: { 'air-temperature': [0, 0], 'wind-speed': [4, 7] } }
  expect(await reads(1, 9, 0.75)).toEqual(two)
  // Read again with nothing measured since, there is no more of it.
  expect(await reads(1.5, 9, 0.75)).toEqual(two)
  // The feed says that its reports are held for two hours.
  expect(await reads(2.5, 3, 2.25)).toEqual({ at: [hour(0.75)], is: { 'air-temperature': [0], 'wind-speed': [9] } })
  expect(await one.variables(name)).toMatchObject({ 'measured at': hour(2.25), measures: { 'wind-speed': { is: 3 } } })
  // A camera says when its picture is of, and measures nothing.
  expect((await one.variables((await one.reports()).get('Camera a')!.name)).earlier).toBeUndefined()
  expect(await one.faults()).toBeUndefined()
})

test('a feed that cannot be read says why and holds what it gave, for as long as it says; then the reports go', async () => {
  const outside = madeUp(), one = await start(outside)
  await one.pass(3)
  outside.gives.set('cameras', new Error('its source answered with the number 503')), outside.hours = 0.5
  await one.pass(3)
  expect(await one.variables('/cameras')).toMatchObject({ does: 'cannot read', why: 'its source answered with the number 503', 'read at': hour(0), holds: 2 })
  outside.gives.set('cameras', 'no list at all'), outside.hours = 1.1
  await one.pass(3)
  expect(await one.variables('/cameras')).toMatchObject({ does: 'cannot read', holds: 0 }); expect((await one.reports()).has('Camera a')).toBe(false)
  outside.gives.set('cameras', cameras(['a'])), outside.hours = 1.5
  await one.pass(3)
  const cured = await one.variables('/cameras'); expect(cured).toMatchObject({ does: 'has read', holds: 1 }); expect(cured).not.toHaveProperty('why')
  expect(await one.faults()).toBeUndefined()
})

test('kept and started from what was kept, every variable of every report and feed equals that of the session that went on, each second', async () => {
  const outside = madeUp(), store = definitions(), one = await start(outside, store)
  await one.pass(3)
  outside.hours = 0.2, outside.gives.set('cameras', cameras(['b', 'c']))
  await one.session.pass(1) // The readings are begun and not yet written: they are lost to whoever starts from here, and begun again.
  expect(await one.act('/', 'keep', { as: 'agent/one/morning', means: 'The morning.' })).toMatchObject({ done: true })
  const other = await start(outside, store, 'agent/one/morning')
  expect(await all(other)).toEqual(await all(one))
  for (const session of [one, other]) await session.pass(2)
  expect(await all(other)).toEqual(await all(one))
  for (let i = 0; i < 40; i += 1) {
    outside.hours += 0.05
    if (i % 7 === 0) outside.gives.set('road-weather', stations(i))
    if (i === 20) outside.gives.set('cameras', new Error('closed'))
    await one.pass(1); await other.pass(1)
    expect(await all(other)).toEqual(await all(one))
  }
  expect((await one.reports()).get('The pass')).toMatchObject({ variables: { measures: { 'wind-speed': { is: expect.any(Number) } } } })
  expect(await other.faults()).toBeUndefined()
})

test('the standard check of an engine finds nothing', async () => {
  expect(await checkEngine({ definitions: definitions(), code: { monitor: monitorOver(madeUp()) }, scenario: scenario.name, 'kept at': 5, further: 30 })).toEqual([])
})

test('search tells reports by words, feed and place, newest first, and reads nothing', async () => {
  const outside = madeUp(), one = await start(outside)
  await one.pass(3)
  const search = async (sent: Named<Data>) => (await one.act('/monitor', 'search', sent) as unknown as { tells: { found: number; reports: { label: string }[] } }).tells
  expect(await search({})).toMatchObject({ found: 5 })
  expect(await search({ words: 'gale NIGHT' })).toMatchObject({ found: 1, reports: [{ label: 'Gale warning', feed: '/warnings', time: hour(2) }] })
  expect((await search({ feed: '/cameras', most: 1 }))).toMatchObject({ found: 2, reports: [{ feed: '/cameras' }] })
  expect((await search({ near: { lon: 10.7, lat: 59.9 }, within: 1000 })).reports.map(report => report.label)).toEqual(['The pass'])
  expect(await search({ words: 'earthquake' })).toEqual({ found: 0, reports: [] })
  expect(await one.act('/monitor', 'search', { feed: '/nowhere' })).toMatchObject({ done: false, because: 'data' })
  expect(outside.asked).toHaveLength(4)
})

test('read now is refused before its source lets it, and then done', async () => {
  const outside = madeUp(), one = await start(outside)
  await one.pass(3)
  outside.hours = 0.01
  expect(await one.act('/cameras', 'read now')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining(hour(1 / 12)) })
  await one.act('/cameras', 'set', { parameters: { interval: 86400 } }); outside.hours = 0.1
  await one.pass(2); outside.hours = 0.2; await one.pass(2); outside.hours = 0.3
  const asked = outside.asked.length
  expect(await one.act('/cameras', 'read now')).toMatchObject({ done: true }); await one.pass(3)
  expect(outside.asked.filter(list => list === 'cameras').length).toBe(3); expect(outside.asked.length).toBeGreaterThan(asked)
})

test('feeds and areas are taken in, set and taken out while the session runs, and the reports follow', async () => {
  const outside = madeUp({ 'https://example.org/news': rss('Ferry late', 'Snow on the pass') }), one = await start(outside)
  await one.pass(3)
  expect(await one.act('/', 'take in', { name: 'news', ...feed({ label: 'News', adapter: 'rss' }) })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('/news: url') })
  expect(await one.act('/', 'take in', { name: 'news', ...feed({ label: 'News', adapter: 'rss', url: 'http://example.org/news' }) })).toMatchObject({ done: false })
  expect(await one.act('/', 'take in', { name: 'news', ...feed({ label: 'News', adapter: 'rss', url: 'https://example.org/news', retention: 168 }) })).toMatchObject({ done: true })
  await one.pass(3)
  const late = (await one.reports()).get('Ferry late')!
  expect(await one.look(late.name)).toMatchObject({ of: 'monitor/report#1', variables: { 'published at': hour(0) } }); expect(await one.variables(late.name)).not.toHaveProperty('at')
  // A report is what a source said: nobody takes one in by hand.
  expect(await one.act('/monitor', 'take in', { name: 'mine', of: 'monitor/report', parameters: { feed: '/news' }, variables: { label: 'I say so' } })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('/monitor/mine') })
  // So many areas and no more: each report is laid beside all of them.
  const south = { of: 'monitor/area', parameters: { west: 4, south: 57, east: 8, north: 59 } }, areas = (many: number) => ({ name: 'areas', of: 'people/desk', contains: Object.fromEntries(Array.from({ length: many }, (_, i) => [`a${i}`, south])) })
  expect(await one.act('/', 'take in', areas(AREAS + 1))).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining(`a monitor looks in at most ${AREAS} areas, and here are ${AREAS + 1}`) })
  expect(await one.act('/', 'take in', areas(AREAS))).toMatchObject({ done: true }); expect(await one.act('/areas', 'take out')).toMatchObject({ done: true })
  // An area in the south: what lies elsewhere goes, and what says no place stays.
  expect(await one.act('/', 'take in', { name: 'south', of: 'monitor/area', parameters: { west: 4, south: 57, east: 8, north: 59 } })).toMatchObject({ done: true })
  await one.pass(3)
  expect([...(await one.reports()).keys()].sort()).toEqual(['Ferry late', 'Gale warning', 'Snow on the pass'])
  expect(await one.variables('/cameras')).toMatchObject({ gave: 2, holds: 0 })
  expect(await one.act('/south', 'set', { parameters: { south: 70 } })).toMatchObject({ done: false, because: 'engine' })
  expect(await one.act('/south', 'take out')).toMatchObject({ done: true })
  expect(await one.act('/cameras', 'set', { parameters: { most: 1 } })).toMatchObject({ done: true })
  expect(await one.act('/news', 'take out')).toMatchObject({ done: true })
  await one.pass(3)
  expect(await one.variables('/cameras')).toMatchObject({ gave: 2, holds: 1 })
  expect([...(await one.reports()).keys()].sort()).toEqual(['Camera a', 'Gale warning', 'The bridge', 'The pass'])
  // Off, a feed is read no more, and its reports stay.
  expect(await one.act('/traffic', 'set', { parameters: { on: false } })).toMatchObject({ done: true })
  expect(await one.variables('/traffic')).toMatchObject({ does: 'is off', holds: 1 })
  expect(await one.act('/traffic', 'read now')).toMatchObject({ done: false, instead: expect.stringContaining('"on"') })
  expect(await one.act('/traffic', 'set', { parameters: { on: true } })).toMatchObject({ done: true })
  await one.pass(3); expect(await one.variables('/traffic')).toMatchObject({ holds: 1 })
  expect(await one.faults()).toBeUndefined()
})

test('a forecast is one report, for where its feed is put, with the hours that follow; a picture is named and never read', async () => {
  const outside = madeUp(), sample = (hours: number, warm: number) => ({ time: hour(hours), data: { instant: { details: { air_temperature: warm } } } })
  outside.gives.set('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=59.9000&lon=10.7000', JSON.stringify({ properties: { meta: { units: { air_temperature: 'celsius' }, updated_at: hour(-1) }, timeseries: [sample(-2, 1), sample(0, 2), sample(1, 3), sample(2, 4)] } }))
  const at = { lon: 10.7, lat: 59.9 }, one = await start(outside, definitions({
    town: feed({ label: 'The town', adapter: 'met-forecast' }, { at }), film: feed({ label: 'A film', adapter: 'media', format: 'hls', url: 'https://example.org/film.m3u8' }, { at }),
  }))
  await one.pass(3)
  const reports = await one.reports()
  expect(reports.size).toBe(2); expect(outside.asked).toHaveLength(1)
  expect(await one.look(reports.get('The town')!.name)).toMatchObject({ of: 'monitor/report/forecast#1', variables: { at, 'valid at': hour(0), measures: { air_temperature: { is: 2, unit: 'celsius' } }, later: { samples: [{ 'valid at': hour(1) }, { 'valid at': hour(2), measures: { air_temperature: { is: 4 } } }] } } })
  expect(await one.look(reports.get('A film')!.name)).toMatchObject({ of: 'monitor/report/recording#1', variables: { media: { list: [{ format: 'hls', url: 'https://example.org/film.m3u8' }] } } })
})

test('lines, areas with holes and single points from a map outside keep their shape', async () => {
  const square = (from: number, to: number): number[][] => [[from, from], [to, from], [to, to], [from, from]]
  const map = { type: 'FeatureCollection', features: [
    { type: 'Feature', id: 'a', properties: { title: 'A lake' }, geometry: { type: 'Polygon', coordinates: [square(0, 9), square(3, 4)] } },
    { type: 'Feature', id: 'b', properties: { title: 'Two buoys' }, geometry: { type: 'MultiPoint', coordinates: [[1, 2], [3, 4]] } },
    { type: 'Feature', id: 'c', properties: { title: 'A way' }, geometry: { type: 'LineString', coordinates: [[1, 2], [3, 4]] } },
  ] }
  const one = await start(madeUp({ 'https://example.org/map': JSON.stringify(map) }), definitions({ map: feed({ adapter: 'geojson', url: 'https://example.org/map', mapping: { id: '/id', title: '/properties/title' } }) }))
  await one.pass(3)
  const reports = await one.reports(), shape = async (label: string) => (await one.variables(reports.get(label)!.name)).shape as { is: string; lines: { points: unknown[] }[] }
  const sizes = ({ is, lines }: Awaited<ReturnType<typeof shape>>) => [is, ...lines.map(line => line.points.length)]
  expect(sizes(await shape('A lake'))).toEqual(['area', 4, 4])
  expect(sizes(await shape('Two buoys'))).toEqual(['points', 1, 1])
  expect(sizes(await shape('A way'))).toEqual(['line', 2])
})

test('a scenario with a feed that does not fit starts, and the monitor stands and says why', async () => {
  const one = await start(madeUp(), definitions({ town: feed({ adapter: 'met-forecast' }) }))
  expect(await one.faults()).toEqual([{ component: '/monitor', why: expect.stringContaining('/town: a forecast is for where the feed is put') }])
})
