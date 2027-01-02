// A list of what has to be so, on a page with no browser: closed until somebody opens it, ticked by hand, with the keys of its lines or without them.
import { expect, test } from 'bun:test'
import { type ActionSpec, type Named, compares } from '@leitbild/scenario'
import { type Listed, type LineStands, type ListKey, CHECKS, LINES, createChecklist, keysOfLine, listsIn, standsOf, wordsOf } from '../src/checklist.ts'
import { type InHand, LEVERS, SHIPPED, worksOf } from '../src/index.ts'
import { type Made, MadePage } from './page-made.ts'

const means = 'm', both = { means, limits: [-1, 1], 'springs to': 0 } as const
const hand: InHand = { ofs: ['machine/wheel-loader'], works: worksOf('/yard/loader', { move: { means, with: { lift: { ...both, says: ['Lower it', 'Raise it'], lever: 'lift' }, horn: { means, limits: [0, 1], 'springs to': 0, lever: 'horn' } } } } as Named<ActionSpec>) }
const before: Listed = { label: 'Before it drives off', lines: ['Nothing drips', 'Bucket tried', 'Horn works'] }, after: Listed = { label: 'Before it is left alone', lines: ['Door locked'] }
const opened = (lists: readonly Listed[] = [before], did: string[] = [], page = new MadePage(), knows?: (line: string) => LineStands) => {
  const keys = (line: string): readonly ListKey[] => keysOfLine(line === 'Bucket tried' ? ['lift'] : line === 'Horn works' ? ['horn'] : [], hand, SHIPPED, false, (one, far) => { did.push(`${one.does} ${far}`) })
  const list = createChecklist({ page: page.window, lists, keys, ...(knows === undefined ? {} : { knows }), changed: () => { did.push(list.isOpen() ? list.isJoined() ? 'joined' : 'separate' : 'closed') } }), at = list.at as unknown as Made
  page.body.append(at)
  const button = (begins: string): Made | undefined => at.all('button').find(one => one.said.get('role') !== 'checkbox' && one.textContent.trim().startsWith(begins)), line = (says: string): Made => at.all('button').find(one => one.said.get('role') === 'checkbox' && one.textContent.includes(says))!
  return { page, list, at, did, button, line, next: () => at.all('li').find(one => one.className === 'next')?.textContent.trim(), caps: () => at.all('span').filter(one => one.className === 'keys').map(one => one.all('button').map(each => each.textContent)) }
}
const point = (type: string): Event => Object.assign(new Event(type), { button: 0, pointerId: 1 })
const does = (one: Made | undefined, type: 'pointerdown' | 'pointerup'): void => { (one as unknown as Record<string, (event: Event) => void>)[`on${type}`]!(point(type)) }

test('nobody sees it until it is opened; then the first line that is not ticked is the next one', () => {
  const { list, at, did, line, next, button } = opened()
  expect([at.hidden, at.all('li').length, list.isOpen()]).toEqual([true, 0, false])
  list.opens(true); expect([at.hidden, next(), did]).toEqual([false, 'Nothing drips', ['joined']])
  line('Nothing drips').click(); expect([line('Nothing drips').said.get('aria-checked'), next()!.startsWith('Bucket tried'), at.textContent.includes('1 of 3 done')]).toEqual(['true', true, true])
  // Ticked in any order, and a tick is taken away as it was made.
  line('Horn works').click(), line('Nothing drips').click(); expect([next(), at.textContent.includes('1 of 3 done')]).toEqual(['Nothing drips', true])
  line('Nothing drips').click(), line('Bucket tried').click(); expect([at.textContent.includes('All 3 done'), next()]).toEqual([true, undefined])
  button('×')!.click(); expect([at.hidden, did.at(-1)]).toEqual([true, 'closed']); list.opens(true); expect(at.textContent).toContain('All 3 done')
  button('Clear the ticks')!.click(); expect([at.textContent.includes('0 of 3 done'), button('Clear') === undefined]).toEqual([true, true])
})
test('joined, a line has its keys, and each moves its lever for as long as it is held; separate, it has none', () => {
  const { page, list, did, button, caps } = opened(); list.opens(true)
  expect(caps()).toEqual([['I', 'K'], ['H']]); did.length = 0
  does(button('I'), 'pointerdown'), does(button('I'), 'pointerdown'), does(button('I'), 'pointerup'), does(button('I'), 'pointerup'); expect(did).toEqual(['Raise it 1', 'Raise it 0'])
  expect(keysOfLine(['lift'], hand, SHIPPED, true, () => undefined).map(({ called }) => called)).toEqual(['Right stick up', 'Right stick down'])
  // What is held is let go of when the list goes.
  does(button('H'), 'pointerdown'), list.opens(false); expect(did.slice(2)).toEqual(['Horn 1', 'Horn 0', 'closed']); list.opens(true)
  button('Separate')!.click(); expect([caps(), did.at(-1), page.kept.get('list form')]).toEqual([[], 'separate', 'separate'])
  const again = opened([before], [], page); again.list.opens(true); expect(again.did).toEqual(['separate']); again.button('Joined')!.click(); expect([again.did.at(-1), page.kept.size]).toEqual(['joined', 0])
})
test('a list with no line for a lever has one form, and of several lists each keeps its ticks', () => {
  const { list, at, did, line, button } = opened([after, before]); list.opens(true)
  expect([did, button('Separate') ?? button('Joined')]).toEqual([['separate'], undefined])
  line('Door locked').click(); const which = at.all('select')[0]!; which.value = '1', which.onchange!(undefined); expect([at.textContent.includes('0 of 3 done'), did.at(-1)]).toEqual([true, 'joined'])
  const back = at.all('select')[0]!; back.value = '0', back.onchange!(undefined); expect(at.textContent).toContain('All 1 done')
  list.stops(); expect(at.isConnected).toBe(false)
})
test('a line that the machine knows is ticked for as long as it is so, and by no hand; what is held stays held meanwhile', () => {
  let now: LineStands = { isSo: false, says: ['Edge: 0.8 m'] }
  const { list, at, did, line, next, button } = opened([before], [], undefined, one => (one === 'Bucket tried' ? now : one === 'Nothing drips' ? { isSo: null, says: ['Oil: 40 l'] } : { isSo: null, says: [] })); list.opens(true)
  const isTicked = (says: string): string | undefined => line(says).said.get('aria-checked'), stand = (): readonly string[] => at.all('small').filter(({ hidden }) => !hidden).map(one => one.textContent)
  expect([stand(), isTicked('Bucket tried'), isTicked('Nothing drips')]).toEqual([['Oil: 40 l', 'Ticks by itself · Edge: 0.8 m'], 'false', 'false'])
  line('Bucket tried').click(); expect(isTicked('Bucket tried')).toBe('false'); line('Nothing drips').click(); expect(isTicked('Nothing drips')).toBe('true')
  // Its key is held while the line comes true.
  did.length = 0; does(button('K'), 'pointerdown'); now = { isSo: true, says: ['Edge: 0 m'] }; list.stands()
  expect([did, isTicked('Bucket tried'), stand()[1], next()!.startsWith('Horn works'), at.textContent.includes('2 of 3 done')]).toEqual([['Lower it 1'], 'true', 'Ticked by itself · Edge: 0 m', true, true]); does(button('K'), 'pointerup')
  // It is no longer so; then it is not known, and the hand has it.
  now = { isSo: false, says: [] }; list.stands(); expect(isTicked('Bucket tried')).toBe('false'); button('Clear the ticks')!.click(); expect(isTicked('Nothing drips')).toBe('false')
  now = { isSo: null, says: [] }; list.stands(); line('Bucket tried').click(); expect([isTicked('Bucket tried'), at.textContent.includes('only you see it')]).toEqual(['true', true])
  // By itself it has no numbers, and still says what ticks by itself.
  now = { isSo: true, says: ['Edge: 0 m'] }; button('Separate')!.click(); expect(stand()).toEqual(['Ticked by itself'])
})
test('a line is known where every comparison of it is, and what is not known is never ticked by itself', () => {
  const at = (is: Record<string, number | string | null>) => standsOf('Bucket flat on the ground', ['wheel-loader'], name => (name in is ? { called: name, is: is[name], says: String(is[name]) } : undefined))
  expect([at({ edge: 0.05, angle: 1 }), at({ edge: 0.5, angle: 1 }).isSo, at({ edge: 0.05, angle: -9 }).isSo]).toEqual([{ isSo: true, says: ['edge: 0.05', 'angle: 1'] }, false, false])
  expect([at({ edge: 0.05 }), at({ edge: 0.05, angle: null }), at({ edge: '0', angle: 0 }).isSo, at({}).isSo]).toEqual([{ isSo: null, says: ['edge: 0.05'] }, { isSo: null, says: ['edge: 0.05'] }, null, null])
  const engine = standsOf('Engine idled, then off', ['wheel-loader'], () => ({ called: 'Engine speed', is: 0, says: '0 rpm' }))
  expect([engine, standsOf('Belt on', ['wheel-loader'], () => undefined), standsOf('Bucket flat on the ground', ['a/train'], () => ({ called: 'x', is: 0, says: '0' })).isSo]).toEqual([{ isSo: null, says: ['Engine speed: 0\u00a0rpm'] }, { isSo: null, says: [] }, null])
  for (const { ticks } of CHECKS) expect(Object.values(ticks).flatMap(one => Object.values(one)).filter(said => !compares(said))).toEqual([])
})
test('the lists of a component are those it states for itself as a whole, by what they stand before', () => {
  expect(listsIn([{ name: 'before-running', called: 'Before it drives off, in this order', is: ['a', 'b'] }, { name: 'over-before-running', called: 'Over', is: ['c'] }, { name: 'before-long', called: 'A number', is: 3 }, { name: 'before-none', called: 'None', is: [] }])).toEqual([{ label: 'Before it drives off', lines: ['a', 'b'] }])
})
test('a line asks for levers by words that are in the list of levers, and only on its own kind of thing', () => {
  for (const { works } of LINES) for (const word of Object.keys(works)) expect({ word, isThere: LEVERS.has(word) }).toEqual({ word, isThere: true })
  expect([wordsOf('Horn, lamps and reverse alarm work', ['wheel-loader']), wordsOf('Horn, lamps and reverse alarm work', ['a/train']), wordsOf('Belt on', ['wheel-loader'])]).toEqual([['horn'], [], []])
})
