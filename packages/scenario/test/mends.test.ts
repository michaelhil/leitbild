// What the model was found to say and the package did not do, each held by a test.
import { expect, test } from 'bun:test'
import type { Answer, Done } from '../src/index.ts'
import { ONE, PUMP, TWO, atDesk, code, definition, done, from, handOf, refused, scenario } from './town.ts'

const means = 'm', deskOf = (role: object): object => definition('a/desk', means, { role: { for: ['person', 'engine'], ...role } })

test('78: a session whose engine requests at every step rests all the same, once no person and no AI has come for its seconds', async () => {
  const often = { ...code, often: () => ({ compute: (to: number, read: { roles: readonly string[] }) => ({ requests: read.roles.length === 0
    ? [{ component: '/hand', action: 'take' }] : [{ from: '/hand', component: '/amb', action: 'set', with: { variables: { along: to } } }] }) }) }
  const { session, look } = await atDesk('a/one', [deskOf({ sees: ['.'], changes: ['.'] }), definition('a/often', means, { engine: { code: 'often', moves: [] } }),
    scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance' }, often: { of: 'a/often' }, hand: { of: 'a/desk' } })], { code: often as never })
  await session.pass(20)
  expect((await look('/amb')).written?.at(-1)).toMatchObject({ by: 'engine /often', action: 'set', answer: { done: true } })
  await session.pass(29)
  expect(session.is).toBe('running')
  await session.pass(2)
  expect(session.is).toBe('resting')
})
