// What an instructor lets go wrong, whoever operates the plant must find as a crew does: by what the plant then does. Here a crew's
// role asks the session for everything it may read, before and after each thing that can go wrong. A person and an AI agent at that
// desk have the same role, and so read the same.
import { afterAll, expect, test } from 'bun:test'
import type { Data, Named } from '@leitbild/scenario'
import { compileLfr } from '../laws/definition.ts'
import { lfrControls, lfrEvents, type LfrEventId } from '../laws/model.ts'
import { repairs } from '../laws/plant/repairs.ts'
import { eventOrders } from '../laws/sim/orders.ts'
import { actionOf, kebab, localOf } from '../words.ts'
import { exercise, start, store } from './definitions.ts'

const { definitions, clear } = await store(exercise)
afterAll(clear)

const { graph } = compileLfr('unit')
const isFault = (path: string): boolean => graph.variables.some(variable => String(variable.path) === path && variable.descriptor.actuation === 'faultInjection')
const faults: readonly LfrEventId[] = lfrEvents.filter(event => 'group' in event && event.group !== undefined).map(({ id }) => id)
const setBy = (event: LfrEventId): readonly string[] => eventOrders(path => path.endsWith('.run'), event, 'any').map(({ path }) => String(path))
/** These work a switch or a button that everybody sees, as a person's own hand would. */
const inTheOpen: readonly LfrEventId[] = ['turbine-trip', 'lead-pump-stops', 'all-lead-pumps-stop']

let tries = 0
/** A unit with a crew of one and an instructor: each has taken their role. */
const begin = async () => {
  const { session, at, pass } = await start(definitions, exercise.name, `try-${++tries}`, '/instructor')
  expect(await session.request('person two', { component: '/crew', action: 'take' })).toMatchObject({ done: true })
  const crew = at('/crew', 'person two'), instructor = at('/instructor')
  expect(await instructor.act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: true })
  /** Everything the crew's role may read: the unit, all its parts, all its alarms and trips, and every line written down for it. */
  const everything = async (): Promise<string> => {
    const looks = await Promise.all(['/', '/unit', '/unit/plant', '/unit/alarms', '/unit/protection', '/unit/log', '/unit/curves'].map(component => session.look('person two', { from: '/crew', component, since: 0 } as never)))
    // The number of the last line goes on by itself: it says that somebody requested something, as a door heard in the next room.
    return JSON.stringify(looks, (name, x) => (name === 'n' ? undefined : x))
  }
  return { session, crew, instructor, pass, everything }
}

test('the crew reads everything it may, and nothing of it changes when something is let go wrong', async () => {
  expect(faults.filter(fault => !setBy(fault).every(isFault))).toEqual([...inTheOpen]); expect(faults.length).toBeGreaterThan(20)
  for (const fault of faults.filter(fault => !inTheOpen.includes(fault))) {
    const { instructor, everything } = await begin(), before = await everything()
    expect(before.length, fault).toBeGreaterThan(30_000)
    expect(await instructor.act('/events', fault), fault).toMatchObject({ done: true })
    expect(await everything(), fault).toBe(before)
  }
}, 120_000)

test('the crew is offered nothing that can happen and is refused it, whatever it is; the instructor is not', async () => {
  const { crew, instructor } = await begin()
  expect(JSON.stringify(await crew.look('/'))).not.toContain('events')
  expect(await crew.look('/events')).toMatchObject({ done: false, because: 'role' })
  for (const event of ['turbine-trip', faults.find(fault => !inTheOpen.includes(fault))!]) expect(await crew.act('/events', event), event).toMatchObject({ done: false, because: 'role' })
  expect((await instructor.look('/events')).seen['may be requested']).toEqual(lfrEvents.map(({ id }) => id))
  expect(await instructor.act('/events', 'turbine-trip')).toMatchObject({ done: true })
})

test('what an instructor let happen is written down for the instructor, stands in no variable and is told to nobody at the crew\'s desk', async () => {
  const { session, instructor, pass, everything } = await begin()
  const let_ = async () => ((await session.look('person one', { from: '/instructor', component: '/', since: 0 } as never)) as unknown as { written: { component: string; action?: string; answer?: { done: boolean } }[] }).written
    .filter(line => line.component === '/events').map(line => [line.action, line.answer?.done])
  expect(await let_()).toEqual([])
  await instructor.act('/events', 'feed-valve-sticks'); await instructor.act('/events', 'tube-leaks'); await instructor.act('/events', 'tube-leaks')
  // The second leak is refused, and that too is told to the instructor alone.
  expect(await let_()).toEqual([['feed-valve-sticks', true], ['tube-leaks', true], ['tube-leaks', false]])
  await pass(2)
  const told = await everything()
  for (const words of ['feed-valve-sticks', 'tube-leaks', '/events', '/instructor', 'A tube leaks already']) expect(told.includes(words), words).toBe(false)
  expect((await instructor.look('/events')).seen.variables).toEqual({})
})

test('two seconds and a minute later the crew reads what the plant does, and never what it was that happened', async () => {
  for (const fault of faults) {
    const { crew, instructor, pass, everything } = await begin()
    expect(await instructor.act('/events', fault), fault).toMatchObject({ done: true })
    for (const seconds of [2, 58]) {
      await pass(seconds)
      // An alarm's own name may hold the same word: the plant itself tells that.
      expect((await everything()).replaceAll(/alarm-[a-z0-9-]+/g, 'alarm').includes(fault), `${fault} after ${seconds} s`).toBe(false)
      // What it set that is nobody's to read is no variable of its part.
      for (const path of setBy(fault).filter(isFault)) {
        const read = (await crew.variables(`/unit/plant/${path.slice(0, path.indexOf('.')).toLowerCase()}`)) as Named<Data>
        expect(Object.keys(read), `${fault} after ${seconds} s: ${path}`).not.toContain(kebab(localOf(path)))
      }
    }
  }
}, 120_000)

test('an order that would send people out is answered alike before and just after its fault is let happen: the answer tells nothing that the plant does not show', async () => {
  for (const { id, order, back } of repairs.filter(one => one.back !== undefined)) {
    const { crew, instructor, pass } = await begin(), part = `/unit/plant/${order.slice(0, order.indexOf('.')).toLowerCase()}`, action = actionOf(lfrControls.find(({ path }) => path === order)!)
    await pass(2)
    const before = await crew.act(part, action, undefined, true)
    expect(before, id).toMatchObject({ done: false, because: 'engine' })
    expect(await instructor.act('/events', lfrEvents.find(event => 'back' in event && event.back === back)!.id), id).toMatchObject({ done: true })
    expect(await crew.act(part, action, undefined, true), id).toMatchObject({ done: false, because: 'engine', why: (before as { readonly why: string }).why })
  }
}, 60_000)

test('of the eight steam generators the one that leaks reads as the other seven, from the first minute until the alarm that calls for a search and ten minutes on', async () => {
  const { crew, instructor, pass } = await begin()
  const alike = async (): Promise<readonly string[]> => {
    const parts = (await crew.look('/unit/plant')).seen.contains as { readonly [name: string]: { readonly variables: Named<Data> } }
    const differ = (names: readonly string[]): readonly string[] => Object.keys(parts[names[0]!]!.variables).filter(variable => new Set(names.map(name => JSON.stringify(parts[name]!.variables[variable]))).size > 1).map(variable => `${names[0]}.${variable}`)
    return [...['sg', 'lp'].flatMap(sort => differ([1, 2, 3, 4, 5, 6, 7, 8].map(one => `${sort}${one}`))), ...['sg', 'fv', 'sv'].flatMap(sort => differ(['a', 'b', 'c', 'd'].map(one => `${sort}${one}`)))]
  }
  await instructor.act('/', 'set', { session: { speed: 60 } })
  await pass(1)
  expect(await instructor.act('/events', 'tube-leaks')).toMatchObject({ done: true })
  for (let minute = 1; minute <= 28; minute++) {
    await pass(1)
    expect(await alike(), `minute ${minute}`).toEqual([])
  }
  expect(await crew.variables('/unit/alarms/alarm-moisture-high')).toMatchObject({ standing: true, why: expect.stringContaining('isolate') })
}, 60_000)

test('the logs have what the meters show, and no digit more', async () => {
  const { session, crew, pass } = await begin()
  await pass(12)
  const linesOf = async (log: string) => ((await session.look('person two', { from: '/crew', component: log, since: 0 } as never)) as unknown as { written: { component: string; variables?: Named<Data> }[] }).written
  const lines = [...await linesOf('/unit/log'), ...await linesOf('/unit/curves')]
  for (const [part, variable] of [['cold', 'coldest-lead'], ['core', 'thermal-power'], ['core', 'outlet-temperature'], ['core', 'outlet-a'], ['core', 'outlet-b']] as const) {
    const wrote = lines.filter(line => line.component === `/unit/plant/${part}` && line.variables?.[variable] !== undefined).at(-1)?.variables?.[variable]
    expect(wrote, `${part}.${variable}`).toBe((await crew.variables(`/unit/plant/${part}`))[variable])
  }
})
