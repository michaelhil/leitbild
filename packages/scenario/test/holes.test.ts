// Ways round the rules that were once open, each held shut by a test.
import { expect, test } from 'bun:test'
import { type Data, checkDefinition, checkMessage } from '../src/index.ts'
import { ONE, PUMP, TWO, atDesk, begin, code, definition, done, from, handOf, refused, scenario } from './town.ts'

const means = 'm'

test('a name that the language gives to everything is no action, parameter, variable or component', async () => {
  const { tryTo, variables } = await atDesk(), before = await variables(PUMP)
  for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
    // Only the first is a name at all: capitals and underlines are in none, and the message is not understood.
    refused(await tryTo(name, PUMP), name === 'constructor' ? 'name' : 'message', '')
    expect((await tryTo('set', PUMP, { parameters: JSON.parse(`{ "${name}": 1 }`) as Data })).done).toBe(false)
    refused(await tryTo('stop', `/${name}`), name === 'constructor' ? 'name' : 'message', '')
  }
  expect(await variables(PUMP)).toEqual(before)
})
test('data nested very deep is refused, and does not fail', () => {
  let deep: unknown = 1
  for (let i = 0; i < 50_000; i += 1) deep = { a: deep }
  expect(checkMessage({ do: 'request', session: 'a', from: '/a', component: '/b', action: 'set', with: { parameters: deep } }).faults).toBeDefined()
})
test('at the start: a link on a role or an engine, lines at what is no log, and a list with no "sees" are refused', async () => {
  const link = { to: 'plant/unit/rcp-a' }, plant = { of: 'site/plant' }
  refused((await begin('a/one', [scenario('a/one', { plant, desk: { of: 'site/instructor', link } })])).answer, 'data', '/desk')
  refused((await begin('a/one', [scenario('a/one', { plant, street: { of: 'road/street', link } })])).answer, 'data', '/street')
  const written = [{ n: 1, time: 0, component: '/plant', variables: { flow: 1 } }]
  refused((await begin('a/one', [scenario('a/one', { plant: { ...plant, written } })])).answer, 'data', '/plant')
  expect(checkDefinition(definition('a/desk', means, { role: { requests: ['plant'] } })).faults).toBeDefined()
})
test('a role that does not see the engine that moves a component is not told which it is, in a look or in a refusal', async () => {
  const { session } = await atDesk('a/one', [definition('a/desk', means, { role: { for: ['person'], sees: ['amb'], requests: ['amb'] } }),
    scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance' }, desk: { of: 'a/desk' } })])
  done(await session.request(TWO, { component: '/desk', action: 'take' }))
  const two = handOf(session, TWO, '/desk')
  expect(await two.seen('/amb')).not.toHaveProperty('moved by')
  expect(JSON.stringify(await two.tryTo('fly', '/amb'))).not.toContain('street')
  expect((done(await session.look(ONE, { from, component: '/amb' })).seen as object)).toHaveProperty('moved by', '/street')
})
test('where one engine refuses a change, the others compute once more on what was', async () => {
  const seen: Data[] = [], of = 'plant/unit/rcp-a'
  const watches = { ...code, watches: () => ({ compute: (_to: number, read: { component(name: string): { parameters: object } | undefined }) => {
    seen.push((read.component('/amb')!.parameters as { speed: Data }).speed); return {} } }),
  refuses: () => ({ compute: (_to: number, read: { component(name: string): { parameters: object } | undefined }) =>
    ((read.component('/amb')!.parameters as { speed: number }).speed > 5 ? { done: false as const, why: 'too fast' } : {}) }) }
  const engine = (name: string): object => definition(`a/${name}`, means, { engine: { code: name, moves: [] } })
  const { tryTo } = await atDesk('a/one', [engine('watches'), engine('refuses'), scenario('a/one', { plant: { of: 'site/plant' },
    street: { of: 'road/street' }, amb: { of: 'road/ambulance', parameters: { home: of } }, a: { of: 'a/watches' }, b: { of: 'a/refuses' } })], { code: watches as never })
  refused(await tryTo('set', '/', { contains: { a: { connected: ['amb'] }, b: { connected: ['amb'] }, amb: { parameters: { speed: 9 } } } }), 'engine', 'too fast')
  expect(seen.at(-1)).toBe(2)
})
