// A definition that is there and cannot be read: whatever names it is refused in plain words, and what does not name it goes on (9, 11).
import { expect, test } from 'bun:test'
import { CannotRead, type Definition, type Definitions, definitionsInMemory, toldKept } from '../src/index.ts'
import { atDesk, begin, refused, scenario, town } from './town.ts'

const kept = (name: string, more: object): object => ({ form: 'definition/1', name, means: 'What was kept.', kept: true, ...more })
/** Every definition is there, and those under this name are not read. */
const port = (more: readonly object[]): Definitions => {
  const all = definitionsInMemory([...town, ...more])
  return { ...all, read: name => { if (name.startsWith('agent/one/bad')) throw new CannotRead(name); return all.read(name) } }
}
const WORDS = 'the definition agent/one/bad#1 cannot be read by this release of the server'

test('a scenario of it does not start, and it is not taken in: the session it is requested in goes on', async () => {
  const definitions = port([kept('agent/one/bad', { of: 'road/ambulance' }), kept('agent/one/mine', { of: 'agent/one/bad#1' }), scenario('a/yard', { amb: { of: 'road/ambulance' } })])
  refused((await begin('agent/one/mine', [], { definitions })).answer, 'name', WORDS)
  const { tryTo, to } = await atDesk('a/yard', [], { definitions })
  refused(await tryTo('take in', '/', { name: 'other', of: 'agent/one/bad' }), 'name', WORDS)
  expect((await to('set', '/amb', { parameters: { speed: 5 } })).done).toBe(true)
})
test('39: of what is of it nobody knows what is for an engine alone, so no look tells what its variables are', async () => {
  const mine = kept('agent/one/mine', { of: 'agent/one/bad#1', variables: { charge: { is: 5, means: 'what it holds' } } }) as Definition
  const told = await toldKept(port([kept('agent/one/bad', { of: 'road/ambulance' })]), mine)
  expect(told.variables).toEqual({ charge: { means: 'what it holds' } })
})
