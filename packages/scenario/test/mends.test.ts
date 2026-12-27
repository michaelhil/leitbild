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

const helm = (session: Awaited<ReturnType<typeof atDesk>>['session'], turns: number, open = true): Promise<Answer> =>
  session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns }, once: 'hand', ...(open ? { open: true } : {}) })
test('105: what the engine refuses while a request is open is only answered: the line has the last that was carried out', async () => {
  const { session, look, variables } = await atDesk()
  done(await helm(session, 100))
  const before = await variables(PUMP)
  refused(await helm(session, 1400), 'engine', 'at most 1200')
  expect([await variables(PUMP), (await look(PUMP)).written]).toEqual([before, []])
  done(await helm(session, 200))
  // The data it is closed with are refused: that is the answer, and the request ends all the same.
  refused(await helm(session, 1500, false), 'engine', 'at most 1200')
  expect((await look(PUMP)).written).toMatchObject([{ n: 2, action: 'drive', with: { turns: 200 }, once: 'hand', answer: { done: true } }])
  refused(await helm(session, 300), 'message', 'belongs to another request')
})
test('105: where the first data are refused nothing is open, and it is written at once', async () => {
  const { session, look } = await atDesk()
  refused(await helm(session, 1400), 'engine', 'at most 1200')
  expect((await look(PUMP)).written).toMatchObject([{ n: 2, with: { turns: 1400 }, answer: { done: false } }])
})
test('69, 105: a keep of "/" ends no open request, whoever requests it', async () => {
  const { session, look } = await atDesk()
  done(await helm(session, 100))
  done(await session.request(TWO, { component: from, action: 'take' }))
  done(await session.request(TWO, { from, component: '/', action: 'keep', with: { as: 'agent/two/now', means } }))
  done(await helm(session, 200))
  expect((await look(PUMP)).written).toEqual([])
  done(await helm(session, 300, false))
  expect((await look(PUMP)).written).toMatchObject([{ with: { turns: 300 } }])
})
