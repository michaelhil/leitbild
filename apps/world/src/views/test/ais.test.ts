import { expect, test } from 'bun:test'
import { type AskedIn, aisAt, askedAs, withRoom } from '../scenario/ais.ts'

test('AIs are asked in and sent out at their own address; where nobody answers there, the page is told so', async () => {
  const sent: unknown[] = [], one = { name: 'ada for one', session: 'ferry-1', role: '/lookout', is: 'listening' }
  const ais = aisAt('/ais', async (address, how) => {
    if (how === undefined) return Response.json({ done: true, ais: [one, { ...one, session: 'ferry-2' }] })
    sent.push([address, how.method, JSON.parse(String(how.body))])
    return how.method === 'POST' ? Response.json({ done: true, ai: one }) : Response.json({ done: false, because: 'name', why: 'No such AI.', instead: 'Look.' }, { status: 409 })
  })
  expect(await ais.in('ferry-1')).toEqual([one as never])
  expect(await ais.askIn({ session: 'ferry-1', role: '/lookout', name: 'ada' })).toMatchObject({ done: true })
  expect(await ais.sendOut('ferry-1', 'bob')).toMatchObject({ done: false, why: 'No such AI.' })
  expect(sent).toEqual([['/ais', 'POST', { session: 'ferry-1', role: '/lookout', name: 'ada' }], ['/ais', 'DELETE', { session: 'ferry-1', name: 'bob' }]])

  for (const answers of [async () => new Response('There is nothing here.', { status: 404 }), async () => new Response('<!doctype html>'), async () => { throw new Error('no net') }]) {
    const none = aisAt('/ais', answers)
    expect(await none.in('ferry-1')).toBeUndefined()
    expect(await none.askIn({ session: 'ferry-1', role: '/lookout', name: 'ada' })).toMatchObject({ done: false, because: 'server' })
  }
})

test('an AI that does not run any more is asked in again under its own part of the name, by its own person alone', async () => {
  const left = { name: 'ada for one', session: 'ferry-1', role: '/lookout', is: 'not running', why: 'the program that ran it ended' } as const
  expect(await aisAt('/ais', async () => Response.json({ done: true, ais: [left] })).in('ferry-1')).toEqual([left])
  expect([askedAs(left.name, 'person one'), askedAs(left.name, 'person two'), askedAs(left.name, undefined)]).toEqual(['ada', undefined, undefined])
})

test('a role for AIs alone that is full is not offered again: by the AIs that are there, and by what was refused', () => {
  const ai = (role: string, is: AskedIn['is']): AskedIn => ({ name: `${role} ${is}`, session: 'ferry-1', role, is }), roles = [{ name: '/one', most: 1 }, { name: '/two', most: 2 }, { name: '/any', most: undefined }]
  expect(withRoom(roles, [], new Set())).toEqual(['/one', '/two', '/any'])
  expect(withRoom(roles, [ai('/one', 'dozing'), ai('/two', 'listening'), ai('/any', 'listening')], new Set())).toEqual(['/two', '/any'])
  // One that does not run still has its role, and one that is out has none.
  expect(withRoom(roles, [ai('/one', 'out'), ai('/two', 'listening'), ai('/two', 'not running')], new Set())).toEqual(['/one', '/any'])
  expect(withRoom(roles, [], new Set(['/any']))).toEqual(['/one', '/two'])
})
