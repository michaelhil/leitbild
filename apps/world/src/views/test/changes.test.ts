// What a person changes from the page: parameters, a component taken in and one taken out, on the server of the sessions, and each
// taken back again. And the ground of the map, the real one or a plain one, and the grid drawn as one picture.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Definition, Done, Line, Spec } from '@leitbild/scenario'
import { TileType } from 'pmtiles'
import { drawAll } from '../../engines/grid/drawings/grid-network.ts'
import { REAL, type Running, one, proofOf, start, temporary } from '../../session-server/test/room.ts'
import { type Held, type Watch, createClient, overTheNet } from '@leitbild/view'
import type { Ground, Shown } from '../drawing.ts'
import { writePmtilesArchive } from '../../map/pmtiles-writer.ts'
import { mapFilesIn } from '../map-files.ts'
import { type ToRequest, isList, itemsIn, listAs, sentFrom, takesBack } from '../scenario/changes.ts'
import { groundAt } from '../scenario/ground.ts'
import { asksBegunFrom, begunFrom } from '../scenario/keeps.ts'
import { onMap } from '../scenario/shown.ts'

const DESK = '/desk'
let running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeAll(async () => { place = await temporary(), running = await start(place.folder, {}, REAL) }, 60_000)
afterAll(async () => { await running.close(); await place.clean() })
const comes = async (so: () => boolean): Promise<void> => { for (let i = 0; i < 1000 && !so(); i += 1) await Bun.sleep(2); expect(so()).toBe(true) }

test('a parameter is changed, a component is taken in and one taken out, and each is taken back', async () => {
  let names = 0
  const client = createClient({ transport: overTheNet(`http://${running.at}`, (await proofOf(one)).replace('Bearer ', '')), wait: async () => undefined, newName: () => `name-${++names}` })
  const { session: name } = await client.start('horten-moss-ferry') as Done, session = client.session(name!)
  await session.request(undefined, DESK, 'take')
  const watch = await session.watch(DESK, () => undefined) as Watch, held = (component: string): Held | undefined => watch.components.get(component)
  expect(held('/')?.['may be changed']).toEqual(expect.arrayContaining(['set', 'take in']))
  const change = async (to: ToRequest): Promise<ToRequest> => {
    const answer = await session.request(DESK, to.component, to.action, to.sent, to.reverses === undefined ? {} : { reverses: to.reverses })
    expect(answer).toMatchObject({ done: true })
    return takesBack(to, answer)!
  }
  const every = (): unknown => held('/log')?.parameters?.every, was = every()

  let back = await change({ component: '/log', action: 'set', sent: { parameters: { every: 9 } } })
  await comes(() => every() === 9)
  await change(back)
  await comes(() => every() === was)

  back = await change({ component: '/', action: 'take in', sent: { name: 'log 2', of: 'tools/log', at: { lon: 10.6, lat: 59.4 } } })
  expect(back).toEqual({ component: '/log 2', action: 'take out', reverses: expect.any(Number) })
  await comes(() => held('/log 2') !== undefined)
  const again = await change(back)
  await comes(() => held('/log 2') === undefined)
  expect(again).toMatchObject({ component: '/', action: 'take in', sent: { name: 'log 2', at: { lon: 10.6, lat: 59.4 } } })
  // It is brought back from what the session kept of it.
  expect(again.sent!.of).toMatch(/\/taken out \d+$/)
  // It is another line of the session that is taken back then.
  const anew = await change(again)
  expect(anew).toEqual({ ...back, reverses: expect.any(Number) })
  expect(anew.reverses!).toBeGreaterThan(back.reverses!)
  // Where the same was set since, the session does not take it back: it says so, and the page need not know.
  back = await change({ component: '/log', action: 'set', sent: { parameters: { every: 12 } } })
  await change({ component: '/log', action: 'set', sent: { parameters: { every: 15 } } })
  expect(await session.request(DESK, back.component, back.action, back.sent, { reverses: back.reverses! })).toMatchObject({ done: false, because: 'data', why: expect.stringContaining('you have set the parameter "every" of /log since') })
  // Of a session set to another state only the name and the time of what was are told: nothing takes that back.
  expect(takesBack({ component: '/', action: 'set', sent: { of: 'a/one' } }, { done: true, now: { of: 'a/one#1' }, was: { of: 'a/two#1', session: { time: 5 } } })).toBeUndefined()
  // What cannot sail is not taken in, and the page says why.
  const answer = await session.request(DESK, '/', 'take in', { name: 'ferry-2', of: 'sea/car-ferry' })
  expect(answer).toMatchObject({ done: false, why: expect.stringContaining('route') })
  watch.close()
  await session.request(undefined, '/', 'end')
}, 30_000)

test('a page says which number under a name it began from, and one begun from an older number is refused', async () => {
  let names = 0
  const client = createClient({ transport: overTheNet(`http://${running.at}`, (await proofOf(one)).replace('Bearer ', '')), wait: async () => undefined, newName: () => `keep-${++names}` })
  const as = 'agent/one/crossing', begin = async (scenario: string) => { const session = client.session((await client.start(scenario) as Done).session!); await session.request(undefined, DESK, 'take'); return session }
  const keep = async (session: Awaited<ReturnType<typeof begin>>) => { const begun = await asksBegunFrom(session, DESK, as); return { begun, answer: await session.request(DESK, '/', 'keep', { as, means: 'A crossing.', ...(begun === undefined ? {} : { 'begun from': begun }) }) } }
  const first = await begin('horten-moss-ferry')
  expect(await keep(first)).toMatchObject({ begun: undefined, answer: { done: true } })
  const [a, b] = [await begin(as), await begin(as)]
  expect(await keep(a)).toMatchObject({ begun: 1, answer: { done: true, seen: [{ name: `${as}#2` }] } })
  // What it kept itself it began from: kept again it is the next one.
  expect(await keep(a)).toMatchObject({ begun: 2, answer: { done: true, seen: [{ name: `${as}#3` }] } })
  expect(await keep(b)).toMatchObject({ begun: 1, answer: { done: false, because: 'name', why: expect.stringMatching(/a newer one stands under this name, agent\/one\/crossing#3 since \d+ \w{3} \d{4} [\d:]{8} UTC\. Yours began from agent\/one\/crossing#1\.$/) } })
  // Going on from the newer one, it began from that.
  await b.request(DESK, '/', 'set', { of: `${as}#3` })
  expect(await keep(b)).toMatchObject({ begun: 3, answer: { done: true } })
  for (const session of [first, a, b]) await session.request(undefined, '/', 'end')
}, 30_000)

test('of what a session has written only what counts says what it began from', () => {
  const as = 'agent/one/h7', kept = (n: number, more: Partial<Line> = {}, number = n): Line => ({ n, time: 0, component: '/', action: 'keep', with: { as, means: 'm' }, answer: { done: true, seen: [{ name: `${as}#${number}` }] }, ...more })
  expect(begunFrom(as, [], `${as}#2`)).toBe(2)
  expect([begunFrom(as, [], 'agent/one/other#2'), begunFrom(as, [], undefined)]).toEqual([undefined, undefined])
  expect(begunFrom(as, [kept(5), kept(6)], `${as}#2`)).toBe(6)
  expect(begunFrom(as, [kept(5), kept(6, { undone: 7 }), kept(8, { tried: true }), kept(9, { answer: { done: false, because: 'name', why: 'w', instead: 'i' } }), kept(10, { with: { as: 'agent/one/other', means: 'm' } })], `${as}#2`)).toBe(5)
  // Lines from before the session began say what another one kept.
  expect(begunFrom(as, [kept(5)], `${as}#2`, 6)).toBe(2)
})

test('of a form only what is otherwise is sent, and what was emptied is not set any more', () => {
  const fields: Record<string, Spec> = { load: { sort: 'number', means: 'a load' }, on: { is: true, means: 'on or not' }, label: { sort: 'text', means: 'a label' }, way: { sort: 'data', means: 'a way' } }
  const now = { load: 4, on: true, label: 'A', way: [1, 2] }
  expect(sentFrom(fields, { load: '4', on: 'no', label: '', way: '[1,2,3]' }, now, true)).toEqual({ sent: { on: false, label: null, way: [1, 2, 3] } })
  expect(sentFrom(fields, { load: '4' }, now, true)).toEqual({ wrong: expect.stringContaining('Nothing') })
  expect(sentFrom(fields, { way: '[1' }, now, true)).toEqual({ wrong: 'What stands under Way is not JSON.' })
  expect(sentFrom(fields, { load: '7' }, {}, false)).toEqual({ sent: { load: 7 } })
})

test('a list is filled in item by item, without a word of JSON', () => {
  const fields: Record<string, Spec> = { units: { sort: ['name'], means: 'units' }, hours: { is: [1, 2.5], means: 'hours' } }, now = { hours: [1, 2.5] }
  expect([isList(fields.units!), isList({ sort: 'data', means: 'a way' })]).toEqual([true, false])
  // What a form holds of it is what stands in the fields: a new one is empty until something is typed.
  expect(itemsIn('[1,2.5]')).toEqual(['1', '2.5'])
  expect(itemsIn(listAs(['a', '']))).toEqual(['a', ''])
  expect(sentFrom(fields, { units: listAs(['/amb-1', '', '/amb-2']), hours: listAs(['3', '4']) }, {}, false)).toEqual({ sent: { units: ['/amb-1', '/amb-2'], hours: [3, 4] } })
  // One that was begun with a blank field is not sent, and neither is one that nobody touched; one that was emptied is sent as empty, also where
  // there was none before; the same items again are no change.
  expect(sentFrom(fields, { units: listAs(['']) }, now, false)).toEqual({ sent: { hours: [1, 2.5] } })
  expect([sentFrom(fields, {}, {}, false), sentFrom(fields, { units: '' }, {}, false)]).toEqual([{ sent: {} }, { sent: {} }])
  expect(sentFrom(fields, { units: listAs([]) }, {}, false)).toEqual({ sent: { units: [] } })
  expect([sentFrom(fields, { units: listAs([]) }, now, true), sentFrom(fields, { units: listAs(['']) }, now, true)]).toEqual([{ sent: { units: [] } }, { wrong: expect.stringContaining('Nothing') }])
  expect(sentFrom(fields, { hours: listAs([]) }, now, true)).toEqual({ sent: { hours: [] } })
  expect(sentFrom(fields, { hours: listAs(['1', '2.5']) }, now, true)).toEqual({ wrong: expect.stringContaining('Nothing') })
})

test('the ground is the real map where the server has it, and a plain one that is said to be plain where it has not', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'no-map-')), files = mapFilesIn(folder), ask = async (address: string) => files(new Request(address)), at = 'http://127.0.0.1/views/map/style.json'
  expect((await ask(at)).status).toBe(404)
  const plain = await groundAt(at, ask), dark = await groundAt(at, ask, true)
  expect([plain.isDark, dark.isDark, dark.style === plain.style, dark.plain === plain.plain]).toEqual([undefined, true, false, true])
  expect(plain.plain).toContain('plain')
  expect(JSON.parse(decodeURIComponent(plain.style.slice(plain.style.indexOf(',') + 1)))).toMatchObject({ version: 8, sources: {} })
  // Where there is a map, its style names the tiles and the letters where this server has them, and the older address is not its own.
  await Bun.write(join(folder, 'current', 'norway.pmtiles'), writePmtilesArchive({ tiles: [{ z: 0, x: 0, y: 0, data: new Uint8Array([1]) }], tileType: TileType.Mvt, bounds: { minLon: 4, minLat: 57, maxLon: 32, maxLat: 72 }, center: { lon: 10, lat: 60, zoom: 0 } }))
  const style = await (await ask(at)).text()
  expect(style).toContain('"/views/map/tiles/current/{z}/{x}/{y}.mvt"')
  expect(style).toContain('"/views/map/fonts/{fontstack}/{range}.pbf"')
  expect(style).not.toContain('"/map/')
  expect((await ask('http://127.0.0.1/views/map/tiles/current/0/0/0.mvt')).status).toBe(200)
  expect((await ask('http://127.0.0.1/map/style.json')).status).toBe(404)
  // A file that is no map is none.
  await Bun.write(join(folder, 'current', 'norway.pmtiles'), 'no map')
  expect((await ask(at)).status).toBe(404)
  await rm(folder, { recursive: true })
  expect(await groundAt(at, async () => Response.json({ version: 8, layers: [] }))).toEqual({ style: at })
  expect((await groundAt(at, async () => new Response('<html>'))).plain).toBeDefined()
  expect((await groundAt(at, async () => { throw new Error('away') })).plain).toBeDefined()
})

test('the grid is one picture: a line goes between the buses it is connected with, and what is drawn follows the grid', () => {
  const definitions = new Map<string, Definition>([['g/bus#1', { form: 'definition/1', name: 'g/bus', means: 'A bus.', visuals: { map: { code: 'grid-network', as: 'bus', shows: { powered: 'powered' } } } }],
    ['g/line#1', { form: 'definition/1', name: 'g/line', means: 'A line.', visuals: { map: { code: 'grid-network', as: 'line', bands: { some: 70, high: 90, over: 100 }, shows: { is: 'is', loading: 'loading' } } } }]])
  const bus = (name: string, lon: number): Held => ({ name, of: 'g/bus#1', where: { lon, lat: 60 }, variables: { powered: true }, contains: [] })
  const line = (is: string, loading: number): Held => ({ name: '/l', of: 'g/line#1', connected: ['a', 'b'], variables: { is, loading }, contains: [] })
  const shownWith = (one: Held): readonly Shown[] => onMap(new Map([bus('/a', 10), bus('/b', 11), one].map(held => [held.name, held])), definitions, 0)
  let drawn: { features: { geometry: { type: string; coordinates: unknown }; properties: { name: string; colour: string; of: string; pointed: boolean } }[] } | undefined, click: ((at: object) => void) | undefined
  const layers = new Set<string>(), chosen: string[] = []
  const map = {
    getSource: () => (drawn === undefined ? undefined : { setData: (data: typeof drawn) => { drawn = data } }), addSource: (_: string, { data }: { data: typeof drawn }) => { drawn = data }, removeSource: () => { drawn = undefined },
    getLayer: (id: string) => (layers.has(id) ? {} : undefined), addLayer: ({ id }: { id: string }) => layers.add(id), removeLayer: (id: string) => layers.delete(id),
    addImage: () => undefined, removeImage: () => undefined,
    on: (_: string, does: typeof click) => { click = does }, off: () => { click = undefined }, queryRenderedFeatures: () => [{ properties: { name: '/l' } }],
  }
  const picture = drawAll({ map, styled: (does: () => void) => does() } as unknown as Ground, name => chosen.push(name)), of = () => drawn!.features.find(({ properties }) => properties.name === '/l')!
  picture.show(shownWith(line('closed', 40)), new Set())
  expect(drawn!.features.length).toBe(3)
  expect(of()).toMatchObject({ geometry: { type: 'LineString', coordinates: [[10, 60], [11, 60]] }, properties: { of: 'line', pointed: false } })
  const { colour } = of().properties
  picture.show(shownWith(line('closed', 130)), new Set(['/l']))
  expect(of().properties).toMatchObject({ of: 'line', pointed: true }); expect(of().properties.colour).not.toBe(colour)
  picture.show(shownWith(line('open', 0)), new Set())
  expect(of().properties.of).toBe('broken')
  click!({ point: { x: 1, y: 1 } })
  expect(chosen).toEqual(['/l'])
  picture.takeAway()
  expect([drawn, layers.size, click]).toEqual([undefined, 0, undefined])
})
