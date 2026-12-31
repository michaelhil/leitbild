// The assistant beside a session: where it is offered, which conversation is found, when its answer is read, and how all of it is drawn.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { type Answer, type Definition, type Refused, definitionsInMemory, startSession } from '@leitbild/scenario'
import { readAddress, writeAddress } from './address.ts'
import { type Its, NOTHING, blocksOf, cardsOf, createAsking, joined, newestOf, offersAsking, pauseAfter, toAskAgain, underOf } from './asking.ts'
import { type Conversation, type Listed, type Said, conversationsAt } from './conversations.ts'
import { createMessages } from './messages.ts'
import { type RoleHere, forAnother, rolesOf, toChoose } from './scenarios.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const SESSION = 'try-1', AT = '2026-01-01T10:00:00.000Z'
const said = (n: number, by: Said['by'], words: string, more: Partial<Said> = {}): Said => ({ n, by, words, at: AT, ...more })
const listed = (name: string, more: Partial<Listed> = {}): Listed => ({ name, title: name, is: 'waiting', at: AT, n: 0, session: SESSION, ...more })
const refused = (because: Refused['because'], why = 'No.', instead = 'Wait.'): Refused => ({ done: false, because, why, instead })
const AWAY = refused('server')
const role = (name: string, of: string, more: Partial<RoleHere> = {}): RoleHere => ({ name, of, means: '', for: ['person'], take: true, full: false, ...more })
/** What was asked for and is answered is heard after some turns of the program. */
const settles = async (): Promise<void> => { for (let i = 0; i < 20; i += 1) await Promise.resolve() }

/** A panel with no page: a server of one's own, a clock that goes on when it is told to, and what was asked. */
const panel = () => {
  const on = { conversations: [] as Conversation[], isGone: false, isAway: false, refuses: undefined as Refused | undefined, hearsAndIsLost: false, time: Date.parse(AT) }, asked: string[] = [], sent: object[] = [], told: Its[] = []
  let waits: { readonly at: number; readonly does: () => void } | undefined
  const put = (one: Conversation): void => { on.conversations = [...on.conversations.filter(({ name }) => name !== one.name), one] }
  const asking = createAsking({
    session: SESSION, now: () => on.time, isAway: () => on.isAway, tell: its => { told.push(its) },
    later: (milliseconds, does) => { const one = { at: on.time + milliseconds, does }; waits = one; return () => { if (waits === one) waits = undefined } },
    conversations: {
      all: async () => { asked.push('all'); return on.isGone ? undefined : on.conversations },
      read: async (name, since = 0) => {
        asked.push(`read ${name} since ${since}`)
        const one = on.conversations.find(each => each.name === name)
        return on.isGone ? AWAY : one === undefined ? refused('name', 'You have no conversation of this name.') : { done: true, conversation: { ...one, said: one.said.filter(({ n }) => n > since) } }
      },
      say: async (words, more = {}) => {
        asked.push('say'), sent.push({ words, ...more })
        if (on.isGone) return AWAY
        if (on.refuses !== undefined) return on.refuses
        const before = on.conversations.find(({ name }) => name === more.name), n = (before?.said.length ?? 0) + 1, one: Conversation = { ...listed(more.name ?? 'new00000'), is: 'answering', n, said: [...before?.said ?? [], said(n, 'person', words)] }
        put(one)
        return on.hearsAndIsLost ? AWAY : { done: true, conversation: { ...one, said: one.said.slice(-1) } }
      },
      end: async name => { asked.push(`end ${name}`); if (on.isGone) return AWAY; on.conversations = on.conversations.filter(one => one.name !== name); return { done: true } },
    },
  })
  return {
    on, asked, sent, asking, put, its: () => told.at(-1) ?? NOTHING, isWaiting: () => waits !== undefined,
    /** So many seconds pass, and all that was to be done in them is done. */
    passes: async (seconds: number): Promise<void> => {
      const until = on.time + seconds * 1000
      while (waits !== undefined && waits.at <= until) { const { at, does } = waits; waits = undefined, on.time = at; does(); await settles() }
      on.time = until
    },
    answers: (words: string, more: Partial<Said> = {}): void => { const one = on.conversations.at(-1)!; put({ ...one, is: 'waiting', n: one.n + 1, said: [...one.said, said(one.n + 1, 'assistant', words, more)] }) },
  }
}
const drawn = async (its: Its, open = true): Promise<string> => {
  const { default: AskPanel } = await import('./AskPanel.svelte') as { default: Parameters<typeof render>[0] }
  return render(AskPanel, { props: { its, open, says: async () => true, ends: async () => undefined, closes: () => undefined } as never }).body.replace(/<!--[\s\S]*?-->/g, '')
}

test('it is offered only where the session has a place of that definition and the assistant answers', async () => {
  let looks = 0
  const at = (all: readonly Listed[] | undefined) => ({ all: async () => { looks += 1; return all } })
  for (const of of ['people/assistant', 'people/assistant#3']) expect(await offersAsking([role('/helper', of)], at([]))).toBe(true)
  expect(await offersAsking([role('/helper', 'people/assistant')], at(undefined))).toBe(false)
  looks = 0
  // By its definition and not by its name; and without a place nobody is asked.
  expect(await offersAsking([role('/assistant', 'people/desk'), role('/x', 'people/assistant/other')], at([]))).toBe(false)
  expect(looks).toBe(0)
})

test('the place of the assistant is offered to no person, neither to take nor in a link, and is told with its definition', async () => {
  const definition = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: `It is ${name}.`, ...more })
  const written = [
    definition('people/assistant', { role: { for: ['ai'], sees: ['.'], requests: [], changes: [] } }), definition('try/desk', { role: { for: ['person'], sees: ['.'] } }), definition('try/other', { role: { for: ['ai'], sees: ['.'] } }),
    definition('region', { session: {}, contains: { assistant: { of: 'people/assistant' }, desk: { of: 'try/desk' }, other: { of: 'try/other' } } }),
  ]
  const { session } = await startSession({ definitions: definitionsInMemory(written), name: SESSION, by: 'person one', scenario: 'region' })
  const messages = createMessages(async text => { const message = JSON.parse(text); return JSON.stringify(message.do === 'look at definitions' ? refused('name') : await session!.send('person one', message) as Answer) })
  const roles = await rolesOf(messages, await messages.list({ do: 'look', session: SESSION }), undefined)
  expect(await offersAsking(roles, { all: async () => [] })).toBe(true)
  // Another role that is for AIs alone is told, and no other person is asked into it.
  expect([toChoose(roles), forAnother(roles, [])].map(some => some.map(({ name }) => name).sort())).toEqual([['/desk', '/other'], ['/desk']])
  await session!.send('person one', { do: 'request', session: SESSION, component: '/', action: 'end' })
})

test('the address opens the panel of a session, and keeps it with all else it says', () => {
  const address = { session: SESSION, role: '/desk', view: 'scenario', inside: '/van/cab', ask: true } as const
  expect(writeAddress(address)).toBe('?session=try-1&role=/desk&view=scenario&inside=/van/cab&ask')
  expect(readAddress(writeAddress(address))).toEqual(address)
  expect(readAddress('?ask')).toEqual({})
  expect(readAddress('?scenario=region&ask')).toEqual({ scenario: 'region' })
})

test('the newest conversation of this session is found, and none of another session or of none', () => {
  const { session: _, ...ofNone } = listed('c', { at: '2026-01-01T13:00:00.000Z' })
  expect(newestOf([listed('a'), listed('b', { at: '2026-01-01T11:00:00.000Z' }), ofNone, listed('d', { at: '2026-01-01T12:00:00.000Z', session: 'try-2' })], SESSION)?.name).toBe('b')
  expect(newestOf([ofNone], SESSION)).toBeUndefined()
})

test('the words go with the session, and the next ones with the conversation; the answer is read from where it was read to', async () => {
  const { on, asked, sent, asking, its, passes, answers, isWaiting } = panel()
  asking.opens()
  expect(its().does).toBe('looks')
  await settles()
  expect(its()).toMatchObject({ does: 'nothing', said: [] })
  expect(await asking.says('What is going on here?')).toBe(true)
  expect(its()).toMatchObject({ does: 'waits', name: 'new00000', since: on.time })
  // One thing at a time.
  expect(await asking.says('And now?')).toBe(false)
  answers('It runs.')
  await passes(1)
  expect(its()).toMatchObject({ does: 'nothing', since: undefined })
  expect(its().said.map(({ words }) => words)).toEqual(['What is going on here?', 'It runs.'])
  expect(asked.at(-1)).toBe('read new00000 since 1')
  expect(isWaiting()).toBe(false)
  await asking.says('And now?')
  expect(sent).toEqual([{ words: 'What is going on here?', session: SESSION }, { words: 'And now?', name: 'new00000', session: SESSION }])
  expect(await asking.says('  ')).toBe(false)
})

test('an answer is read each second, after half a minute each third, and not at all while nobody looks', async () => {
  expect([0, 29_999, 30_000].map(pauseAfter)).toEqual([1_000, 1_000, 3_000])
  const { on, asked, asking, its, passes, answers, isWaiting } = panel(), reads = () => asked.filter(one => one.startsWith('read')).length
  await asking.says('Why?')
  await passes(30)
  expect(reads()).toBe(30)
  await passes(30)
  expect(reads()).toBe(40)
  on.isAway = true
  await passes(60)
  expect(reads()).toBe(40)
  // The answer was made meanwhile. It is there as soon as somebody looks.
  answers('So.')
  on.isAway = false
  asking.shown()
  await settles()
  expect(its()).toMatchObject({ does: 'nothing' })
  expect(its().said.at(-1)?.words).toBe('So.')
  // Whoever leaves the page asks nothing more.
  await asking.says('Why?')
  asking.goes()
  expect(isWaiting()).toBe(false)
})

test('a page that is opened again finds the conversation, also while it is being answered', async () => {
  const { on, asking, its, put, passes, answers } = panel()
  put({ ...listed('old00000'), said: [said(1, 'person', 'Before')] })
  put({ ...listed('here0000', { at: '2026-01-01T10:00:05.000Z', is: 'answering', n: 1 }), said: [said(1, 'person', 'Why?')] })
  on.time += 12_000
  asking.opens()
  await settles()
  // Since the words were said, and not since this page was opened.
  expect(its()).toMatchObject({ does: 'waits', name: 'here0000', since: Date.parse(AT) })
  answers('So.')
  await passes(1)
  expect(its().said.map(({ words }) => words)).toEqual(['Why?', 'So.'])
})

test('a lost connection is tried again quietly, said when it lasts, and forgotten when it is back', async () => {
  const { on, asking, its, passes } = panel()
  await asking.says('Why?')
  on.isGone = true
  await passes(9)
  expect(its()).toMatchObject({ does: 'waits' })
  expect(its().lost).toBe(false)
  await passes(4)
  expect(its()).toMatchObject({ does: 'waits', lost: true })
  expect(await drawn(its())).toContain('The connection to the assistant is lost. It is tried again by itself.')
  on.isGone = false
  await passes(3)
  expect(its()).toMatchObject({ does: 'waits', lost: false })
})

test('a refusal is said in words, and the words are not taken', async () => {
  const { on, asking, its } = panel()
  on.refuses = refused('role', 'This session has no place for the assistant.', 'Ask in another session.')
  expect(await asking.says('Why?')).toBe(false)
  expect(its()).toMatchObject({ does: 'nothing', wrong: 'This session has no place for the assistant. Ask in another session.' })
  expect(await drawn(its())).toMatch(/role="alert"[^>]*>This session has no place for the assistant\. Ask in another session\.</)
  on.refuses = undefined, on.isGone = true
  expect(await asking.says('Why?')).toBe(false)
  expect(its().wrong).toBe('The assistant does not answer just now. Try again in a moment.')
  // The next try takes the old refusal away.
  on.isGone = false
  expect(await asking.says('Why?')).toBe(true)
  expect(its().wrong).toBeUndefined()
})

test('words that arrived although no answer came back are not said twice', async () => {
  const { on, sent, asking, its } = panel()
  on.hearsAndIsLost = true
  expect(await asking.says('Why?')).toBe(true)
  expect(its()).toMatchObject({ does: 'waits', name: 'new00000', wrong: undefined })
  expect(sent).toHaveLength(1)
})

test('a conversation that is ended is gone here, and one that was ended elsewhere is said to be', async () => {
  const { on, asked, asking, its, passes, isWaiting } = panel()
  await asking.says('Why?')
  // Also while it is being answered.
  await asking.ends()
  expect(asked).toContain('end new00000')
  expect(its()).toMatchObject({ does: 'nothing', name: undefined, said: [], wrong: undefined })
  expect(isWaiting()).toBe(false)
  await asking.says('Why?')
  on.conversations = []
  await passes(1)
  expect(its()).toMatchObject({ does: 'nothing', name: undefined, said: [], wrong: 'This conversation has ended. Your next words begin a new one.' })
})

test('what came of a conversation is joined by its numbers, each once and none left out', () => {
  const one = said(1, 'person', 'a'), two = said(2, 'assistant', 'b'), three = said(3, 'person', 'c')
  expect(joined([one], [one, two, three])).toEqual([one, two, three])
  expect(joined([one], [three])).toEqual([one])
})

test('an answer is cut into paragraphs and lists', () => {
  expect(blocksOf('Two lines\nof one paragraph.\n\nAnother:\n- one\n  goes on\n\n- two\nThen -5 MW.')).toEqual([
    { text: 'Two lines\nof one paragraph.' }, { text: 'Another:' }, { items: ['one\ngoes on', 'two'] }, { text: 'Then -5 MW.' },
  ])
  expect(blocksOf('')).toEqual([])
})

test('an answer is drawn as text and never as HTML, with who said what', async () => {
  const bad = '<img src=x onerror=alert(1)>', html = await drawn({ ...NOTHING, name: 'a', said: [said(1, 'person', bad), said(2, 'assistant', `${bad}\n- ${bad}`, { read: [bad] })] })
  expect(html).not.toContain('<img')
  expect(html.split('&lt;img')).toHaveLength(5)
  expect(html).toContain('>You</p>')
  expect(html).toContain('>Assistant</p>')
})

test('under an answer stands what it requested and read, folded where it is more than two', async () => {
  const tried = { session: SESSION, component: '/exercise/studies', action: 'screen outages', done: true }, not = { ...tried, done: false, why: 'The grid is dark.' }
  expect(underOf({ requested: [tried, not] })).toEqual({ lines: ['Requested “screen outages” of /exercise/studies: done.', 'Requested “screen outages” of /exercise/studies: refused. The grid is dark.'], sum: undefined })
  expect(underOf({ requested: [tried], read: ['world/a.md', 'world/b.md'] })).toMatchObject({ sum: 'What it did for this: 1 request, 2 documents' })
  expect(underOf({})).toEqual({ lines: [], sum: undefined })
  const html = async (more: Partial<Said>) => drawn({ ...NOTHING, said: [said(1, 'person', 'Why?'), said(2, 'assistant', 'So.', more)] })
  expect(await html({ requested: [tried, not] })).not.toContain('<details')
  expect(await html({ requested: [tried, not], read: ['world/a.md'] })).toContain('<details')
})

test('a card that an answer put stands in plain sight as text, with a way to it, and one that was refused only among what it requested', async () => {
  const put = { session: SESSION, component: '/proposals/box', action: 'propose', done: true, card: 'Close <b>the</b> breaker' }, { card: _, ...plain } = put, not = { ...plain, done: false, why: 'Five wait already.' }
  const words = 'It put a card to you: Close <b>the</b> breaker. Nothing of it happens without your yes.'
  expect(cardsOf({ requested: [put, not] })).toEqual([words])
  // A title that ends with its own full stop gets no second one.
  expect(cardsOf({ requested: [{ ...put, card: 'Close it.' }] })).toEqual(['It put a card to you: Close it. Nothing of it happens without your yes.'])
  expect([cardsOf({}), cardsOf({ requested: [plain] })]).toEqual([[], []])
  // Nothing says "done" of a card that waits.
  expect(underOf({ requested: [put, not] }).lines).toEqual(['Requested “propose” of /proposals/box: refused. Five wait already.'])
  const html = await drawn({ ...NOTHING, said: [said(1, 'person', 'Close it.'), said(2, 'assistant', 'A card waits.', { requested: [put], read: ['a.md', 'b.md', 'c.md'] })] })
  expect(html).not.toContain('<b>')
  // Before what is folded, and not in it.
  expect(html.indexOf('It put a card to you: Close &lt;b>the&lt;/b> breaker.')).toBeGreaterThan(0)
  expect(html.indexOf('It put a card to you')).toBeLessThan(html.indexOf('<details'))
  expect(html).toContain('To the card</button>')
  expect(await drawn({ ...NOTHING, said: [said(1, 'person', 'Why?'), said(2, 'assistant', 'So.')] })).not.toContain('To the card')
})

test('an answer that did not come is said, with a way to ask again', async () => {
  const question = said(1, 'person', 'Why?'), failed: Its = { ...NOTHING, name: 'a', said: [question, said(2, 'assistant', '', { failed: 'it took longer than 600 seconds' })] }, unanswered: Its = { ...NOTHING, name: 'a', said: [question], unanswered: true }
  expect([failed, unanswered, { ...unanswered, does: 'waits' as const }, { ...NOTHING, said: [question, said(2, 'assistant', 'So.')] }].map(toAskAgain)).toEqual(['Why?', 'Why?', undefined, undefined])
  expect(await drawn(failed)).toContain('No answer came: it took longer than 600 seconds.')
  for (const its of [failed, unanswered]) expect(await drawn(its)).toContain('Ask again</button>')
  expect(await drawn(unanswered)).toContain('No answer came')
})

test('with nothing said there are questions to press; while it looks the field keeps its place, the seconds are seen and not told', async () => {
  expect(await drawn(NOTHING)).toContain('What is going on here?</button>')
  expect(await drawn(NOTHING, false)).toMatch(/<aside[^>]* hidden/)
  const html = await drawn({ does: 'waits', name: 'a', said: [said(1, 'person', 'Why?')], since: Date.now() - 12_300 })
  expect(html).not.toContain('What is going on here?')
  expect(html).toMatch(/<p[^>]*aria-hidden="true"[^>]*>It looks … 12 s</)
  expect(html).toMatch(/<p[^>]*role="status"[^>]*>It looks …</)
  expect(html).toMatch(/<textarea[^>]* readonly/)
  expect(await drawn(NOTHING)).not.toMatch(/<textarea[^>]* readonly/)
})

test('the panel says that it changes nothing by itself and can be wrong', async () => {
  const html = await drawn(NOTHING)
  for (const words of ['changes nothing by itself', 'It can be wrong: the numbers on the page decide.', 'Back to the session']) expect(html).toContain(words)
})

test('the address of the conversations gives their session on', async () => {
  const all = [listed('a')], at = conversationsAt('/conversations', async () => Response.json({ done: true, conversations: all }))
  expect(newestOf(await at.all() ?? [], SESSION)?.name).toBe('a')
})
