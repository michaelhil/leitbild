// Nothing is written over unseen: a keep says which number it was begun from (69), and what is taken back is what nobody has set since (98).
import { expect, test } from 'bun:test'
import type { Data, Definitions, Done, Named, Refused } from '../src/index.ts'
import { ADA, ONE, PUMP, TWO, atDesk, begin, definition, done, from, handOf, refused, scenario } from './town.ts'

const means = 'For a test.', AS = 'agent/one/h7'
/** A fresh session of what lies in the port: whoever started it is at the desk. */
const fresh = (port: Definitions, name: string, of: string): ReturnType<typeof atDesk> => atDesk(of, [], { definitions: port, name })
/** Two agents at one desk. */
const two = async () => {
  const one = await atDesk()
  done(await one.session.request(TWO, { component: from, action: 'take' }))
  return { ...one, other: handOf(one.session, TWO) }
}
const back = (answer: Done): readonly [Named<Data>, object] => [answer.was as Named<Data>, { reverses: answer.n }]

test('8, 69: of two that were begun from one number the second is refused, says which stands there, and is lost by nobody', async () => {
  const first = await atDesk(), { port } = first
  await first.to('keep', '/', { as: AS, means })
  const [a, b] = [await fresh(port, 'try-2', AS), await fresh(port, 'try-3', AS)]
  await a.to('set', '/amb', { parameters: { speed: 5 } })
  await b.to('set', '/amb', { parameters: { speed: 9 } })
  await a.to('keep', '/', { as: AS, means, 'begun from': 1 })
  for (const more of [{}, { tried: true }]) {
    const answer: Refused = refused(await b.tryTo('keep', '/', { as: AS, means, 'begun from': 1 }, more), 'name', '')
    expect([answer.why, answer.instead]).toEqual([`Nothing was kept: a newer one stands under this name, ${AS}#2. Yours began from ${AS}#1.`,
      `What is so here stays as it is. Keep it under a new name, or go on from ${AS}#2 in its place.`])
  }
  expect(port.names('agent', true)).toEqual([`${AS}#1`, `${AS}#2`])
  expect((await port.read(AS))!.contains!.amb!.parameters!.speed).toBe(5)
  expect((await b.seen('/amb')).parameters!.speed).toBe(9)
  // Both ways that the refusal names are open.
  await b.to('keep', '/', { as: `${AS} of mine`, means })
  await b.to('set', '/', { of: `${AS}#2` })
  await b.to('keep', '/', { as: AS, means, 'begun from': 2 })
  expect(port.find(AS)).toBe(`${AS}#3`)
})
test('8, 69: what was begun from none is not kept under a name that is taken, and a number that was never given is none', async () => {
  const { to, tryTo, port } = await atDesk()
  await to('keep', '/', { as: AS, means })
  expect(refused(await tryTo('keep', '/', { as: AS, means }), 'name', '').why)
    .toBe(`Nothing was kept: this name is taken. ${AS}#1 stands under it, and yours is not known to have begun from it.`)
  refused(await tryTo('keep', '/', { as: AS, means, 'begun from': 9 }), 'data', `there was never a ${AS}#9 to begin from`)
  // Under the name of the session it is the same.
  await to('keep', '/', { as: 'session/try-1/before', means })
  refused(await tryTo('keep', '/', { as: 'session/try-1/before', means }), 'name', 'this name is taken')
  // What was taken away stands in nobody's way.
  await port.takeAway(`${AS}#1`)
  await to('keep', '/', { as: AS, means })
  expect(port.find(AS)).toBe(`${AS}#2`)
})
test('8, 69: of two that keep at the same moment one is kept and the other refused', async () => {
  const first = await atDesk(), { port } = first
  await first.to('keep', '/', { as: AS, means })
  const both = [await fresh(port, 'try-2', AS), await fresh(port, 'try-3', AS)]
  for (const sent of [{ as: AS, means, 'begun from': 1 }, { as: 'agent/one/new', means }]) {
    const answers = await Promise.all(both.map(({ tryTo }) => tryTo('keep', '/', sent)))
    expect(answers.filter(answer => answer.done)).toHaveLength(1)
    refused(answers.find(answer => !answer.done)!, 'name', 'Nothing was kept')
  }
  expect(port.names('agent', true)).toEqual([`${AS}#1`, `${AS}#2`, 'agent/one/new#1'])
})
test('8, 69: another that is written while this one is made is seen where the number is given', async () => {
  const first = await atDesk(), { port } = first
  await first.to('keep', '/', { as: AS, means })
  // Whatever is asked before it is written says that nothing stands there.
  const late: Definitions = { ...port, notAfter: () => undefined }, { tryTo } = await fresh(late, 'try-2', 'site/town')
  refused(await tryTo('keep', '/', { as: AS, means }), 'name', 'this name is taken')
  expect(port.names('agent', true)).toEqual([`${AS}#1`])
})

test('98: a change is not taken back where a later line has set the same, and the answer says who and when', async () => {
  const { to, tryTo, seen, session, other } = await two(), mine = await to('set', '/amb', { parameters: { speed: 5 } })
  await session.pass(3)
  const theirs = await other.to('set', '/amb', { parameters: { speed: 9 } }), [was, reverses] = back(mine)
  for (const more of [reverses, { ...reverses, tried: true }]) {
    const answer = refused(await tryTo('set', '/amb', was, more), 'data', '')
    expect([answer.why, answer.instead]).toEqual([`This cannot be taken back: person two has set the parameter "speed" of /amb since, at 00:00:03, in line ${theirs.n}.`,
      'Look at what is so now. What you still want to change, request as a new change.'])
  }
  expect((await seen('/amb')).parameters!.speed).toBe(9)
  // The last change is taken back as ever, and so is what took it back.
  const gone = await other.to('set', '/amb', ...back(theirs))
  expect((await seen('/amb')).parameters!.speed).toBe(5)
  await other.to('set', '/amb', ...back(gone))
  expect((await seen('/amb')).parameters!.speed).toBe(9)
  refused(await other.tryTo('set', '/amb', ...back(theirs)), 'data', 'you have set the parameter "speed" of /amb since')
})
test('98: what another has set under another name, was refused, or only tried stands in no way', async () => {
  const { to, seen, other } = await two(), mine = await to('set', '/amb', { parameters: { speed: 5 } })
  await other.to('set', '/amb', { at: { pos: [1, 2, 0] } })
  await other.to('set', PUMP, { parameters: { capacity: 60 } })
  await other.to('set', '/amb', { parameters: { speed: 9 } }, { tried: true })
  refused(await other.tryTo('set', '/amb', { parameters: { speed: 900 } }), 'data', '')
  await to('set', '/amb', ...back(mine))
  expect(await seen('/amb')).toMatchObject({ parameters: { speed: 2 }, at: { pos: [1, 2, 0] } })
})
test('98: what was taken in, or taken out, goes back only as long as nobody has changed it since', async () => {
  const { to, tryTo, other } = await two(), came = await to('take in', '/', { name: 'amb-2', of: 'road/ambulance' }), reverses = { reverses: came.n }
  await other.to('set', '/amb-2', { parameters: { speed: 9 } })
  refused(await tryTo('take out', '/amb-2', undefined, reverses), 'data', 'person two has set the parameter "speed" of /amb-2 since')
  const went = await to('take out', '/amb-2')
  await other.to('take in', '/', { name: 'amb-2', of: 'road/ambulance' })
  refused(await tryTo('take in', '/', ...back(went)), 'data', 'person two has taken /amb-2 in since')
  const again = await other.to('take out', '/amb-2')
  await other.to('take in', '/', ...back(again))
  // One that is of another definition now is another one, with everything in it.
  const set = await to('set', '/amb-2', { parameters: { speed: 5 } })
  await other.to('set', '/amb-2', { of: 'road/crew ambulance' })
  refused(await tryTo('set', '/amb-2', ...back(set)), 'data', 'person two has set what /amb-2 is of since')
})
test('98: an action of a component counts as what it has set', async () => {
  const { to, tryTo, other } = await two(), mine = await to('set', '/amb', { variables: { going: true } })
  await other.to('stop', '/amb')
  refused(await tryTo('set', '/amb', ...back(mine)), 'data', 'person two has set the variable "going" of /amb since')
})
test('76, 98: a change that the session was set back over is not taken back, and one after that is', async () => {
  const { to, tryTo } = await two()
  await to('keep', '/', { as: 'session/try-1/before', means })
  const mine = await to('set', '/amb', { parameters: { speed: 5 } })
  await to('set', '/', { of: 'session/try-1/before' })
  refused(await tryTo('set', '/amb', ...back(mine)), 'data', 'the session was set to another time or scenario since')
  await to('set', '/amb', ...back(await to('set', '/amb', { parameters: { speed: 6 } })))
})
test('63, 98: a role that is not told whose line it is learns that it was set since, and not by whom', async () => {
  const narrow = definition('a/narrow', means, { role: { for: ['person'], sees: ['amb'], requests: ['amb'], changes: ['amb'] } })
  const { to, session } = await atDesk('a/one', [narrow, scenario('a/one', { amb: { of: 'road/ambulance' }, narrow: { of: 'a/narrow' }, street: { of: 'road/street' } })])
  done(await session.request(TWO, { component: '/narrow', action: 'take' }))
  const other = handOf(session, TWO, '/narrow'), theirs = await other.to('set', '/amb', { parameters: { speed: 5 } }), mine = await to('set', '/amb', { parameters: { speed: 9 } })
  expect(refused(await other.tryTo('set', '/amb', ...back(theirs)), 'data', '').why).toBe(`This cannot be taken back: the parameter "speed" of /amb was set since, at 00:00:00, in line ${mine.n}.`)
  refused(await other.tryTo('set', '/amb', theirs.was as object, { reverses: mine.n }), 'data', `line ${mine.n} is no change that you are told of`)
  refused(await other.tryTo('set', '/amb', theirs.was as object, { reverses: 99 }), 'data', 'line 99 is no change')
})

test('106: an AI keeps and takes back by the same two rules', async () => {
  const { session, to, port } = await atDesk(), its = { agent: ADA, for: 'one' }
  done(await session.request(its, { component: from, action: 'take' }))
  const ada = handOf(session, its), mine = await ada.to('set', '/amb', { parameters: { speed: 5 } })
  await to('set', '/amb', { parameters: { speed: 9 } })
  refused(await ada.tryTo('set', '/amb', ...back(mine)), 'data', 'person one has set the parameter "speed" of /amb since')
  await to('keep', '/', { as: AS, means })
  refused(await ada.tryTo('keep', '/', { as: AS, means }), 'name', 'this name is taken')
  await ada.to('keep', '/', { as: AS, means, 'begun from': 1 })
  expect(port.find(AS)).toBe(`${AS}#2`)
})
test('104: a keep that is sent again with its name is answered as it was, and is not refused by itself', async () => {
  const { session } = await begin()
  done(await session.request(ONE, { component: from, action: 'take' }))
  const { to } = handOf(session), first = await to('keep', '/', { as: AS, means }, { once: 'k-1' })
  expect(await to('keep', '/', { as: AS, means }, { once: 'k-1' })).toMatchObject({ n: first.n!, seen: [{ name: `${AS}#1` }] })
})
