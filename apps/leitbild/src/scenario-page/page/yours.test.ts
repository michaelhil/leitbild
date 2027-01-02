// All that is one's own: what shows and in which order, what is said of each, whom it puts out, and many requests of the bin at once.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { type Answer, type Definition, type ListedOwn, checkMessage } from '@leitbild/scenario'
import { createMessages } from './messages.ts'
import { type Choice, type InBin, type Own, asInBin, asOwn, asksEach, detailsInBin, detailsOf, doneInWords, isForThem, isSession, isTheirs, liesInBin, newest, numbersInWords, putsOutInWords, shownOf, skippedInWords } from './yours.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const NOW = Date.UTC(2026, 11, 31, 12), before = (days: number): string => `${new Date(NOW - days * 24 * 3600 * 1000).toISOString().slice(0, 19)}Z`
const definitions = new Map<string, Definition>([['region', { form: 'definition/1', name: 'region', means: 'It is region.', parameters: { label: { is: 'A region', means: 'what it is called' } } }]])
const listed: readonly ListedOwn[] = [
  { name: '7kq2-aaaa', scenario: 'region', is: 'running', roles: ['/desk'], may: 'in charge', bytes: 2_000_000, last: before(0), others: 2 },
  { name: '7kq2-bbbb', scenario: 'harbour', is: 'resting', roles: [], may: 'in charge', bytes: 40_000, last: before(9), others: 0, 'bin at': '2027-01-20T12:00:00Z' },
  { name: '7kq2-cccc', scenario: 'region', is: 'resting', roles: ['/crew'], may: 'use', bytes: 500, last: before(3), others: 1 },
  { name: 'agent/one/my region#3', means: 'Before the storm', bytes: 900_000, last: before(20) },
]
const all = listed.map(one => asOwn(one, definitions)), [running, resting, another, kept] = all as [Own, Own, Own, Own]

test('each has a name in words, and the name by which the bin takes it: what was kept goes with all its numbers', () => {
  expect(all.map(({ called, under }) => [called, under])).toEqual([['A region', 'session/7kq2-aaaa'], ['harbour', 'session/7kq2-bbbb'], ['A region', 'session/7kq2-cccc'], ['my region', 'agent/one/my region']])
  expect([all.map(isSession), all.map(isTheirs)]).toEqual([[true, true, true, false], [true, true, false, true]])
})

test('the list is narrowed by words and by how long it was not used, and sorted; the front shows the few used last', () => {
  const shows = (choice: Partial<Choice>): readonly string[] => shownOf(all, { words: '', days: null, order: 'latest', ...choice }, NOW).map(({ name }) => name.slice(-4))
  expect(shows({})).toEqual(['aaaa', 'cccc', 'bbbb', 'on#3'])
  expect(shows({ order: 'earliest' })).toEqual(['on#3', 'bbbb', 'cccc', 'aaaa'])
  expect(shows({ order: 'largest' })).toEqual(['aaaa', 'on#3', 'bbbb', 'cccc'])
  expect(shows({ order: 'name' })).toEqual(['aaaa', 'cccc', 'bbbb', 'on#3'])
  // How long is for whoever reads to say, and nothing is left out before they do.
  expect([shows({ days: 7 }), shows({ days: 0 }).length, shows({ days: 9, words: 'STORM' })]).toEqual([['bbbb', 'on#3'], 4, ['on#3']])
  expect([shows({ words: 'region crew' }), shows({ words: 'nothing of this' })]).toEqual([['cccc'], []])
  expect(newest(listed.filter(isSession), 2).map(({ name }) => name)).toEqual(['7kq2-aaaa', '7kq2-cccc'])
})

test('of each it is said who is in it, whose it is, and when it goes into the bin by itself, where the answer says so', () => {
  expect(detailsOf(running)).toEqual(['7kq2-aaaa', 'you have /desk', '2 other people have a role in it'])
  expect(detailsOf(resting)).toEqual(['7kq2-bbbb', expect.stringMatching(/^goes into the bin by itself on .*2027.* if nobody comes to it$/)])
  expect(detailsOf(another)).toEqual(['7kq2-cccc', 'you have /crew', '1 other person has a role in it', 'somebody else is in charge of it'])
  expect(detailsOf(kept)).toEqual(['Before the storm', 'number 3, with those kept before it under this name'])
})

test('it is asked once only where somebody else has a role, with how many are put out', () => {
  expect(putsOutInWords([resting, kept])).toBeUndefined()
  expect(putsOutInWords([running])).toBe('2 other people have a role in this session, and are put out.')
  expect(putsOutInWords([{ others: 1 }, resting, kept])).toBe('1 other person has a role in 1 of these 3, and is put out.')
})

test('of what lies in the bin it is said how it came there, and when it is gone, where the answer says so', () => {
  const session = (by?: string): InBin => asInBin({ name: 'session/7kq2-aaaa', scenario: 'region', bytes: 10, since: before(1), ...(by === undefined ? {} : { by }) }, definitions)
  expect([undefined, 'person one', 'person two', 'ai ada for one'].map(by => detailsInBin(session(by), 'one')[1])).toEqual(['went there by itself: nobody had come to it for long', 'laid there by you', 'laid there by another person who is in charge of it', 'laid there by the AI ada'])
  // Who this person is may not be known: then it is not said that it was somebody else.
  expect(detailsInBin(session('person one'), undefined)).toEqual(['7kq2-aaaa', 'laid there by a person'])
  const away = asInBin({ name: 'agent/one/my region', means: 'Before the storm', bytes: 10, since: before(1), 'gone at': '2027-01-06T12:00:00Z' }, definitions)
  expect([away.called, away.under]).toEqual(['my region', 'agent/one/my region'])
  // A session of something kept goes by the name it was kept under, not by the label of what it was kept from, also where that lies in the bin itself.
  const of = { name: 'session/7kq2-dddd', scenario: 'agent/one/my region#3', bytes: 10, since: before(1) }, its: Definition = { form: 'definition/1', name: 'agent/one/my region', means: 'm', parameters: { label: { is: 'A region', means: 'm' } } }
  expect([asInBin(of, definitions).called, asInBin(of, new Map([[of.scenario, its]])).called]).toEqual(['my region', 'my region'])
  expect(detailsInBin(away, 'one')).toEqual(['Before the storm', expect.stringMatching(/^gone for good on .*2027/)])
})

test('many are asked for one by one, four at a time, and a refusal stops none of the others', async () => {
  const sent: string[] = [], refusal: Answer = { done: false, why: 'This server holds no more sessions.', instead: 'Take away those you do not need.', because: 'limit' }
  let under = 0, most = 0, told = 0
  const messages = createMessages(async text => {
    const message = JSON.parse(text) as { readonly name: string }
    expect(checkMessage(message).faults).toBeUndefined()
    sent.push(message.name), under += 1, most = Math.max(most, under)
    await Bun.sleep(1)
    under -= 1
    return JSON.stringify(['session/try-0', 'session/try-7'].includes(message.name) ? refusal : { done: true })
  })
  const of = Array.from({ length: 10 }, (_, at) => ({ under: `session/try-${at}`, called: `Try ${at}` }))
  const became = await asksEach(messages, of, 'bring back', () => { told += 1 })
  expect([sent.toSorted(), most, told]).toEqual([of.map(each => each.under), 4, 10])
  expect(became.done).toEqual(of.filter((_, at) => at !== 0 && at !== 7).map(each => ({ ...each, answer: { done: true } })))
  expect(became.refused).toEqual([{ ...of[0]!, answer: refusal }, { ...of[7]!, answer: refusal }])
  expect([doneInWords(became), doneInWords({ action: 'take out', done: [{ ...of[1]!, answer: { done: true, told: 'It lies in the bin for 7 days.' } }], refused: [] })]).toEqual(['8 are back.', 'Try 1: It lies in the bin for 7 days.'])
})

test('of everything on the server it is said whose each is, all of it can go, and only whoever looks after the server brings back what they laid there', async () => {
  const whose = { person: 'visitor-7kq2', called: 'Kari' }, its = asOwn({ ...listed[2]!, may: undefined as never, roles: [], whose }, definitions), plan = asOwn({ name: 'agent/visitor-9abc/plan#40', bytes: 5, last: before(1), numbers: 40, whose: { person: 'visitor-9abc' } }, definitions)
  expect([its, plan].map(isTheirs)).toEqual([true, true])
  expect(detailsOf(its)).toEqual(['of Kari (7kq2)', '7kq2-cccc', '1 other person has a role in it'])
  expect(detailsOf(plan)).toEqual(['of a visitor (9abc)', '40 numbers under this name'])
  expect(shownOf([its, plan], { words: '9abc', days: null, order: 'latest' }, NOW)).toEqual([plan])
  const lies = { name: 'session/7kq2-aaaa', scenario: 'region', bytes: 10, since: before(1), by: 'administrator' }
  expect([liesInBin(lies), liesInBin(listed[0]!), isForThem(lies), isForThem({ ...lies, whose })]).toEqual([true, false, false, true])
  expect(detailsInBin(asInBin(lies, definitions), 'one')[1]).toContain('only they bring it back')
  const numbers = (tells: object): readonly string[] => numbersInWords({ done: true, tells } as Answer)
  expect(numbers({ running: 2, resting: 1, 'in the bin': 0, 'cannot be read': 0, 'memory in use': 2_000_000, 'disk free': 5_000_000_000 })).toEqual(['2 running', '1 resting', '0 in the bin', '2 MB of memory in use', '5 GB of the disk free'])
  expect(numbers({ 'cannot be read': 1 })).toEqual(['1 session that cannot be read'])
  const skipped = (tells: object) => skippedInWords({ done: true, tells } as Answer), why = 'cannot be read by this release of the server'
  expect([skipped({}), skipped({ 'kept and skipped': 0 })]).toEqual([undefined, undefined])
  expect(skipped({ 'kept and skipped': 1, skipped: { 'agent/one/a#1': why } })).toEqual({ says: 'One kept file was skipped when the server last cleared away, and is left as it is.', each: [`agent/one/a#1 ${why}.`] })
  expect(skipped({ 'kept and skipped': 3, skipped: { 'agent/one/a#1': why } })?.each.at(-1)).toBe("And 2 more: the server's log names them.")
  const drawn = (part: { default: Parameters<typeof render>[0] }, props: object): string => render(part.default, { props: props as never }).body, nothing = async (): Promise<void> => undefined, given = { now: NOW, busy: false }
  const list = drawn(await import('./YourList.svelte') as never, { ...given, all: [its, plan], ofAll: true, looks: nothing, laysInBin: nothing })
  expect([list.split('type="checkbox"').length - 1, list.includes('<a ')]).toEqual([2, false])
  const bin = (more: object, one: object): readonly boolean[] => { const text = drawn(await_bin, { ...given, all: [asInBin({ ...lies, ...one }, definitions)], me: 'one', asksFor: nothing, ...more }); return [text.includes('Bring back'), text.includes('End for good')] }
  const await_bin = await import('./YourBin.svelte') as never
  expect([bin({}, {}), bin({ ends: false }, { whose }), bin({}, { whose })]).toEqual([[false, true], [true, false], [true, true]])
})

test('what one cannot lay in the bin has no tick, and what was kept cannot be ended', async () => {
  const drawn = (part: { default: Parameters<typeof render>[0] }, props: object): string => render(part.default, { props: props as never }).body.replace(/<!--[\s\S]*?-->/g, '')
  const nothing = async (): Promise<void> => undefined, given = { now: NOW, busy: false }
  const list = drawn(await import('./YourList.svelte') as never, { ...given, all, looks: nothing, laysInBin: nothing }), rows = list.split('<li').slice(1)
  expect(rows.map(row => row.includes('type="checkbox"'))).toEqual([true, false, true, true])
  expect(rows[1]).toContain('somebody else is in charge of it')
  const inBin = [asInBin({ name: 'session/7kq2-aaaa', scenario: 'region', bytes: 10, since: before(1) }, definitions), asInBin({ name: 'agent/one/my region', means: 'Before the storm', bytes: 10, since: before(1) }, definitions)]
  const bin = drawn(await import('./YourBin.svelte') as never, { ...given, all: inBin, me: 'one', asksFor: nothing }).split('<li').slice(1)
  expect(bin.map(row => [row.includes('Bring back'), row.includes('End for good')])).toEqual([[true, true], [true, false]])
})
