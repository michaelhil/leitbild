// A role that may a part of what a component does and not the rest (42, 44): one action in "requests", one parameter in "changes".
import { expect, test } from 'bun:test'
import { type Done, checkDefinition } from '../src/index.ts'
import { ADA, ONE, TWO, atDesk, definition, done, from, handOf, refused, scenario } from './town.ts'

const desk = (role: object, name = 'a/desk'): object => definition(name, 'A desk.', { role: { for: ['person', 'ai'], ...role } })
const SEES = { sees: ['.'] }, ONE_OF_EACH = { ...SEES, requests: ['amb.start', 'street'], changes: ['amb.speed'] }
const atAmb = async (role: object = ONE_OF_EACH, more: object = {}) => {
  const begun = await atDesk('a/one', [desk(role), scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/crew ambulance' }, other: { of: 'road/ambulance' }, desk: { of: 'a/desk' }, ...more })])
  done(await begun.session.request(TWO, { component: '/desk', action: 'take' }))
  return { ...begun, two: handOf(begun.session, TWO, '/desk') }
}

test('one action is requested and no other, and no other component is', async () => {
  const { session, two } = await atAmb()
  await two.to('start', '/amb')
  refused(await two.tryTo('stop', '/amb'), 'role', 'may not request stop of /amb')
  refused(await two.tryTo('start', '/other'), 'role', 'may not request start of /other')
  refused(await two.tryTo('start', '/amb/cab'), 'role', 'may not request start of /amb/cab')
  await two.to('bring', '/street', { as: 'third' })
  // Nor by a request that is held, or one that is only tried.
  refused(await session.request(TWO, { from: '/desk', component: '/amb', action: 'stop', once: 'a', open: true }), 'role', 'may not request stop')
  refused(await session.request(TWO, { from: '/desk', component: '/amb', action: 'stop', tried: true }), 'role', 'may not request stop')
})

test('one parameter is set and nothing beside it', async () => {
  const { two, seen } = await atAmb()
  await two.to('set', '/amb', { parameters: { speed: 4 } })
  expect((await seen('/amb')).parameters?.speed).toBe(4)
  for (const sent of [{ parameters: { speed: 5, home: 'other' } }, { parameters: { speed: 5 }, at: { pos: [1, 1, 0], turn: 0 } }, { of: 'road/ambulance' }, { parameters: { home: 'other' } },
    { parameters: { speed: 5 }, contains: { cab: { role: { 'at most': 3 } } } }, { parameters: {} }, {}])
    expect(refused(await two.tryTo('set', '/amb', sent), 'role', 'may not change').instead).toContain('speed')
  expect((await seen('/amb')).parameters).toMatchObject({ speed: 4 })
  refused(await two.tryTo('set', '/other', { parameters: { speed: 5 } }), 'role', 'may not change /other')
  for (const [action, sent] of [['keep', { as: 'session/try-1/x', means: 'm' }], ['take out', undefined], ['take in', { name: 'b', of: 'road/ambulance' }]] as const)
    refused(await two.tryTo(action, '/amb', sent), 'role', 'may not change')
  // What it set it takes back as ever.
  done(await two.tryTo('set', '/amb', { parameters: { speed: 2 } }))
})

test('a look offers that one action and that one parameter', async () => {
  const { session, two, seen } = await atAmb()
  expect((await two.look('/amb')).seen).toMatchObject({ 'may be requested': ['start'], 'may be changed': ['set'], 'may be set': ['speed'] })
  expect((await two.look('/other')).seen).toMatchObject({ 'may be requested': [], 'may be changed': [] })
  const whole = await seen('/amb')
  expect(whole['may be requested']).toContain('stop'); expect(whole['may be set']).toBeUndefined()
  // A word finds it only where it is offered.
  const seen = ((await session.look(TWO, { from: '/desk', word: 'drive' })) as Done).seen as readonly { readonly name: string }[]
  expect(seen.find(({ name }) => name === '/amb')).toMatchObject({ 'may be requested': ['start'] })
})

test('a role gives no more than that one thing, and gives that', async () => {
  const all = { ...SEES, requests: ['amb.start'], changes: ['amb.speed', 'inner', 'button'] }
  const begun = await atDesk('a/one', [desk(all), desk(SEES, 'a/inner'), scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance' }, desk: { of: 'a/desk' }, inner: { of: 'a/inner' },
    button: { of: 'road/ambulance' } })])
  done(await begun.session.request(TWO, { component: '/desk', action: 'take' }))
  const hand = handOf(begun.session, TWO, '/desk')
  await hand.to('set', '/inner', { role: { requests: ['amb.start'], changes: ['amb.speed'] } })
  refused(await hand.tryTo('set', '/inner', { role: { requests: ['amb.stop'] } }), 'role', 'request all this of /amb')
  refused(await hand.tryTo('set', '/inner', { role: { requests: ['amb'] } }), 'role', 'request all this of /amb')
  refused(await hand.tryTo('set', '/inner', { role: { changes: ['amb.home'] } }), 'role', 'may not change /amb')
  // A link passes only what the role may request where it leads.
  refused(await hand.tryTo('set', '/button', { link: { to: 'amb' } }), 'role', 'may not request stop of /amb')
  await hand.to('set', '/button', { link: { to: 'amb', as: { start: 'start' } } })
})

test('a role that is narrowed holds no longer what it may not request any more', async () => {
  const { session, to } = await atAmb({ ...SEES, requests: ['amb'] }), held = { from: '/desk', component: '/amb', action: 'start', once: 'a', open: 5 } as const
  done(await session.request(TWO, held))
  await to('set', '/desk', { role: { requests: ['amb.stop'] } })
  refused(await session.request(TWO, held), 'role', 'may not request start of /amb')
  refused(await session.request(TWO, held), 'message', 'has ended')
})

test('such a place is written in "requests" and "changes" only, and must be seen', async () => {
  const role = (says: object) => checkDefinition(desk(says) as never).faults
  expect(role({ sees: ['.'], requests: ['../amb.look at'], changes: ['amb.speed'] })).toBeUndefined()
  expect(role({ sees: ['amb.start'] })).toBeDefined()
  expect(role({ sees: ['other'], requests: ['amb.start'] })).toBeDefined()
  const { to, seen } = await atAmb()
  // A role sees its own lists with such places in them, and they stay as they are written.
  expect((await seen('/desk')).role).toMatchObject({ requests: ['amb.start', 'street'], changes: ['amb.speed'] })
  // One that names nothing is let stand, as a place with nothing there is.
  await to('set', '/desk', { role: { requests: ['amb.fly'] } })
})

test('the cab of a machine is narrowed in a scenario: whoever sits in it starts it and cannot stop it', async () => {
  const { session } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/crew ambulance', contains: { cab: { role: { requests: ['../amb.start'] } } } } })])
  done(await session.request(ADA, { component: '/amb/cab', action: 'take' }))
  const ada = handOf(session, ADA, '/amb/cab')
  await ada.to('start', '/amb'); refused(await ada.tryTo('stop', '/amb'), 'role', 'may not request stop')
  done(await session.request(ONE, { from, component: '/amb', action: 'stop' }))
})
