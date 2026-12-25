import { describe, expect, test } from 'bun:test'
import { stretchOf } from '../src/film.ts'
import { address, arrange, crooked, read, WORDS } from '../src/form.ts'
import { film, films, piece } from './made-up.ts'

const change = (f: (p: any) => void) => { const p: any = piece(); f(p); return read(p, films) }
const guide = (p: any) => p.arranged.guides.tour

describe('a piece', () => {
  test('is read when all of it is right', () => {
    const { piece: read_, faults, doubts } = read(piece(), films)
    expect({ faults, doubts }).toEqual({ faults: [], doubts: [] })
    expect(read_!.guides.map(g => [g.id, g.start, g.steps.length])).toEqual([['tour', true, 3], ['short', false, 2]])
    const [first] = read_!.guides[0]!.steps
    expect(first!.answers[0]!.while).toEqual({ part: 'film', from: 30, to: 50 })
    expect(first!.answers[1]!.go).toEqual({ to: 'film', step: 0, part: 'film', at: 30 })
    expect(first!.answers[0]!.shows).toEqual([{ area: 'side', kind: 'page', url: expect.stringContaining('/wiki/'), inside: true }])
    expect(first!.answers[2]!.shows![0]).toMatchObject({ area: 'main', kind: 'page', inside: false })
  })
  const refused: [string, (p: any) => void, RegExp][] = [
    ['an unknown word', p => { guide(p).steps[0].lable = 'x' }, /steps\.1\.lable: there is no such word; there are label, say/],
    ['a word that only a product plays', p => { guide(p).steps[0].do = [] }, /do: Leitfaden does not play this: only a product can act/],
    ['roles, events and options', p => { p.arranged.events = {}; p.arranged.varies = {} }, /events: Leitfaden does not play this[\s\S]*varies/],
    ['a thing of another program', p => { p.arranged.parts.train = { is: 'regional-train', set: {} } }, /let a step show the address of its scenario/],
    ['a film without a record', p => { p.arranged.parts.film.set.film = 'nowhere' }, /there is no film "nowhere" with a record/],
    ['a chapter that is not there', p => { guide(p).steps[0].answers[0].when.film = 'harbour' }, /has no "harbour"; it has opening, road, quarry, end, road\/turn/],
    ['a stretch backwards', p => { guide(p).steps[0].answers[0].when.film = 'quarry to road' }, /the second lies before the first/],
    ['a step that is not there', p => { guide(p).steps[2].answers[1].go = 'elsewhere' }, /leads nowhere; there are the steps question, the guides tour, short/],
    ['an area that is not there', p => { guide(p).steps[0].answers[0].show = { left: 'film' } }, /the layout has no area "left"/],
    ['something in the card', p => { guide(p).steps[0].answers[0].show = { card: 'plan' } }, /"card" is filled by the page itself/],
    ['a reading of a product', p => { guide(p).steps[0].answers[0].when = { 'train-1.speed': 'at least 20 km/h' } }, /can only see where a film stands/],
    ['a question over a running film', p => { guide(p).steps[0].answers[0].right = true }, /a question comes only when the film stands still/],
    ['an edit link', p => { guide(p).steps[0].answers[2].show = 'https://leitbild.ai/?scene=x#edit=1234' }, /holds a key/],
    ['a key under another name', p => { guide(p).steps[0].answers[2].show = 'https://leitbild.ai/?scene=x&access_token=1' }, /holds a key/],
    ['a key in a bare address', p => { guide(p).steps[1].say = 'See https://leitbild.ai/?scene=x#edit=1234 now' }, /holds a key/],
    ['until', p => { guide(p).steps[0].until = { film: 'quarry' } }, /to end earlier, show less of it/],
    ['a jump by itself', p => { guide(p).steps[0].answers[3].go = 'end' }, /led away without pressing/],
    ['a film and a picture in one area', p => { guide(p).steps[0].show = ['film', 'plan'] }, /a film and something else/],
    ['a label outside what is shown', p => { guide(p).steps[0].show = 'film.opening' }, /does not show that part/],
    ['an address that is not secure', p => { guide(p).steps[0].answers[2].show = 'http://leitbild.ai/' }, /must begin with https/],
    ['a script as an address', p => { guide(p).steps[0].answers[2].show = 'javascript:alert(1)' }, /must begin with https/],
    ['a bad link in a text', p => { guide(p).steps[1].say = 'See [this](http://a.b/).' }, /must begin with https/],
    ['a label that does nothing', p => { delete guide(p).steps[0].answers[2].show }, /a label that does nothing/],
    ['showing and going at once', p => { guide(p).steps[0].answers[2].go = 'end' }, /one of them/],
    ['something that covers the film by itself', p => { guide(p).steps[0].answers[4].show = 'plan' }, /must not cover the film/],
    ['a name used twice', p => { guide(p).steps[0].id = 'question' }, /used twice/],
    ['a crooked layout', p => { guide(p).layout = ['main side', 'card'] }, /as many names/],
    ['a layout without a card', p => { guide(p).layout = ['main side'] }, /has no area "card"/],
    ['two beginnings', p => { p.arranged.guides.short.when = 'start' }, /only one of them opens at the start/],
    ['an unknown language', p => { p.arranged.language = 'fr' }, /there are en, nb/],
    ['a reading in braces', p => { guide(p).steps[0].label = 'You go {train-1.speed}' }, /only known inside a product/],
    ['a picture from elsewhere', p => { p.arranged.parts.plan.set.picture = '../plan.png' }, /beside the piece/],
    ['nothing at all', p => { delete p.arranged.guides }, /guides: is missing/],
  ]
  for (const [name, f, says] of refused) test(`is refused with ${name}`, () => { const r = change(f); expect(r.piece).toBeUndefined(); expect(r.faults.join('\n')).toMatch(says) })
  test('what is no object at all is refused, never thrown', () => { for (const x of [null, 1, 'x', [], {}, { arranged: 1 }, { arranged: { parts: 1, guides: { a: 1 } } }, { arranged: { guides: { a: { steps: [1, { answers: [2], show: 3 }] } } } }]) expect(read(x, films).faults.length).toBeGreaterThan(0) })
  test('without notes it is doubted, not refused', () => { const r = change(p => { delete p.told }); expect(r.piece).toBeDefined(); expect(r.doubts.join()).toMatch(/brief[\s\S]*history[\s\S]*open/) })
  test('the table names every word once', () => expect(Object.keys(WORDS.step).length + Object.keys(WORDS.answer).length).toBe(12))
})

test('a moment goes to the end of its chapter, and "a to b" from one beginning to the other', () => {
  expect(stretchOf(film, 'quarry/off')).toEqual({ from: 44, to: 50 })
  expect(stretchOf(film, 'opening to road/turn')).toEqual({ from: 0, to: 18 })
  expect(stretchOf(film, 'end')).toEqual({ from: 50, to: 60 })
})
test('an address with a port or a query stays what it is', () => expect(String(address('https://leitbild.ai/?scene=a&surface=drive:train-1'))).toBe('https://leitbild.ai/?scene=a&surface=drive:train-1'))
test('an area that shows nothing takes no room', () => {
  const rows = [['menu', 'main', 'main', 'side'], ['menu', 'card', 'card', 'card']]
  expect(arrange(rows, new Set(['menu', 'main', 'card']))).toEqual([['menu', 'main'], ['menu', 'card']].map(r => [r[0]!, r[1]!, r[1]!]))
  expect(arrange(rows, new Set(['menu', 'main', 'side', 'card']))).toEqual(rows)
  expect(arrange(rows, new Set(['menu', 'card']))).toEqual([['menu', 'card', 'card', 'card']])
  expect(arrange([['main', 'side'], ['card', 'side']], new Set(['main', 'card']))).toEqual([['main'], ['card']])
  expect(crooked([['a', 'b'], ['b', 'a']])).toMatch(/no rectangle/)
})
