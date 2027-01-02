// Whose a key is: of what somebody writes in, of a button or a slider that has the focus, or of the machine in hand; and of which machine where a page has several.
import { expect, test } from 'bun:test'
import { type HandGiven, createHand, isInHand, isTaken, keysWork, turnOf } from '../src/index.ts'
import type { InHand } from '../src/levers.ts'
import { MadePage } from './page-made.ts'

/** What has the focus: an element that knows its name and its type, and of the names that are asked for only those with no role. */
class Focused extends (globalThis as unknown as { Element: new () => object }).Element {
  constructor(readonly name: string, readonly type = '') { super() }
  closest(all: string): this | null { return all.split(', ').some(one => { const [, name = '', rest = ''] = /^([a-z]*)(.*)$/.exec(one)!; return name === this.name && !(rest.startsWith(':not') ? rest.includes(`"${this.type}"`) : rest !== '') }) ? this : null }
}
const loader: InHand = { ofs: ['loader'], works: [{ id: 'do move.go', component: '/loader', action: 'move', name: 'go', held: true, rest: 0, ends: [-1, 1], label: 'Go', lever: 'go', says: ['Back', 'Forward'] }, { id: 'do brake', component: '/loader', action: 'brake', held: false, label: 'Brake', lever: 'space' }] } as unknown as InHand
const set = { label: 'Mine', called: {}, works: { 'key w': ['go'], space: ['do brake'], 'arrow up': ['go'] } }

test('a machine in hand has its keys wherever the focus is, but where somebody writes', () => {
  const page = new MadePage(), did: string[] = [], given: HandGiven = { opens: (_, action) => { did.push(action); return { change: () => undefined, close: () => undefined } as never }, presses: (_, action) => void did.push(action), refused: () => undefined }, hand = createHand(given)
  hand.by([set as never]), hand.takes(loader)
  const own = new Focused('button'), ends = keysWork(page.window, hand, () => true, at => at === own as unknown), does = (code: string, at?: Focused): readonly string[] => {
    did.length = 0
    for (const type of ['keydown', 'keyup']) { const event = new Event(type, { cancelable: true }); Object.defineProperties(event, { code: { value: code }, ...(at === undefined ? {} : { target: { value: at } }) }), page.window.dispatchEvent(event) }
    return [...did]
  }
  expect([does('KeyW'), does('KeyW', new Focused('button')), does('KeyW', new Focused('input', 'checkbox')), does('KeyW', new Focused('input', 'range'))]).toEqual([['move'], ['move'], ['move'], ['move']])
  expect([does('KeyW', new Focused('input', 'text')), does('KeyW', new Focused('textarea')), does('KeyW', new Focused('select'))]).toEqual([[], [], []])
  // A button that has the focus is pressed by Space, a slider moved by the arrows; but the levers themselves have no such key.
  expect([does('Space'), does('Space', new Focused('button')), does('Space', own), does('ArrowUp'), does('ArrowUp', new Focused('input', 'range')), does('ArrowUp', new Focused('button'))]).toEqual([['brake'], [], ['brake'], ['move'], [], ['move']])
  expect([isInHand(), isTaken('key w'), isTaken('key p')]).toEqual([true, true, false]); ends(); expect([isInHand(), isTaken('key w')]).toEqual([false, false])
})
test('of several the one has the keys that was used last, and when it goes, the one before it', () => {
  const told: string[] = [], a = turnOf(has => void told.push(`a ${has}`)), b = turnOf(has => void told.push(`b ${has}`))
  expect([a.has(), b.has(), told]).toEqual([true, false, ['a true', 'b false']]); told.length = 0
  b.takes(), b.takes(); expect([a.has(), b.has(), told]).toEqual([false, true, ['a false', 'b true']]); told.length = 0
  b.ends(); expect([a.has(), b.has(), told]).toEqual([true, false, ['a true']]); a.ends(); expect(a.has()).toBe(false)
})
