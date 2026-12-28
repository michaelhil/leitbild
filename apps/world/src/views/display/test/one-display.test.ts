// One display by itself, on a session in memory: it is shown to a role that only sees, and where it is not shown it says why.
import { afterAll, expect, test } from 'bun:test'
import type { Definition, LookMessage, Message, RequestMessage } from '@leitbild/scenario'
import { type Transport, createClient } from '@leitbild/view'
import { start, store } from '../../../engines/plant/test/definitions.ts'
import { type OneDisplay, openDisplay } from '../one-display.ts'

const sees = (...sees: string[]) => ({ of: 'people/desk', role: { for: ['person'], sees, requests: [], changes: [] } })
const own: Definition[] = [{
  form: 'definition/1', name: 'tools/unit to look at', means: 'A unit with a display, and roles that only see.', contains: {
    desk: { of: 'people/desk' }, wall: sees('unit'), narrow: sees('unit/displays', 'unit/plant'), blind: sees('unit/displays'),
    one: { ...sees('unit'), role: { for: ['person'], sees: ['unit'], requests: [], changes: [], 'at most': 1 } },
    unit: { of: 'plant/unit', contains: { displays: { contains: { overview: { of: 'displays/plant/overview' } } } } },
  },
}]
const { definitions, clear } = await store(...own), { session, act } = await start(definitions, own[0]!.name)
afterAll(clear)
const OVERVIEW = '/unit/displays/overview'
let looks: string[] = [], names = 0
/** The way to the session in memory, for one person. */
const transport = (person: string): Transport => ({
  send: async (message: Message) => {
    if (message.do === 'look at definitions') return { done: true, seen: (await definitions.read(message.name!))! }
    if (message.do === 'request') { const { do: _, session: __, ...asked } = message as RequestMessage; return session.request(person, asked) }
    throw new Error(`not needed here: ${message.do}`)
  },
  open: (message, told) => {
    const { do: _, session: __, ...asked } = message as LookMessage, closes = new AbortController()
    looks.push(asked.component!)
    void session.look(person, { ...asked, open: true } as Parameters<typeof session.look>[1], told, closes.signal).then(told)
    return { send: () => undefined, close: () => closes.abort() }
  },
})
const opened = async (component: string | undefined, role: string | undefined, person = 'person two') => {
  looks = []
  const told: OneDisplay[] = [], client = createClient({ transport: transport(person), wait: async () => undefined, newName: () => `name-${names += 1}` })
  let first = (): void => undefined
  const came = new Promise<void>(resolve => { first = resolve }), one = openDisplay(client, { session: 'try-1', component, role }, now => { told.push(now); first() })
  await came
  return { told, close: one.close, last: () => told.at(-1)! }
}
const why = async (...asked: Parameters<typeof opened>) => { const { last, close } = await opened(...asked), now = last(); close(); return 'why' in now ? now.why : undefined }

test('a role that only sees is shown the display with all around what it shows, and with only that where it sees no more', async () => {
  const wall = await opened(OVERVIEW, '/wall'), now = wall.last()
  if ('why' in now) throw new Error(now.why)
  expect([now.held.name, now.old, looks]).toEqual([OVERVIEW, false, [OVERVIEW, '/unit']])
  expect(now.definition.properties?.drawing).toBeDefined()
  expect(now.all.get('/unit/plant/rcp-a')?.variables).toMatchObject({ running: true })
  wall.close()
  const narrow = await opened(OVERVIEW, '/narrow')
  expect([looks, 'why' in narrow.last()]).toEqual([[OVERVIEW, '/unit', '/unit/plant'], false])
  narrow.close()
}, 30_000)
test('where it is not shown it says so in one sentence', async () => {
  expect(await why(OVERVIEW, undefined)).toBe('The address of a display says a session, a component and a role.')
  expect(await why(OVERVIEW, '/nobody')).toBe('There is no role /nobody.')
  expect(await why(OVERVIEW, '/blind')).toBe('The role /blind sees the display /unit/displays/overview and not what it shows.')
  expect(await why('/unit/plant', '/wall')).toBe('/unit/plant is no display.')
  expect(await why('/unit/displays/none', '/wall')).toContain('/unit/displays/none')
  expect(await why(OVERVIEW, '/one')).toBeUndefined()
  expect(await why(OVERVIEW, '/one', 'person three')).toBe('The role /one is taken: at most 1 agent has it at once.')
}, 30_000)
test('a display that is taken out is said to be gone, and nothing is told after that', async () => {
  const wall = await opened(OVERVIEW, '/wall')
  expect(await act(OVERVIEW, 'take out')).toMatchObject({ done: true })
  for (let i = 0; i < 100 && !('why' in wall.last()); i += 1) await Bun.sleep(2)
  expect(wall.last()).toMatchObject({ why: expect.stringContaining(OVERVIEW) })
}, 30_000)
test('whoever leads a session opens a display in it, and makes a role that only sees for those it is shown to', async () => {
  expect(await act('/unit/displays', 'take in', { name: 'core', of: 'displays/plant/core' })).toMatchObject({ done: true })
  expect(await act('/', 'take in', { name: 'screens', of: 'people/desk', role: { for: ['person'], sees: ['unit'], requests: [], changes: [] } })).toMatchObject({ done: true })
  for (const person of ['person four', 'person five']) {
    const one = await opened('/unit/displays/core', '/screens', person)
    expect(one.last()).toMatchObject({ old: false, held: { parameters: { label: 'Reactor Core' } } })
    one.close()
  }
  expect(await session.request('person four', { from: '/screens', component: '/unit/plant/rcp-a', action: 'stop' })).toMatchObject({ done: false, because: 'role' })
}, 30_000)
