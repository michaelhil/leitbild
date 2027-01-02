// What the page works out, on a session in memory: which scenarios there are, their roles, and an address that gives a session, a role and a view.
import { expect, test } from 'bun:test'
import { type Answer, type Data, type Definition, type Listed, type Message, checkMessage, definitionsInMemory, startSession } from '@leitbild/scenario'
import { norwayAddress, readAddress, themeIn, viewAddress, writeAddress } from './address.ts'
import { type Messages, asksBin, createMessages, mineIn, take } from './messages.ts'
import type { What } from './rights.ts'
import { forAnother, rolesIn, rolesOf, scenariosFrom, tagsIn, toLetInFor, whenLeftInWords, whomInWords } from './scenarios.ts'

const definition = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: `It is ${name}.`, ...more })
const written: readonly Definition[] = [
  definition('try/desk', { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
  definition('try/chair', { of: 'try/desk', role: { 'at most': 1, changes: [] } }),
  definition('try/engines', { role: { for: ['engine'], sees: ['.'] } }),
  definition('try/own', { role: { sees: ['.'] } }),
  definition('try/van', { contains: { cab: { of: 'try/chair' }, spare: { of: 'try/chair' } } }),
  definition('region', {
    session: { 'when left': { it: 'rests', after: 60 } }, parameters: { label: { is: 'A region', means: 'what it is called' } },
    contains: { desk: { of: 'try/desk' }, own: { of: 'try/own' }, van: { of: 'try/van', contains: { spare: null } }, engines: { of: 'try/engines' } },
  }),
  definition('no scenario', {}),
]
/** A look at the definitions, as the server of the sessions answers it: with nothing the first parts of the names, here two at once. */
const looks = (message: Message): Answer => {
  if (message.do !== 'look at definitions') throw new Error('not sent here')
  if (message.name !== undefined) { const seen = written.find(each => each.name === message.name!.split('#')[0]); return seen === undefined ? { done: false, why: 'none', instead: 'look', because: 'name' } : { done: true, seen } }
  const all = [{ name: 'agent' }, { name: 'no scenario#1', means: 'It is no scenario.' }, { name: 'region#1', label: 'The region, by its label', tags: ['Sea', 'Driving'], means: 'It is region.', session: { 'when left': { it: 'rests', after: 60 } } }, { name: 'region' }, { name: 'two-regions#1', means: 'It says no label.', session: {} }, { name: 'try' }], from = message.after === undefined ? 0 : 2
  return { done: true, seen: all.slice(from, from === 0 ? 2 : 6), ...(from === 0 ? { cut: { after: 'no scenario' } } : {}) }
}
const over = (answers: (message: Message) => Answer | Promise<Answer>): Messages & { readonly sent: Message[] } => {
  const sent: Message[] = []
  return { sent, ...createMessages(async text => { const message = JSON.parse(text) as Message; expect(checkMessage(message).faults).toBeUndefined(); sent.push(message); return JSON.stringify(await answers(message)) }) }
}

test('first in the list stand the scenarios that say where, the lowest first, and then the others as they were told', async () => {
  const one = (name: string, order?: Data) => ({ name, means: name, session: {}, ...(order === undefined ? {} : { order }) })
  const found = await scenariosFrom(over(() => ({ done: true, seen: [one('a'), one('b', 2), one('c', 'first'), one('d', 1), one('e')] })))
  expect('done' in found ? found : found.map(({ name }) => name)).toEqual(['d', 'b', 'a', 'c', 'e'])
})

test('an address gives a session, a role and a view, and is read as it was written', () => {
  const said = { session: '7kq2-m4x9', role: '/van/cab', view: 'map' }
  expect(writeAddress(said)).toBe('?session=7kq2-m4x9&role=/van/cab&view=map')
  expect(readAddress(writeAddress(said))).toEqual(said)
  expect(readAddress(writeAddress({ scenario: 'agent/one/my region#2' }))).toEqual({ scenario: 'agent/one/my region#2' })
  expect(viewAddress('map', '7kq2-m4x9', '/van/cab')).toBe('/views/map/?session=7kq2-m4x9&role=/van/cab')
  expect([writeAddress({}), readAddress('')]).toEqual(['./', {}])
  expect([writeAddress({ everything: true }), readAddress('?everything')]).toEqual(['?everything', { everything: true }])
  // The pages that show no scenario and no session: each has its own word, and says nothing else.
  for (const [page, address] of [[{ guide: true }, '?guide'], [{ mine: true }, '?mine'], [{ limits: true }, '?limits'], [{ account: true }, '?account'], [{ privacy: true }, '?privacy']] as const) {
    expect(writeAddress(page)).toBe(address)
    expect(readAddress(address)).toEqual(page)
    expect(readAddress(`${address}&session=try-1`)).toEqual(page)
  }
  expect([writeAddress({ group: 'k7m2-9qxd' }), readAddress('?group=k7m2-9qxd'), readAddress('?group=../x')]).toEqual(['?group=k7m2-9qxd', { group: 'k7m2-9qxd' }, {}])
  // No name that is none gets into a message or into the address of the frame.
  expect(readAddress('?session=../x&role=desk&view=//other.test')).toEqual({})
  expect(readAddress('?scenario=A B&view=..')).toEqual({})
})

test('the link to the page of another site says the session and the role, and nothing of who comes', () => {
  const page = 'https://a.test/worlds/norway/session.html'
  expect(norwayAddress(page, '7kq2-m4x9', { name: '/train a/desk' })).toBe(`${page}?session=7kq2-m4x9&role=/train%20a/desk`)
  // Who opens it comes there as another visitor, who cannot have the one place this person has.
  expect(norwayAddress(page, '7kq2-m4x9', { name: '/van/cab', 'at most': 1 })).toBe(`${page}?session=7kq2-m4x9`)
})

test('the scenarios are the definitions for all that say what holds when they are requested, also where the list is cut', async () => {
  const messages = over(looks)
  expect(await scenariosFrom(messages)).toEqual([{ name: 'region', label: 'The region, by its label', means: 'It is region.', tags: ['Sea', 'Driving'] }, { name: 'two-regions', label: 'Two regions', means: 'It says no label.', tags: [] }])
  // To choose by: the tag that most have first, and each once.
  expect(tagsIn([{ tags: ['Sea', 'Driving'] }, { tags: [] }, { tags: ['Railway', 'Driving'] }])).toEqual(['Driving', 'Railway', 'Sea'])
  // Two looks for a list that is cut, and none at any definition.
  expect(messages.sent.length).toBe(2)
  expect(await scenariosFrom(over(() => ({ done: false, why: 'No.', instead: 'Wait.', because: 'server' })))).toMatchObject({ done: false, because: 'server' })
})

test('the roles of a scenario are found however far in, without those of engines and what is not there', async () => {
  const roles = await rolesIn(over(looks), 'region')
  expect(roles.map(role => [role.name, whomInWords(role)])).toEqual([['/desk', 'persons and AIs'], ['/own', 'whoever started the session'], ['/van/cab', 'persons and AIs, 1 at once']])
})

test('a link is opened by another person: the role is taken, and is full for everybody else', async () => {
  const { session } = await startSession({ definitions: definitionsInMemory(written), name: 'try-1', by: 'person one', scenario: 'region' })
  const of = (agent: string) => over(async message => (message.do === 'look at definitions' ? looks(message)
    : message.do === 'look' && message.session === undefined ? { done: true, seen: [session!.listed(agent)].filter(each => each !== undefined) } as Answer : session!.send(agent, message)))
  const one = of('person one'), two = of('person two'), mine = async (messages: Messages): Promise<Listed> => mineIn(await messages.list({ do: 'look' })).sessions[0]!
  const { role = '', session: name = '' } = readAddress('?session=try-1&role=/van/cab&view=map')
  // As the server tells it of whoever comes into a session that is open to everybody.
  const rights: What = { has: { word: 'change', roles: [] }, needs: { '/desk': 'change', '/own': 'use', '/van/cab': 'use' } }
  const roles = await rolesOf(two, await two.list({ do: 'look', session: name }), rights)
  expect(roles.map(each => each.name)).toEqual(['/desk', '/own', '/van/cab'])
  expect(roles.find(each => each.name === role)).toMatchObject({ take: true, full: false, means: 'It is try/chair.', 'at most': 1 })
  expect(await take(two, name, role)).toMatchObject({ done: true })
  expect(await take(one, name, role)).toMatchObject({ done: false, because: 'role' })
  // To another it is full now; to the one who has it, it is not; and one for whoever started is not full, but not for this person.
  const seen = async (messages: Messages, may: What | undefined = rights) => Object.fromEntries((await rolesOf(messages, await messages.list({ do: 'look', session: name }), may)).map(each => [each.name, [each.take, each.full]]))
  expect([await seen(one), await seen(two)]).toEqual([{ '/desk': [true, false], '/own': [true, false], '/van/cab': [false, true] }, { '/desk': [true, false], '/own': [false, false], '/van/cab': [true, false] }])
  // One that may not be taken is full only to whoever could have it otherwise: to one who was let in for another role it is not for them. Where the server did not say what they may, none is said to be full.
  expect([(await seen(one, { ...rights, has: { roles: ['/desk'] } }))['/van/cab'], (await seen(one, { ...rights, has: { roles: ['/van/cab'] } }))['/van/cab']]).toEqual([[false, false], [false, true]])
  expect((await rolesOf(one, await one.list({ do: 'look', session: name }), undefined)).some(({ full }) => full)).toBe(false)
  // A link asks nobody into a role that is full, also where the one who has it is whoever makes the link, nor into one that no other person can have.
  const linked = async (messages: Messages) => forAnother(await rolesOf(messages, await messages.list({ do: 'look', session: name }), rights), (await mine(messages)).roles).map(each => each.name)
  expect([await linked(one), await linked(two)]).toEqual([['/desk'], ['/desk']])
  expect(toLetInFor(roles)).toEqual(['/desk', '/van/cab'])
  expect((await mine(two)).roles).toEqual(['/van/cab'])
})

test('a session and what was kept go into the bin and come back by name, in the one form of that message', async () => {
  const messages = over(() => ({ done: true, told: 'It is so.' }))
  expect(await asksBin(messages, 'agent/one/my region', 'take out')).toEqual({ done: true, told: 'It is so.' })
  await asksBin(messages, 'agent/one/my region', 'bring back')
  await asksBin(messages, 'session/try-1', 'end')
  expect(messages.sent).toEqual([{ do: 'request', name: 'agent/one/my region', action: 'take out' }, { do: 'request', name: 'agent/one/my region', action: 'bring back' }, { do: 'request', name: 'session/try-1', action: 'end' }])
})

test('what a session is made of is asked for again after it rested, and what is not there for anybody only once', async () => {
  let is: Answer = { done: false, because: 'name', why: 'There is none.', instead: 'Look.' }
  const messages = over(() => is), name = 'agent/two/lamp#1', its = { form: 'definition/1', name, means: 'A lamp.', kept: true }
  expect([await messages.definition(name, 'try-1'), await messages.definition('gone', 'try-1')]).toEqual([undefined, undefined])
  is = { done: true, seen: its } as unknown as Answer
  expect([await messages.definition(name, 'try-1'), await messages.definition('gone', 'try-1')]).toEqual([its as unknown as Definition, undefined])
})

test('what does not come back as an answer is said as one', async () => {
  for (const post of [async () => { throw new Error('away') }, async () => 'no JSON', async () => '{"other": 1}'])
    expect(await createMessages(post).send({ do: 'look' })).toMatchObject({ done: false, because: 'server' })
  expect([whenLeftInWords(undefined), whenLeftInWords({ 'when left': { it: 'runs on' } })]).toEqual(['Rests when nobody has looked for 30 seconds.', 'Runs on when nobody looks.'])
})

test('the colours an address says go along to every address of the page and to the view in its frame', () => {
  expect(['?theme=dark', '?session=try-1&theme=light', '?theme=blue', ''].map(themeIn)).toEqual(['dark', 'light', undefined, undefined])
  const page = globalThis as { document?: unknown }, before = page.document
  page.document = { documentElement: { dataset: { theme: 'dark' } } }
  try {
    expect([{}, { guide: true } as const, { mine: true } as const, { scenario: 'region' }, { session: 'try-1', role: '/desk' }].map(writeAddress)).toEqual(['?theme=dark', '?guide&theme=dark', '?mine&theme=dark', '?scenario=region&theme=dark', '?session=try-1&role=/desk&theme=dark'])
    expect(viewAddress('map', 'try-1', '/desk')).toBe('/views/map/?session=try-1&role=/desk&theme=dark')
    // It is of the page and not of what the address shows.
    expect([readAddress('?guide&theme=dark'), readAddress('?theme=dark')]).toEqual([{ guide: true }, {}])
  } finally { page.document = before }
})

test('while the server is away a look is sent again until it is answered, and a request only once', async () => {
  let left = 2, sent = 0
  const said: boolean[] = [], post = async (): Promise<string> => { sent += 1; if (left-- > 0) throw new Error('away'); return JSON.stringify({ done: true, seen: [] }) }
  const messages = createMessages(post, { wait: async () => undefined, away: is => { said.push(is) } })
  expect(await messages.list({ do: 'look' })).toMatchObject({ done: true })
  expect([sent, said]).toEqual([3, [true, true, false]])
  left = 1, sent = 0
  expect(await take(messages, 'try-1', '/desk')).toMatchObject({ done: false, because: 'server' })
  expect(sent).toBe(1)
})
