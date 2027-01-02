// Signing in, as the page has it: where it goes on afterwards, what it says is there, and in which order an account is emptied.
import { expect, test } from 'bun:test'
import type { Answer, Message } from '@leitbild/scenario'
import { type Asks, type Holds, cameBackAs, cameForWay, deletesAll, goesOnAt, goesOnLater, goesOnNoMore, hereInWords, holdsLink, holdsRoles, rolesHeld, showsAt, signInAt, whatIsHere } from './account.ts'
import type { Messages } from './messages.ts'

const holding = (): Holds => { const all = new Map<string, string>(); return { getItem: name => all.get(name) ?? null, setItem: (name, is) => void all.set(name, is), removeItem: name => void all.delete(name) } }

test('whoever signs in from a session goes back into it, by the link they came with', () => {
  const holds = holding()
  expect(goesOnAt(holds)).toBeUndefined()
  goesOnLater(holds, '?session=try-1&role=/desk&view=map')
  expect(goesOnAt(holds)).toEqual({ address: '?session=try-1&role=/desk&view=map', session: 'try-1', byLink: false })
  holdsLink(holds, 'try-1', 'a+b/c')
  goesOnLater(holds, '?session=try-1&role=/desk')
  expect(goesOnAt(holds)).toEqual({ address: '?session=try-1&role=/desk#in=a%2Bb%2Fc', session: 'try-1', byLink: true })
  goesOnLater(holds, '?session=try-2')
  expect(goesOnAt(holds)).toMatchObject({ session: 'try-2', byLink: false })
  goesOnLater(holds, '')
  expect(goesOnAt(holds)).toEqual({ address: './', byLink: false })
  goesOnNoMore(holds)
  expect(goesOnAt(holds)).toBeUndefined()
  holdsRoles(holds, 'try-1', ['/desk', '/instructor'])
  expect([rolesHeld(holds, 'try-2'), rolesHeld(holds, 'try-1'), rolesHeld(holds, 'try-1')]).toEqual([[], ['/desk', '/instructor'], []])
  // Whatever else came to stand there, nobody is led to another site.
  for (const address of ['https://b.test/', '//b.test/', 'javascript:x']) { holds.setItem('goes on', address); expect(goesOnAt(holds)).toBeUndefined() }
  expect(signInAt('/letting-in', 'google', '/scenarios/', true)).toBe('/letting-in/with/google?back=%2Fscenarios%2F%3Faccount&not-mine')
  expect(showsAt('/letting-in', 'google', '/scenarios/', 'confirm')).toBe('/letting-in/with/google?back=%2Fscenarios%2F%3Faccount&for=confirm')
  expect(['#way=confirmed', '#way=added', '#way=x', '#signed-in=new'].map(cameForWay)).toEqual(['confirmed', 'added', undefined, undefined])
  expect(['#signed-in=new', '#signed-in=known', '#signed-in=x', ''].map(cameBackAs)).toEqual(['new', 'known', undefined, undefined])
})

const LAST = '2026-12-31T12:00:00Z', session = (name: string, more: object) => ({ name, scenario: 'try/hall', is: 'resting', roles: [], may: 'in charge', bytes: 1, last: LAST, ...more })
/** What stands in for the servers, and all that was sent to them, in order. `refuses`: the first word of what is refused. */
const servers = (refuses?: string) => {
  const sent: string[] = [], no: Answer = { done: false, because: 'server', why: 'It is full.', instead: 'Try later.' }
  const answers = (words: string, answer: object = { done: true }): Answer => { sent.push(words); return refuses !== undefined && words.startsWith(refuses) ? no : answer as Answer }
  const own = [session('alone', { roles: ['/desk'] }), session('both', { roles: ['/desk'] }), session('theirs', { may: 'use', roles: ['/van'] }), { name: 'agent/one/mine', means: 'Mine.', bytes: 1, last: LAST },
    { name: 'agent/two/led#3', means: 'Theirs.', bytes: 1, last: LAST, whose: { person: 'two' }, may: 'in charge' }, { name: 'agent/two/open#1', means: 'Theirs.', bytes: 1, last: LAST, whose: { person: 'two' }, may: 'use' }]
  const send = async (message: Message): Promise<Answer> => {
    const one = message as unknown as { readonly [name: string]: string }
    if (one.rights) return { done: true, tells: { you: 'one', 'in charge': true }, seen: [{ name: 'person one', may: 'in charge' }, ...(one.name === 'session/both' ? [{ name: 'person two', may: 'in charge' }] : [])] } as unknown as Answer
    return one.do === 'look' ? { done: true, seen: own } as unknown as Answer : answers(`${one.action} ${one.name ?? one.session}${one.action === 'let out' ? ` ${(one.with as unknown as { readonly who: string }).who}` : ''}`)
  }
  const ask = async (address: string, how: RequestInit = {}): Promise<Response> => {
    if (address === '/letting-in/ways') return Response.json({ done: true, ways: [], 'signed in again for': 500 })
    if (how.method === undefined) return Response.json(address === '/ais' ? { done: true, ais: [{ name: 'ada for one', session: 'both', role: '/van', is: 'dozing' }, { name: 'bo for two', session: 'both', role: '/x', is: 'not running' }, { name: 'cy for one', session: 'both', role: '/y', is: 'out' }] } : { done: true, name: 'one' })
    return Response.json(answers(`${address} ${how.body}`, { done: true, ai: { is: 'out' } }))
  }
  const conversations = { all: async () => [{ name: 'c1', title: 'Hello', is: 'waiting', at: LAST, n: 2 }] as const, end: async (name: string) => answers(`end ${name}`) } as unknown as Asks['conversations']
  return { sent, asks: { messages: { send, list: send } as unknown as Messages, conversations, ask, ais: '/ais', lettingIn: '/letting-in' } satisfies Asks }
}
test('what is here is told in words, and nothing where there is nothing', async () => {
  const here = await whatIsHere(servers().asks)
  if ('wrong' in here) throw new Error('refused')
  expect(hereInWords(here)).toEqual(['2 sessions you are in charge of', '1 session of somebody else', '1 thing you kept', '2 things that others opened to you', '1 talk with the assistant'])
  expect(here.ais.map(({ name }) => name)).toEqual(['ada for one'])
  expect(hereInWords({ own: [], talks: [] })).toEqual([])
})
test('an account is emptied first and deleted last; a session that others are in charge of too stays, what another person keeps is only left, and nobody else\'s AI is sent out', async () => {
  const { sent, asks } = servers()
  expect(await deletesAll(asks, () => undefined)).toEqual([])
  expect(sent).toEqual([
    '/letting-in/me {"called":""}', '/ais {"session":"both","name":"ada for one"}', 'take out session/alone', 'leave both', 'leave theirs', 'take out agent/one/mine', 'let out agent/two/led person one', 'let out agent/two/open person one', 'end c1', '/letting-in/forget {"account":"all of it"}',
  ])
})
test('whoever did not sign in again a moment ago loses nothing: it is said before anything is taken away', async () => {
  const { sent, asks } = servers(), ask: Asks['ask'] = async address => (address === '/letting-in/ways' ? Response.json({ done: true, ways: [] }) : asks.ask(address))
  const left = await deletesAll({ ...asks, ask }, () => undefined)
  expect([left.length, left[0], sent]).toEqual([1, expect.stringContaining('signed in again'), []])
})
test('where something of it cannot be done the account stays, and it is said what is left', async () => {
  for (const what of ['take out session/alone', 'leave both', '/ais', 'end c1', '/letting-in/me']) {
    const { sent, asks } = servers(what), left = await deletesAll(asks, () => undefined)
    expect([what, left.length]).toEqual([what, 1])
    expect(left[0]).toContain('It is full.')
    expect(sent.some(words => words.startsWith('/letting-in/forget'))).toBe(false)
  }
})
