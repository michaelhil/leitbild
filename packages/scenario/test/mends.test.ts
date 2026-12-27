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

/** Someone who may change the yard and the ambulances, and sees nothing else: no plant, no other desk. */
const besideHidden = async (): Promise<{ readonly one: ReturnType<typeof handOf>; readonly two: ReturnType<typeof handOf> }> => {
  const { session, ...one } = await atDesk('a/one', [deskOf({ sees: ['yard', 'amb', 'car', 'mine'], requests: ['amb'], changes: ['yard', 'amb', 'car', 'mine'] }),
    definition('a/watch', means, { role: { for: ['person'], sees: ['yard', 'plant'] } }), scenario('a/one', {
      plant: { of: 'site/plant' }, street: { of: 'road/street' }, desk: { of: 'a/desk' }, mine: { of: 'a/watch' }, amb: { of: 'road/ambulance' },
      car: { of: 'road/ambulance', parameters: { home: 'plant/unit' }, connected: ['plant', 'amb'] },
      yard: { of: 'road/town', contains: { in: { of: 'road/town', contains: { gauge: { of: 'room/indicator', link: { to: '/plant/unit/rcp-a', as: { shows: 'flow' } } },
        car: { of: 'road/ambulance', parameters: { home: '/plant/unit', speed: 5 }, connected: ['/plant'] } } } } },
    })])
  done(await session.request(TWO, { component: '/desk', action: 'take' }))
  return { one: { ...one, ...handOf(session) }, two: handOf(session, TWO, '/desk') }
}
const LEFT_OUT = 'What this role may not see is left out of what was.'
test('48, 98: what was, after set, leaves out every name the role may not see, says so, and keeps the rest', async () => {
  const { one, two } = await besideHidden()
  const answers = [
    await two.to('set', '/car', { parameters: { home: null, speed: 9 }, connected: [] }),
    await two.to('set', '/yard/in/gauge', { link: null }),
    await two.to('set', '/mine', { role: { sees: ['yard'] } }),
    await two.to('set', '/yard', { contains: { in: { contains: { car: { parameters: { home: null } }, gauge: null } } } }),
  ]
  for (const answer of answers) { expect(JSON.stringify(answer.was)).not.toContain('plant'); expect(answer.told).toContain(LEFT_OUT); expect(answer.told).not.toContain('plant') }
  expect(answers[0]!.was).toEqual({ parameters: { speed: 2 }, connected: ['amb'] })
  expect(answers[2]!.was).toEqual({ role: { sees: ['yard'] } })
  // The line says no more, to nobody.
  for (const name of ['/car', '/yard', '/mine']) expect(JSON.stringify((await one.look(name, { since: 0 })).written)).not.toContain('plant')
  expect((await two.to('set', '/amb', { parameters: { speed: 3 } })).told).not.toContain(LEFT_OUT)
})
test('48, 98: what was, after take out or a new "of", leaves them out however far in, and can be sent back', async () => {
  const { two } = await besideHidden()
  const answers: Done[] = [await two.to('set', '/car', { of: 'road/ambulance' }), await two.to('take out', '/yard')]
  for (const answer of answers) { expect(JSON.stringify(answer.was)).not.toContain('plant'); expect(answer.told).toContain(LEFT_OUT) }
  expect(answers[1]!.was).toMatchObject({ name: 'yard', contains: { in: { contains: { car: { parameters: { speed: 5 } } } } } })
  expect((await two.to('set', '/car', answers[0]!.was as object)).told).not.toContain(LEFT_OUT)
  expect(await two.seen('/car')).toMatchObject({ parameters: { speed: 2 }, connected: ['amb'] })
})
