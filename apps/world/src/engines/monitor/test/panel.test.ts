// What the panel of the monitor reads and requests, with what a desk sees of a session in memory.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { type Data, type Definition, definitionOver, type Named, type Seen } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { pageOf } from '../../../views/test/mounted.ts'
import { layersOn, seenOn } from '../../../views/scenario/layers.ts'
import { areasOf, isAreaIn, linesIn, onMap } from '../../../views/scenario/shown.ts'
import { drawnIn } from '../../../views/course.ts'
import { byEvent, coursesOf, feedOf, feedsIn, howRead, isStanding, labelIn, linksOf, measuredOf, mediaOf, reportsIn, untilInWords } from '../seen.ts'
import { definitions, type Running, start, written } from './definitions.ts'
import { hour, madeUp, MORNING, stations } from './outside.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const people = new Map((written as readonly Definition[]).map(one => [one.name, one]))
const whole = (name: string): Definition => { const own = people.get(name.replace(/#.*/, ''))!; return own.of === undefined ? own : definitionOver(whole(own.of), own) }
/** Everything the desk sees, as the page gives it to the panel. */
const givenIn = async ({ look }: Running) => {
  const all = new Map<string, Held>(), has = new Map<string, Definition>()
  const collect = async (name: string): Promise<void> => {
    const { contains = {}, ...own } = await look(name) as unknown as Seen, inner = Object.keys(contains).map(one => (name === '/' ? `/${one}` : `${name}/${one}`))
    all.set(name, { ...own, name, contains: inner })
    if (own.of !== undefined && people.has(own.of.replace(/#.*/, ''))) has.set(own.of, whole(own.of))
    for (const one of inner) await collect(one)
  }
  await collect('/')
  return { all, definitions: has, held: all.get('/monitor')! }
}
const row = (record: string, start: number, situation = 's') => ({ type: 'Feature', geometry: null, properties: { SITUATION_ID: situation, RECORD_ID: record, LOCATION_DESCRIPTION: `Bridge ${record}`, DESCRIPTION: 'Works.', SITUATION_TYPE: 'MaintenanceWorks', START_TIME: hour(start), COORDINATES_FOR_DISPLAY_LONGITUDE: 10.5, COORDINATES_FOR_DISPLAY_LATITUDE: 59.5 } })

test('the reports stand the newest first, those of one event together, and the feeds with what they do and why', async () => {
  const features = [row('a', -5), row('b', 30), row('c', 10, 'other')], outside = madeUp({ traffic: JSON.stringify({ type: 'FeatureCollection', totalFeatures: 3, features }), cameras: new Error('its source answered with the number 503') })
  const one = await start(outside)
  await one.pass(3)
  const given = await givenIn(one), reports = reportsIn(given)
  expect(reports.map(labelIn)).toEqual(['Bridge b', 'Bridge c', 'Gale warning', 'The pass', 'Bridge a'])
  expect(byEvent(reports).map(event => event.map(labelIn))).toEqual([['Bridge b', 'Bridge a'], ['Bridge c'], ['Gale warning'], ['The pass']])
  expect(feedOf(given, reports[0]!)).toBe('Traffic and roadworks')
  expect(feedsIn(given).map(({ name, is }) => [name, is.does, is.why ?? undefined])).toEqual([
    ['/cameras', 'cannot read', 'its source answered with the number 503'], ['/road-weather', 'has read', undefined], ['/traffic', 'has read', undefined], ['/warnings', 'has read', undefined],
  ])
})
test('a report that was picked is pointed at, for as long as it is there', async () => {
  const outside = madeUp({ 'https://example.org/news': '<rss><channel><item><title>Ferry late</title><link>https://example.org/1</link><guid>1</guid></item></channel></rss>' }), one = await start(outside)
  await one.act('/', 'take in', { name: 'news', of: 'monitor/feed', parameters: { label: 'News', adapter: 'rss', url: 'https://example.org/news' } })
  await one.pass(3)
  const reports = await one.reports(), at = (report: string) => one.act('/monitor', 'point at', { report }), points = async () => (await one.variables('/monitor'))['points at']
  expect(await at(reports.get('Camera a')!.name)).toMatchObject({ done: true })
  expect(await points()).toBe(reports.get('Camera a')!.name)
  expect(await at(reports.get('Ferry late')!.name)).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('no place') })
  expect(await at('/cameras')).toMatchObject({ done: false, because: 'engine' })
  expect(await points()).toBe(reports.get('Camera a')!.name)
  expect(await one.act('/cameras', 'take out')).toMatchObject({ done: true })
  await one.pass(3)
  expect(await points()).toBeUndefined()
  await at((await one.reports()).get('The pass')!.name)
  expect(await one.act('/monitor', 'point at')).toMatchObject({ done: true })
  expect(await points()).toBeUndefined()
  expect(await one.faults()).toBeUndefined()
})
test('the hours of a forecast are drawn quantity by quantity, and one that a later hour does not say is not made up', async () => {
  const sample = (hours: number, details: Named<Data>) => ({ time: hour(hours), data: { instant: { details } } })
  const outside = madeUp({ 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=59.9000&lon=10.7000': JSON.stringify({ properties: { meta: { units: { air_temperature: 'celsius', wind: 'm/s', once: 'mm' } }, timeseries: [sample(0, { air_temperature: -2, wind: 3, once: 1 }), sample(1, { air_temperature: 0, wind: 3 }), sample(3, { air_temperature: 2 })] } }) })
  const one = await start(outside, definitions({ town: { of: 'monitor/feed', at: { lon: 10.7, lat: 59.9 }, parameters: { label: 'The town', adapter: 'met-forecast' } } }))
  await one.pass(3)
  const [report] = reportsIn(await givenIn(one)); expect(report!.is.says).toStartWith('A forecast for this place.')
  const courses = coursesOf(report!)
  expect(courses.map(({ name, unit, points }) => [name, unit, points.map(({ is }) => is)])).toEqual([['air_temperature', 'celsius', [-2, 0, 2]], ['wind', 'm/s', [3, 3]]])
  expect(drawnIn(courses[0]!, 300, 100)).toEqual({ runs: ['0,100 100,50 300,0'], low: -2, high: 2, zero: 50 })
  expect(drawnIn(courses[1]!, 300, 100)).toMatchObject({ runs: ['0,50 300,50'], zero: undefined })
})
test('what a station measured is drawn as dots once it measured twice, and nothing is made up between them', async () => {
  const outside = madeUp(), one = await start(outside), its = async () => { const given = await givenIn(one); return reportsIn(given).find(report => labelIn(report) === 'The pass')! }
  const { default: Report } = await import('../Report.svelte') as { default: Parameters<typeof render>[0] }, drawn = async () => render(Report, { props: { report: await its(), feed: 'Measured road weather', said: undefined, goes: undefined } as never }).body
  await one.pass(3)
  expect(measuredOf(await its())).toEqual([])
  expect(await drawn()).toContain('once it has measured again')
  outside.hours = 0.5, outside.gives.set('road-weather', stations(8, 0.25)); await one.pass(3)
  const courses = measuredOf(await its())
  expect(courses.map(({ name, unit, points }) => [name, unit, points.map(({ is }) => is)])).toEqual([['air-temperature', '°C', [0, 0]], ['wind-speed', 'm/s', [4, 8]]])
  expect(courses[0]!.points.map(({ at }) => new Date(at).toISOString())).toEqual([hour(-0.2), hour(0.25)])
  const page = await drawn()
  expect(page.match(/<circle/g)).toHaveLength(2); expect(page).not.toContain('<polyline'); expect(page).toContain('Measured:')
  // What it measures now stands in words too.
  expect(page).toContain('wind speed')
})
test('the panel says the hour outside, when each feed was read, and that nothing new is read while the time stands', async () => {
  const outside = madeUp({ cameras: new Error('its source answered with the number 503') }), one = await start(outside)
  await one.pass(3)
  const { default: Panel } = await import('../panels/monitor.svelte') as { default: Parameters<typeof render>[0] }
  const drawn = async (): Promise<string> => render(Panel, { props: { ...await givenIn(one), definition: undefined, visual: {}, follows: {}, lines: [], time: 3, date: undefined, broken: undefined, may: () => true, request: async () => ({ done: true }) } as never }).body
  const runs = await drawn()
  expect(runs).toContain('outside, where you are'); expect(runs).toContain('severity moderate'); expect(runs).toContain('>cannot be read</span>'); expect(runs).not.toContain('nothing new is read')
  expect(await one.act('/', 'set', { session: { speed: 0 } })).toMatchObject({ done: true })
  expect(isStanding(await givenIn(one))).toBe(true)
  const stands = await drawn()
  expect(stands).toContain('nothing new is read'); expect(stands).toContain('read again once the time runs'); expect(stands).not.toContain('next in')
  expect(isStanding({ all: new Map() })).toBeUndefined()
})
test('how long ago and how long until, in words', () => {
  const at = (hours: number) => MORNING + hours * 3_600_000
  const read = (does: string, time?: string) => (hours: number): string => howRead({ name: '/feed', is: { does, 'read at': time ?? null } }, at(hours)), has = read('has read', hour(0))
  expect([has(0), has(0.1), has(3), has(-1), read('waits')(0)]).toEqual(['read just now', 'read 6 min ago', 'read 3 h ago', 'read just now', 'not read yet'])
  expect([read('cannot read', hour(0))(1), read('cannot read')(1), read('is off', hour(0))(2)]).toEqual(['cannot be read now, last read 60 min ago', 'cannot be read', 'is off, read 2 h ago'])
  expect([untilInWords(hour(0.1), at(0)), untilInWords(hour(0), at(1)), untilInWords(null, at(0))]).toEqual(['in 6 min', 'soon', 'soon'])
})
test('each feed is a layer of the map with its label, whoever looks may hide it, and a warned area is filled', async () => {
  const one = await start(madeUp())
  await one.pass(3)
  const { all, definitions } = await givenIn(one), shown = onMap(all, definitions, 3), layers = layersOn(shown, all, definitions), warning = shown.find(({ follows }) => follows.label === 'Gale warning')!
  expect(layers.map(({ name, label, marks }) => [name, label, marks])).toEqual([['/road-weather', 'Measured road weather', 1], ['/cameras', 'Road cameras', 2], ['/traffic', 'Traffic and roadworks', 1], ['/warnings', 'Weather warnings', 1]])
  const left = (hidden: readonly string[], pointed: readonly string[] = []) => seenOn(shown, new Set(hidden), new Set(pointed)).map(({ follows }) => follows.label).sort()
  expect(left(['/cameras', '/traffic'])).toEqual(['Gale warning', 'The pass'])
  expect(left(['/cameras', '/warnings'], [warning.name])).toEqual(['Gale warning', 'The bridge', 'The pass'])
  // Works on a road and a warning of the weather have a symbol and a colour each, and so have their layers.
  const road = shown.find(({ follows }) => follows.label === 'The bridge')!, colourOf = (layer: string) => layers.find(({ name }) => name === layer)!.colour
  expect(road.visual.symbol).not.toBe(warning.visual.symbol!); expect(road.visual.colour).not.toBe(warning.visual.colour!)
  expect([colourOf('/traffic'), colourOf('/warnings')]).toEqual([String(road.visual.colour), String(warning.visual.colour)])
  expect(warning.visual.filled).toBe(true); expect(isAreaIn(warning.follows.line)).toBe(true); expect(areasOf(linesIn(warning.follows.line))).toHaveLength(1)
})
test('a page shows only what is at a safe address of the web, and what it cannot show is a link where that is one', () => {
  const report = { name: '/monitor/one', is: { link: 'javascript:alert(1)', media: { list: [{ format: 'image', url: 'https://example.org/a.jpg', available: false }, { format: 'hls', url: 'data:text/html,x' }] } } }
  expect(mediaOf(report)).toEqual([{ url: 'https://example.org/a.jpg', link: 'https://example.org/a.jpg', format: 'image', what: 'picture', isThere: false }])
  expect(linksOf(report)).toEqual([])
  const of = (...list: object[]) => ({ name: '/monitor/one', is: { media: { list } } }) as unknown as Parameters<typeof mediaOf>[0], http = of({ format: 'image', url: 'http://example.org/a.jpg' })
  expect([mediaOf(http), linksOf(http)]).toEqual([[], [{ url: 'http://example.org/a.jpg', label: 'The picture' }]])
  // The same picture twice is one: a list with one key twice would stop the page.
  expect(mediaOf(of({ format: 'image', url: 'https://example.org/a.jpg' }, { format: 'image', url: 'https://example.org/a.jpg' }))).toHaveLength(1)
  // YouTube's page for other pages, by any of the ways a film is written; of nobody else, and never what is no name of a film.
  const film = (url: string) => mediaOf(of({ format: 'youtube', url }))[0]?.url
  for (const url of ['https://youtu.be/abcdefghijk', 'https://www.youtube.com/watch?v=abcdefghijk', 'https://youtube.com/live/abcdefghijk?x=1']) expect(film(url)).toBe('https://www.youtube-nocookie.com/embed/abcdefghijk')
  for (const url of ['https://example.org/watch?v=abcdefghijk', 'https://youtu.be/abc', 'https://www.youtube.com/watch?v=abcdefghij%2F']) expect(film(url)).toBeUndefined()
})
test('nothing of a picture or a film is fetched before somebody presses for it, and it is said from whom it comes', async () => {
  const media = { list: [{ format: 'image', url: 'https://example.org/a.jpg' }, { format: 'hls', url: 'https://films.example.org/a.m3u8', available: false }] }
  const { default: Report } = await import('../Report.svelte') as { default: Parameters<typeof render>[0] }
  const { body, head } = render(Report, { props: { report: { name: '/monitor/a', is: { label: 'The pass', media } }, feed: 'Cameras', said: undefined, goes: undefined } as never })
  for (const says of ['Show the picture', 'gets it from example.org', 'Show the film as it runs', 'gets it from films.example.org', 'the film as it runs is not there now']) expect(body.replace(/<!--[\s\S]*?-->/g, '')).toContain(says)
  expect(head + body).not.toMatch(/<(img|video|audio|iframe|link)|src=|href=|https:/)
})
test('a report whose link and picture have one address is drawn whole, with both', async () => {
  const url = 'https://example.org/camera/1', report = { name: '/monitor/a', is: { label: 'The pass', link: url, media: { list: [{ url, format: 'jpg' }] } } }
  expect(linksOf(report).map(link => link.url)).toEqual([url, url])
  const page = await pageOf(join(import.meta.dir, '../Report.svelte'))
  try {
    const at = page.mounted({ report, feed: 'Cameras', said: undefined, goes: undefined })
    for (const { label } of linksOf(report)) expect(at.text()).toContain(label)
    at.close()
  } finally { await page.end() }
}, 60_000)
