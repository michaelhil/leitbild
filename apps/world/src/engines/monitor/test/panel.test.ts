// What the panel of the monitor reads and requests, with what a desk sees of a session in memory.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { type Data, type Definition, definitionOver, type Named, type Seen } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { pageOf } from '../../../views/test/mounted.ts'
import { byEvent, coursesOf, drawnIn, feedOf, feedsIn, labelIn, linksOf, reportsIn } from '../seen.ts'
import { definitions, type Running, start, written } from './definitions.ts'
import { hour, madeUp } from './outside.ts'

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
  expect(drawnIn(courses[0]!, 300, 100)).toEqual({ line: '0,100 100,50 300,0', low: -2, high: 2, zero: 50 })
  expect(drawnIn(courses[1]!, 300, 100)).toMatchObject({ line: '0,50 300,50', zero: undefined })
})
test('only an address of the web is a link, and a picture that is not there is said to be so', () => {
  const report = { name: '/monitor/one', is: { link: 'javascript:alert(1)', media: { list: [{ format: 'image', url: 'https://example.org/a.jpg', available: false }, { format: 'hls', url: 'data:text/html,x' }] } } }
  expect(linksOf(report)).toEqual([{ url: 'https://example.org/a.jpg', label: 'Picture, which its source says is not there now' }])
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
