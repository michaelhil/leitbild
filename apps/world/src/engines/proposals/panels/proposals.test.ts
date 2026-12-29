// The panel of the cards: a person reads what would be requested and not what the AI calls it, a card keeps its place, and a yes goes out once.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Answer, Data, Definition, Named } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { pageOf } from '../../../views/test/mounted.ts'
import type { Card } from '../card.ts'
import { type Said, answering, cameOf, cardsIn, drawnOf, earlierOf, fitsNow, isOpen, isOver, markOf, stepOf } from './proposals.ts'

const LINE: Definition = {
  form: 'definition/1', name: 't/line', means: 'A line.', variables: { is: { means: 'It.', sort: 'text' } },
  actions: {
    open: { means: 'Open its breakers.', loses: 'Nothing flows over it.' }, close: { means: 'Close its breakers.' },
    derate: { means: 'Let it carry less.', with: {
      to: { means: 'The share.', sort: 'number', unit: 'MW', limits: [0, 200] }, heat: { means: 'How warm.', sort: 'number', unit: 'K' }, beside: { means: 'The other.', sort: 'name' }, at: { means: 'Where.', sort: 'data' },
      soon: { means: 'At once.', is: true }, why: { means: 'Why.', sort: 'text' },
    } },
  },
  visuals: { text: { shows: { label: 'called' }, fits: { close: [{ when: { is: ['open'] } }] } } },
}
const held = (name: string, called: string): [string, Held] => [name, { name, of: 't/line#1', contains: [], variables: { called, is: 'closed' } }]
const seen = { all: new Map([held('/grid/a', 'Rana – Sjona'), held('/grid/b', 'Smibelg – Sjona')]), definitions: new Map([['t/line#1', LINE]]) }
const card = (number: number, more: Partial<Card> = {}): Card => ({ number, title: 'Make the grid safe', component: '/grid/a', action: 'open', with: {}, why: 'It is too full.', 'put at': 100, 'lapses at': 700, is: 'waits', ...more })
const derate = (sent: Named<Data>) => stepOf(card(1, { action: 'derate', with: sent }), seen), rowOf = (sent: Named<Data>, name: string) => derate(sent).sent.find(row => row.name === name)!
const clock = { time: 200, date: undefined }

test('the step is read from what is sent, and no number of it is rounded', () => {
  expect(stepOf(card(1), seen)).toEqual({ called: 'Rana – Sjona', isSeen: true, means: 'Open its breakers.', loses: 'Nothing flows over it.', sent: [], marks: [], raw: '/grid/a: open with {}' })
  for (const [to, says] of [[120, '120 MW'], [120.375, '120.375 MW'], [0.004, '0.004 MW'], [1e-7, '0.0000001 MW']] as const) expect(rowOf({ to }, 'to')).toEqual({ name: 'to', means: 'The share.', says })
  expect(rowOf({ heat: 593.15 }, 'heat').says).toBe('320 °C')
  // A name is read from where the component is, as the session reads it.
  expect(rowOf({ beside: 'b' }, 'beside')).toEqual({ name: 'beside', means: 'The other.', says: 'Smibelg – Sjona (/grid/b)' })
  // A place with more in it than a place is told whole.
  expect(rowOf({ at: { lon: 10, lat: 59, up: 20 } }, 'at').says).toBe('{"lon":10,"lat":59,"up":20}')
})
test('what the definition does not know, or does not allow, is there and marked, and so is what the AI left out', () => {
  expect(rowOf({ force: 'all of it' }, 'force')).toMatchObject({ says: '“all of it”', marked: expect.any(String) })
  for (const sent of [{ to: 900 }, { to: 'much' }, { to: null }, { beside: 'nobody' }, { constructor: 1 }] as unknown as Named<Data>[]) expect(rowOf(sent, Object.keys(sent)[0]!).marked).toBeString()
  expect(rowOf({}, 'soon')).toMatchObject({ says: 'yes', marked: expect.any(String) })
  expect(rowOf({}, 'why').says).toBe('not said')
  expect(stepOf(card(1, { component: '/other' }), seen)).toMatchObject({ called: '/other', isSeen: false, marks: [expect.any(String)] })
  expect(stepOf(card(1, { action: 'burn' }), seen).marks).toHaveLength(1); expect(stepOf(card(1, { action: 'constructor' }), seen).marks).toHaveLength(1)
  expect([fitsNow(card(1), seen), fitsNow(card(1, { action: 'close' }), seen)]).toEqual([true, false])
})

const ids = (drawn: ReturnType<typeof drawnOf>): readonly string[] => drawn.map(({ id }) => id)
test('a card that ends stays where it stood, one that comes stands below, and what had ended before is not put among them', () => {
  const first = drawnOf([], [card(1, { is: 'done' }), card(5), card(9)])
  expect(ids(first)).toEqual(['5', '9'])
  const then = [card(1, { is: 'done' }), card(5, { is: 'lapsed' }), card(9), card(12)], second = drawnOf(first, then)
  expect(ids(second)).toEqual(['5', '9', '12']); expect(second.map(isOver)).toEqual([true, false, false])
  expect(drawnOf(second, then)).toEqual(second)
  expect(ids(earlierOf(then, second))).toEqual(['1'])
  // Put away, it is among the earlier ones; one that waits is not put away.
  const third = drawnOf(second, then, new Set(['5', '9']))
  expect([ids(third), ids(earlierOf(then, third))]).toEqual([['9', '12'], ['5', '1']])
})
test('one the engine has let go of stays as it ended; one that the session was set back over is said to be gone, and waits anew where it does', () => {
  const ended = drawnOf(drawnOf([], [card(1)]), [card(1, { is: 'done' })]), later = Array.from({ length: 10 }, (_, i) => card(i + 2, { is: 'done' }))
  expect(drawnOf(ended, later)).toMatchObject([{ id: '1', gone: false }])
  expect(drawnOf(ended, [])).toMatchObject([{ id: '1', gone: true }]); expect(drawnOf(drawnOf([], [card(1)]), later)).toMatchObject([{ id: '1', gone: true }])
  const [before] = ended, [again] = drawnOf(ended, [card(1)], new Set(['1']))
  expect(isOpen(again!, 200)).toBe(true); expect(markOf(again!)).not.toBe(markOf(before!))
})
test('a card whose time has passed is not open, though its engine has not said so', () => {
  const [one] = drawnOf([], [card(1)])
  expect([isOpen(one!, 699), isOpen(one!, 700)]).toEqual([true, false])
  expect(cameOf(one!, { ...clock, time: 700 })).toContain('Nobody answered in time')
})
test('a yes sends the number of its card once, and again only after it was refused', async () => {
  const sent: unknown[] = [], waits: ((answer: Answer) => void)[] = []
  let said: ReadonlyMap<string, Said> = new Map()
  const answer = answering((component, action, data) => { sent.push([component, action, data]); return new Promise(done => { waits.push(done) }) }, () => '/proposals/cards', now => { said = now })
  const [one, other] = drawnOf([], [card(1_798_500_000_123), card(1_798_500_000_456)]), first = answer(one!, 'yes')
  void answer(one!, 'yes'); void answer(one!, 'no', 'Not now.')
  expect(sent).toEqual([['/proposals/cards', 'yes', { card: 1_798_500_000_123 }]])
  waits[0]!({ done: false, because: 'engine', why: 'It waits no more', instead: 'Look at the cards.' }); await first
  expect(said.get(markOf(one!))).toMatchObject({ what: 'yes', is: 'refused', why: expect.stringContaining('It waits no more') })
  const second = answer(one!, 'no', ' Not now. '); waits[1]!({ done: true }); await second
  void answer(one!, 'yes'); expect(sent).toHaveLength(2)
  expect(sent[1]).toEqual(['/proposals/cards', 'no', { card: 1_798_500_000_123, why: 'Not now.' }])
  void answer(other!, 'no', ' '); expect(sent[2]).toEqual(['/proposals/cards', 'no', { card: 1_798_500_000_456 }])
})
test('what came of a card says whose answer it was, and the reason of a refusal', () => {
  const came = (more: Partial<Card>, said?: Said, isEarlier?: boolean): string => cameOf(drawnOf(drawnOf([], [card(1)]), [card(1, more)])[0]!, clock, said, isEarlier), mine: Said = { what: 'yes', is: 'taken' }
  expect(came({ is: 'done' }, mine)).toStartWith('You said yes'); expect(came({ is: 'done' })).toStartWith('Somebody said yes elsewhere'); expect(came({ is: 'done' }, undefined, true)).toStartWith('Somebody said yes,')
  expect(came({ is: 'refused', 'ended at': 200, answer: 'The ends are too far apart' }, mine)).toContain('The ends are too far apart.')
  expect(came({ is: 'under way' }, mine)).toBe('You said yes. The step was requested, and the answer is awaited.')
  expect(came({ is: 'declined' }, mine)).toStartWith('Somebody said no elsewhere'); expect(came({ is: 'lapsed' }, { what: 'yes', is: 'refused' })).toContain('came too late')
})

test('the panel: nothing before the first card, the step before the words of the AI, no number, no answer for who only looks, and an end in its place', async () => {
  const page = await pageOf(join(import.meta.dir, 'proposals.svelte')), list = (...cards: Card[]) => ({ cards: { list: cards } }) as unknown as Named<Data>
  expect(cardsIn(undefined)).toEqual([])
  try {
    const at = page.mounted({ ...seen, held: { name: '/proposals/cards', contains: [] }, follows: list(), time: 200, date: undefined, broken: undefined, may: () => true, ask: async () => ({ done: true }), choose: () => undefined })
    expect(at.text()).toBe('')
    const said = '<b>Close</b> it', one = card(1_798_500_000_123, { title: said, with: { force: 7 }, watch: 'The flow.' })
    at.change({ follows: list(one) })
    const text = at.text(), places = ['1 card waits', 'open: Rana – Sjona', '/grid/a', 'force', 'Nothing flows over it.', said, 'It is too full.', 'The flow.', 'Yes', 'It waits until 00:11:40'].map(words => text.indexOf(words))
    expect(places).not.toContain(-1); expect(places).toEqual([...places].sort((a, b) => a - b)); expect(text).not.toContain('1798500000123'); expect(text).toMatch(/Yes ?No/)
    at.change({ may: () => false }); expect(at.text()).toContain('may not answer it'); expect(at.text()).not.toMatch(/Yes ?No/)
    // It ends elsewhere, and another comes: it is still there, above.
    at.change({ may: () => true, follows: list({ ...one, is: 'declined', 'ended at': 200 }, card(1_798_500_000_456, { component: '/grid/b' })) })
    const after = at.text(); expect(after).toContain('Somebody said no elsewhere'); expect(after.indexOf('open: Rana – Sjona')).toBeLessThan(after.indexOf('open: Smibelg – Sjona'))
    at.close()
  } finally { await page.end() }
}, 60_000)
