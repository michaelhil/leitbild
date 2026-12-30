// Nothing is done that no person said yes to, and what they said yes to is done once: whoever presses, whenever, and whatever became of the
// session in between.
import { expect, test } from 'bun:test'
import { type Data, type EngineCode, type Named, type Read, type Requested, checkEngine, definitionsInMemory, isRefusal } from '@leitbild/scenario'
import { type Said, begin, define, onDisk, start } from '../test-region.ts'
import type { Card } from './card.ts'
import { engine } from './engine.ts'

const own = await Promise.all([...new Bun.Glob('**/*.json').scanSync({ cwd: `${import.meta.dir}/definitions` })].map(file => Bun.file(`${import.meta.dir}/definitions/${file}`).json())) as readonly Said[]
/** Goes where it is sent: what is sent holds a name. */
const crews: EngineCode = () => ({ compute: () => ({}), carryOut: ({ component, with: sent }) => ({ done: true, variables: { [component]: { 'goes to': sent.to! } } }) })
const more: readonly Said[] = [...own,
  define('try/crews', 'Moves the crews beside it.', { engine: { code: 'crews', moves: ['try/crew'] } }),
  define('try/crew', 'A crew.', { variables: { 'goes to': { sort: 'name', means: 'where it goes' } }, actions: { send: { means: 'send it', with: { to: { sort: 'name', means: 'where to' } } } } }),
  define('try/town', 'A part of the region with a crew of its own.', { contains: { crews: { of: 'try/crews' }, crew: { of: 'try/crew' }, hall: { of: 'try/part' }, cellar: { of: 'try/part' } } }),
]
const code = { proposals: engine, crews }
/** A part, a town, and somewhere the hand has no right to; an AI that may only propose, and two persons who may say yes. The time stands. */
const given = (hand: Said = { of: 'people/hand', role: { sees: ['unit', 'town/crew', 'town/hall'], requests: ['unit', 'town/crew'] } }, parameters: Said = {}): Said => ({
  unit: { of: 'try/part' }, other: { of: 'try/part' }, town: { of: 'try/town' }, hand,
  proposals: { of: 'people/proposals', parameters: { role: 'hand', ...parameters } },
  helper: { of: 'try/desk', role: { for: ['ai'], sees: ['unit', 'other', 'town', 'proposals'], requests: ['proposals/box'], changes: [] } }, second: { of: 'try/desk' },
})
type Begun = Awaited<ReturnType<typeof begin>>
const SAY = { component: '/unit', action: 'say', with: { words: 'Open the gate' } }
const handsOf = ({ session, look, act }: Begun) => {
  return {
    cards: async (): Promise<readonly Card[]> => ((await look('/proposals/cards')).seen!.variables!.cards as unknown as { readonly list: readonly Card[] }).list,
    propose: (step: Said = SAY, tried?: true) => session.request('ai bo', { from: '/helper', component: '/proposals/box', action: 'propose', with: { title: 'A step', why: 'You asked for it.', ...step } as Named<Data>, ...(tried && { tried }) }),
    yes: (card: number, tried?: true) => session.request('person one', { from: '/learner', component: '/proposals/cards', action: 'yes', with: { card }, ...(tried && { tried }) }),
    no: (card: number, why?: string) => act('/proposals/cards', 'no', { card, ...(why === undefined ? {} : { why }) }),
    /** What was requested of a component, by whom, and whether it was done. */
    asked: async (component: string, action: string) => (await look(component)).written!.filter(line => line.action === action).map(line => [line.by, (line.answer as { done: boolean }).done]),
  }
}
const comes = async (contains = given(), says: Said = { speed: 0 }) => {
  const one = await start(contains, { more, code, says })
  /** Everybody in their place, also after a rest or a step back. */
  const sit = async (): Promise<void> => { for (const [agent, component] of [['ai ada', '/assistant'], ['ai bo', '/helper'], ['person one', '/learner'], ['person two', '/second']] as const) await one.session.request(agent, { component, action: 'take' }) }
  await sit()
  return { ...one, ...handsOf(one), sit }
}
const BY_HAND = ['engine /proposals', true]

test('a card changes nothing; a yes has its step requested once, and what came of it stands on the card at once, though the time stands', async () => {
  const { propose, cards, yes, asked, at } = await comes()
  expect(await propose({ ...SAY, watch: 'What it last said.' })).toMatchObject({ done: true, told: expect.stringContaining('waits for a person\'s yes until 00:10:00') })
  const [card] = await cards()
  expect(card).toEqual({ number: expect.any(Number), title: 'A step', ...SAY, why: 'You asked for it.', watch: 'What it last said.', 'put at': 0, 'lapses at': 600, is: 'waits' })
  expect([(await at('/unit')).status, await asked('/unit', 'say')]).toEqual(['waits', []])
  expect(await yes(card!.number)).toMatchObject({ done: true })
  expect(await cards()).toEqual([{ ...card!, is: 'done', 'ended at': 0 }])
  expect([(await at('/unit')).status, await asked('/unit', 'say')]).toEqual(['Open the gate', [BY_HAND]])
  expect(await yes(card!.number)).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('it was done') })
  expect(await asked('/unit', 'say')).toHaveLength(1)
})

test('whoever may only propose cannot say yes or no, and cannot do the step', async () => {
  const { session, propose, cards, asked } = await comes()
  await propose()
  const card = (await cards())[0]!.number
  for (const sent of [{ component: '/proposals/cards', action: 'yes', with: { card } }, { component: '/proposals/cards', action: 'no', with: { card } }, SAY])
    expect(await session.request('ai bo', { from: '/helper', ...sent })).toMatchObject({ done: false, because: 'role' })
  // What was refused is written down too, as refused.
  expect([(await cards())[0]!.is, await asked('/unit', 'say')]).toEqual(['waits', [['ai bo', false]]])
})

test('of two persons who press yes at one moment the second is refused, and the step is requested once', async () => {
  const { session, propose, cards, asked } = await comes()
  await propose()
  const press = { component: '/proposals/cards', action: 'yes', with: { card: (await cards())[0]!.number } }
  const answers = await Promise.all([session.request('person one', { from: '/learner', ...press }), session.request('person two', { from: '/second', ...press }), session.request('person two', { from: '/second', ...press, action: 'no' })])
  expect(answers.map(({ done }) => done)).toEqual([true, false, false])
  expect(await asked('/unit', 'say')).toEqual([BY_HAND])
})

test('a card that is put between the reading and the pressing is not the one that is answered', async () => {
  const { propose, cards, yes, no, at } = await comes()
  await propose()
  const read = (await cards())[0]!.number
  await propose({ component: '/unit', action: 'open' })
  await yes(read)
  expect((await cards()).map(({ is }) => is)).toEqual(['done', 'waits'])
  expect(await at('/unit')).toMatchObject({ powered: true, status: 'Open the gate' })
  expect(await no((await cards())[1]!.number, ' Not now. ')).toMatchObject({ done: true })
  expect((await cards())[1]).toMatchObject({ is: 'declined', answer: 'Not now.', 'ended at': 0 })
  expect(await yes((await cards())[1]!.number)).toMatchObject({ done: false, why: expect.stringContaining('somebody said no') })
  expect(await yes(1)).toMatchObject({ done: false, why: expect.stringContaining('no card with this number') })
  expect(await at('/unit')).toMatchObject({ powered: true })
})

test('what is proposed is refused where it could not be done or read, and no card is put', async () => {
  const { propose, cards } = await comes()
  for (const [step, why] of [
    [{ component: '/gone', action: 'open' }, ''], [{ component: '/unit.status', action: 'open' }, ''], [{ component: '/unit', action: 'fly' }, 'offers no action "fly"'],
    [{ component: '/unit', action: 'set', with: { variables: { powered: false } } }, 'offers no action "set"'], [{ component: '/proposals/cards', action: 'yes', with: { card: 1 } }, 'not about the cards'],
    [{ ...SAY, title: ' ' }, 'no "title"'], [{ ...SAY, why: '' }, 'no "why"'], [{ ...SAY, title: 'long '.repeat(30) }, 'more than a few words'],
  ] as const) expect(await propose(step)).toMatchObject({ done: false, why: expect.stringContaining(why) })
  expect(await cards()).toEqual([])
})

test('at most five wait at once, and none twice for one step; a lapsed one makes room, and the last ten that are over stay', async () => {
  const { session, propose, cards, no } = await comes(given(undefined, { 'lapses after': 20 }), {}), say = (words: string) => propose({ ...SAY, with: { words } })
  for (const words of ['1', '2', '3', '4']) expect(await say(words)).toMatchObject({ done: true })
  expect(await say('2')).toMatchObject({ done: false, why: expect.stringContaining('waits already') })
  expect(await say('5')).toMatchObject({ done: true })
  expect(await say('6')).toMatchObject({ done: false, why: expect.stringContaining('no more than that') })
  await no((await cards())[1]!.number)
  expect(await say('2')).toMatchObject({ done: true })
  await session.pass(21)
  expect((await cards()).map(({ is, 'ended at': ended }) => [is, ended])).toEqual([['lapsed', 20], ['declined', 0], ...Array(4).fill(['lapsed', 20])])
  for (const words of ['a', 'b', 'c', 'd', 'e', 'f']) { await say(words); await no((await cards()).at(-1)!.number) }
  const stay = await cards()
  // The oldest to end went first: the declined one, and then the first that lapsed.
  expect([stay.length, stay.map(card => card.with.words)]).toEqual([10, ['3', '4', '5', '2', 'a', 'b', 'c', 'd', 'e', 'f']])
  expect(new Set(stay.map(({ number }) => number)).size).toBe(10)
})

test('a step that is refused says why on its card: by what carries it out, by the rights of the hand, and because nothing is there any more', async () => {
  const { act, propose, cards, yes, asked, at } = await comes()
  const last = async (step: Said, before?: () => Promise<unknown>) => { expect(await propose(step)).toMatchObject({ done: true }); await before?.(); expect(await yes((await cards()).at(-1)!.number)).toMatchObject({ done: true }); return (await cards()).at(-1) }
  expect(await last({ component: '/unit', action: 'close' })).toMatchObject({ is: 'refused', answer: expect.stringContaining('it is closed') })
  expect(await last({ component: '/other', action: 'open' })).toMatchObject({ is: 'refused', answer: expect.stringContaining('may not') })
  expect(await last({ component: '/town/hall', action: 'open' })).toMatchObject({ is: 'refused', answer: expect.stringContaining('may not request open') })
  expect([(await at('/other')).powered, (await at('/town/hall')).powered]).toEqual([true, true])
  // Data that do not fit are the session's to refuse.
  expect(await last({ ...SAY, with: { louder: true } })).toMatchObject({ is: 'refused', answer: expect.any(String) })
  // The same step again: its own answer counts, and not the one before.
  expect(await last({ component: '/unit', action: 'close' }, () => act('/unit', 'open'))).toMatchObject({ is: 'done' })
  expect(await asked('/unit', 'close')).toEqual([['engine /proposals', false], BY_HAND])
  expect(await last({ ...SAY, with: { words: 'Gone' } }, () => act('/unit', 'take out'))).toMatchObject({ is: 'refused', answer: expect.stringContaining('no component /unit') })
})

test('a name in what is sent is read from the scenario of the component, and one the hand does not see is refused on the card', async () => {
  const { propose, cards, yes, at } = await comes(), send = async (to: string) => { await propose({ component: '/town/crew', action: 'send', with: { to } }); await yes((await cards()).at(-1)!.number); return (await cards()).at(-1) }
  expect(await send('hall')).toMatchObject({ is: 'done', with: { to: 'hall' } })
  expect((await at('/town/crew'))['goes to']).toEndWith('hall')
  for (const to of ['cellar', '/town/cellar', '/nowhere']) expect(await send(to)).toMatchObject({ is: 'refused' })
  expect((await at('/town/crew'))['goes to']).toEndWith('hall')
})

test('without its hand nothing is proposed or done: where it is not there, may not be taken, or was taken out while a card waited', async () => {
  const none = await comes()
  await none.act('/hand', 'take out')
  expect(await none.propose()).toMatchObject({ done: false, why: expect.stringContaining('/hand is not there') })
  const persons = await comes(given({ of: 'people/hand', role: { for: ['person'], sees: ['unit'], requests: ['unit'] } })), gone = await comes()
  for (const one of [persons, gone]) {
    await one.propose()
    if (one === gone) expect(await one.act('/hand', 'take out')).toMatchObject({ done: true })
    await one.yes((await one.cards())[0]!.number)
    expect(await one.cards()).toMatchObject([{ is: 'refused', answer: expect.stringContaining('/hand') }])
    expect((await one.at('/unit')).status).toBe('waits')
  }
})

test('tried, a card and a yes answer as they would and change nothing', async () => {
  const { propose, cards, yes, asked, look } = await comes()
  expect(await propose(SAY, true)).toMatchObject({ done: true, told: expect.stringContaining('would wait') })
  expect(await cards()).toEqual([])
  await propose()
  const before = await cards()
  expect(await yes(before[0]!.number, true)).toMatchObject({ done: true, told: expect.stringContaining('would be requested') })
  expect([await cards(), await asked('/unit', 'say'), (await look('/hand')).written]).toEqual([before, [], []])
  expect(await yes(before[0]!.number)).toMatchObject({ done: true })
  expect(await asked('/unit', 'say')).toEqual([BY_HAND])
})

test('a session that is kept, rests or is set back goes on with its cards: nothing is requested by itself, nothing twice, and no number names two cards', async () => {
  const one = await comes(), keep = (name: string) => one.act('/', 'keep', { as: `agent/one/${name}`, means: 'For a test.' })
  await one.propose()
  const [first] = await one.cards()
  expect(await keep('it waits')).toMatchObject({ done: true })
  await one.yes(first!.number)
  expect(await keep('it is done')).toMatchObject({ done: true })
  await one.act('/unit', 'say', { words: 'Said since' })
  await one.session.rest()
  await one.sit()
  await one.session.pass(5)
  expect((await one.cards())[0]).toMatchObject({ number: first!.number, is: 'done' })
  expect((await one.at('/unit')).status).toBe('Said since')
  // In another session that goes on from there: the one that waited is answered there, the one that was done stays done.
  for (const [name, is] of [['it waits', 'waits'], ['it is done', 'done']] as const) {
    const other = await begin(one.definitions, `agent/one/${name}`, true, code), hands = handsOf(other)
    await other.session.pass(5)
    expect(await hands.cards()).toMatchObject([{ number: first!.number, is }])
    expect(await hands.yes(first!.number)).toMatchObject({ done: is === 'waits' })
    expect(await hands.cards()).toMatchObject([{ is: 'done' }])
  }
  // Set back to when it waited: what was done is undone with it, and it waits again. Another card gets another number than the one that is no more.
  await one.propose({ component: '/unit', action: 'open' })
  const lost = (await one.cards())[1]!.number
  expect(await one.act('/', 'set', { of: 'agent/one/it waits' })).toMatchObject({ done: true })
  await one.sit()
  expect([(await one.cards()).map(({ is }) => is), (await one.at('/unit')).status]).toEqual([['waits'], 'waits'])
  await one.propose({ component: '/unit', action: 'open' })
  expect((await one.cards())[1]!.number).toBeGreaterThan(lost)
  await one.yes(first!.number)
  expect((await one.cards()).map(({ is }) => is)).toEqual(['done', 'waits'])
  expect(await one.at('/unit')).toMatchObject({ status: 'Open the gate', powered: true })
})

test('kept and gone on with, it computes as the session that went on', async () => {
  const waits: Card = { number: 7, title: 'A step', ...SAY, why: 'It is time.', 'put at': 0, 'lapses at': 600, is: 'waits' }
  const contains = { ...given(undefined, { 'lapses after': 10 }), proposals: { of: 'people/proposals', parameters: { role: 'hand', 'lapses after': 10 }, contains: { cards: { variables: { cards: { list: [waits] } } } } } }
  const scenario = define('try/kept', 'For the check.', { contains: { region: { of: 'try/region' }, ...contains } }), quiet: EngineCode = () => ({ compute: () => ({}), carryOut: () => ({ done: true }) })
  const parts = [define('try/region', 'Moves the parts.', { engine: { code: 'quiet', moves: ['try/part'] } }), define('try/part', 'A part.', { actions: { say: { means: 'say something', with: { words: { sort: 'text', means: 'what' } } } } }), define('try/desk', 'A desk.', { role: { for: ['person', 'ai'] } })]
  expect(await checkEngine({ definitions: definitionsInMemory([...onDisk, ...more, ...parts, scenario]), code: { ...code, quiet }, scenario: 'try/kept', 'kept at': 5, further: 15, requests: [
    { time: 2, component: '/proposals/cards', action: 'yes', with: { card: 7 } },
    { time: 3, component: '/proposals/box', action: 'propose', with: { title: 'Again', ...SAY, why: 'It lapses.' } },
  ] })).toEqual([])
})

// What a session does not come to in its ordinary course is given to the code itself.
const card = (says: Partial<Card>): Card => ({ number: 7, title: 'A step', ...SAY, why: 'It is time.', 'put at': 0, 'lapses at': 600, is: 'waits', ...says })
const readWith = (list: readonly Card[], computedTo: number, requested: Read['requested'] = []): Read => ({
  engine: '/proposals', computedTo, requested, roles: ['/hand'],
  component: (name: string) => ({ '/proposals': { parameters: { role: '/hand', 'lapses after': 600 } }, '/proposals/cards': { variables: { cards: { list } } }, '/hand': {}, '/unit': { actions: ['say'] } } as Named<unknown>)[name],
}) as unknown as Read
const engineNow = async () => { const made = await engine({} as never); if (isRefusal(made)) throw new Error(made.why); return made }

test('a card whose time passed while nothing computed is lapsed when somebody says yes, and nothing is requested', async () => {
  const { carryOut } = await engineNow(), press = (action: string, at: number) => carryOut!({ component: '/proposals/cards', action, with: { card: 7 }, from: '/desk' } as Requested, readWith([card({})], at))
  for (const action of ['yes', 'no']) for (const at of [600, 900]) expect(await press(action, at)).toMatchObject({ done: false, why: expect.stringContaining('its time has passed') })
  expect(await press('yes', 599)).toMatchObject({ done: true, requests: [{ from: '/hand', ...SAY }] })
})

test('a card under way of which nothing is heard any more is never requested again: it says that nobody knows', async () => {
  const { compute, carryOut } = await engineNow(), under = readWith([card({ is: 'under way' })], 5)
  const gave = await compute(5, under) as unknown as { variables: Named<{ cards: { list: Card[] } }>; requests?: unknown }
  expect(gave.requests).toBeUndefined()
  expect(gave.variables['/proposals/cards']!.cards.list).toMatchObject([{ is: 'refused', 'ended at': 5, answer: expect.stringContaining('did not say') }])
  expect(await carryOut!({ component: '/proposals/cards', action: 'yes', with: { card: 7 }, from: '/desk' } as Requested, under)).toMatchObject({ done: false, why: expect.stringContaining('under way') })
  expect(await carryOut!({ component: '/proposals/box', action: 'propose', with: { title: 'Again', ...SAY, why: 'Once more.' }, from: '/helper' } as Requested, under)).toMatchObject({ done: false, why: expect.stringContaining('waits already') })
})
