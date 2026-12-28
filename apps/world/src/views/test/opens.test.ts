// How the map opens from a role, on a session in memory: also from a desk that does not see itself.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Definition, definitionsInMemory, startSession } from '@leitbild/scenario'
import { type Transport, type Watch, createClient } from '@leitbild/view'
import { definitionsOnDisk } from '../../scenarios/store.ts'
import { opensAs } from '../scenario/opens.ts'

const of = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: 'For a test.', ...more })
const OPENS = { lon: 8.2, lat: 60.4, up: 820_000 }
const written = definitionsInMemory([
  of('t/desk', { parameters: { opens: { means: 'How the map opens.', sort: 'data' } }, role: { for: ['person'], sees: ['.'] }, visuals: { map: { shows: { opens: 'opens' } } } }),
  of('t/bus', {}),
  of('t/grid', { contains: {
    desk: { of: 't/desk', parameters: { opens: OPENS }, role: { sees: ['bus'] } }, leader: { of: 't/desk', parameters: { opens: { ...OPENS, up: 9000 } } }, silent: { of: 't/desk', role: { sees: ['bus'] } },
    bus: { of: 't/bus', at: { lon: 24.9, lat: 60.2 } },
  } }),
])
const data = await mkdtemp(join(tmpdir(), 'opens-'))
afterAll(() => rm(data, { recursive: true, force: true }))

const watched = async (role: string) => {
  const { session } = await startSession({ definitions: written, code: {}, name: 'try-1', by: 'person one', scenario: 't/grid' }), sent: string[] = []
  const transport: Transport = {
    send: async message => {
      sent.push(message.do)
      if (message.do === 'look at definitions') { const seen = await written.read(message.name!); return seen === undefined ? { done: false, why: 'It is not there.', instead: 'Look at all.', because: 'name' } : { done: true, seen } }
      return 'session' in message && message.session !== undefined ? session!.send('person one', message) : { done: true, seen: [session!.listed('person one')!] }
    },
    open: (message, told) => { const gone = new AbortController(); void session!.send('person one', message, told, gone.signal).then(told); return { send: () => undefined, close: () => gone.abort() } },
  }
  const client = createClient({ transport, wait: async () => undefined, newName: () => crypto.randomUUID() }), its = client.session('try-1')
  expect(await its.request(undefined, role, 'take')).toMatchObject({ done: true })
  const { components, close } = await its.watch(role, () => undefined) as Watch
  return { client, components, close, sent }
}

test('a desk that does not see itself opens as the scenario says it does, and not at the first component it sees', async () => {
  const { client, components, close } = await watched('/desk')
  expect([...components.keys()]).toEqual(['/bus'])
  expect(await opensAs(client, 'try-1', '/desk', components)).toEqual(OPENS)
  close()
})

test('a role that sees itself opens as it is now, with no look more; one that says nothing leaves it to the view', async () => {
  const leader = await watched('/leader'), before = leader.sent.filter(one => one === 'look').length
  expect(await opensAs(leader.client, 'try-1', '/leader', leader.components)).toEqual({ ...OPENS, up: 9000 })
  expect(leader.sent.filter(one => one === 'look')).toHaveLength(before)
  leader.close()
  const silent = await watched('/silent')
  expect(await opensAs(silent.client, 'try-1', '/silent', silent.components)).toBeUndefined()
  silent.close()
})

test('the desks of the two exercises on the grid open over the grid', async () => {
  const engines = join(import.meta.dir, '../../engines'), definitions = await definitionsOnDisk(data, [join(engines, '../scenarios'), join(engines, 'grid/definitions')])
  const at = (scenario: string) => opensAs({ definition: async name => definitions.read(name), mine: async () => ({ done: true, seen: [{ name: 'try-1', scenario, is: 'running', roles: ['/desk'] }] }) as never }, 'try-1', '/desk', new Map())
  expect(await at('nordic-frequency-event')).toEqual({ lon: 8.2, lat: 60.4, up: 820_000 })
  expect(await at('nordland-corridor-security')).toEqual({ lon: 13.9, lat: 66.45, up: 160_000 })
})
