// The panel "Set up controls" on a page with no browser: what stands there, what a change does and says, and that nothing is left when it is closed.
import { expect, test } from 'bun:test'
import type { ActionSpec, Named } from '@leitbild/scenario'
import { type InHand, SHIPPED, createHand, deviceNames, keysWork, ownKeys, padsWork, reachOf, worksOf } from '../src/index.ts'
import { type SetUp, openSetUp } from '../src/set-up.ts'
import { type Made, MadePage } from './page-made.ts'

const means = 'm', both = { means, limits: [-1, 1], 'springs to': 0 } as const
const loader: InHand = { ofs: ['a/loader'], works: [
  ...worksOf('/yard/loader', { move: { means, with: { go: { ...both, lever: 'go', says: ['Back', 'Forward'] }, lift: { ...both, label: 'arms', says: ['Lower the arms', 'Raise the arms'], lever: 'lift' } } } } as Named<ActionSpec>),
  ...worksOf('/yard/loader/stone-work', { dig: { means, label: 'Dig', lever: 'own 1' }, look: { means, label: 'Look at the heap' } } as Named<ActionSpec>, undefined, '/yard/loader', true)] }
const eye: InHand = { ofs: ['view'], works: worksOf('view', { move: { means, with: { turn: { ...both, label: 'Look across', lever: 'look across' } } } } as Named<ActionSpec>, undefined, '', true) }
const opened = (more: Partial<SetUp> = {}) => {
  const page = new MadePage(), own = ownKeys(page.window), close = openSetUp({ page: page.window, hand: () => loader, called: 'Wheel loader', own, names: deviceNames(page.window), ...more }), dialog = page.body.all('dialog')[0]!
  const said = (): string => dialog.all('p')[0]!.textContent, button = (begins: string, under: Made = dialog): Made => { const one = under.all('button').find(({ textContent }) => textContent.startsWith(begins)); if (one === undefined) throw new Error(`no button ${begins}`); return one }
  const row = (does: string): Made => dialog.all('div').find(({ className, kids: [first] }) => className.startsWith('row') && !className.includes('heads') && typeof first === 'object' && first.textContent === does)!
  const cells = (does: string): readonly string[] => row(does).all('button').map(({ textContent }) => textContent), change = (does: string): void => row(does).all('button')[0]!.click()
  return { page, own, close, dialog, said, button, row, cells, change, sets: () => [...own.read(), ...SHIPPED] }
}
test('every thing that can be done has a row with its key and its controller button, and one says what it did before', () => {
  const { page, said, button, cells, change, sets, close } = opened({ besides: [{ does: 'Next view', controls: ['key c'] }] })
  expect([cells('Raise the arms'), cells('Dig'), cells('Look at the heap')]).toEqual([['I', 'Right stick up'], ['1', 'A'], ['–', '–']])
  change('Dig'); expect(page.body.textContent).toContain('Press the key or the button for “Dig”.')
  expect(page.key('KeyW').defaultPrevented).toBe(true)
  expect([said(), cells('Dig'), cells('Go: forward')]).toEqual(['W: Dig. Until now it was “Go: forward”, which is still on Left stick up.', ['W', 'A'], ['–', 'Left stick up']])
  expect(reachOf('key w', loader, sets())?.work.action).toBe('dig')
  button('Undo').click(); expect([cells('Dig'), cells('Go: forward'), sets().length]).toEqual([['1', 'A'], ['W', 'Left stick up'], SHIPPED.length])
  // A key of the page itself is not given away, and Escape leaves only what was asked.
  change('Dig'); page.key('KeyC'); expect([said(), cells('Dig')]).toEqual(['C belongs to this page: Next view. Choose another one.', ['1', 'A']])
  change('Dig'); expect(page.key('Escape').defaultPrevented).toBe(true); expect([said(), page.body.all('dialog')[0]!.open]).toEqual(['', true])
  close(); expect([page.body.kids.length, page.reads]).toEqual([0, 0])
})
test('what has no key can have one, a key can be taken away, and all can be ours again', () => {
  const { page, said, button, cells, change, own } = opened()
  change('Look at the heap'); page.key('KeyP'); expect([said(), cells('Look at the heap')]).toEqual(['P: Look at the heap.', ['P', '–']])
  change('Raise the arms'); button('Take its keys away').click(); expect(cells('Raise the arms')).toEqual(['–', '–'])
  button('All as ours').click(); expect([own.read(), cells('Raise the arms'), cells('Look at the heap')]).toEqual([[], ['I', 'Right stick up'], ['–', '–']])
  button('Undo').click(); expect([cells('Raise the arms'), cells('Look at the heap')]).toEqual([['–', '–'], ['P', '–']])
})
test('the view stands below the machine, and is not given a key that the machine has', () => {
  const { page, said, cells, change, own } = opened({ hand: () => ({ ...loader, beside: eye }) })
  expect(page.body.textContent).toContain('what Wheel loader uses comes first'); change('Look across'); page.key('KeyW')
  expect([said(), own.read()]).toEqual(['W is taken by Wheel loader: Go: forward. Give that another key first.', []])
  change('Look across'); page.key('KeyT'); expect([cells('Look across')[0], own.read()[0]!.for]).toEqual(['T', ['view']])
})
const device = (id: string, mapping: string, ...pressed: readonly number[]) => ({ id, mapping, connected: true, axes: [0, 0.5], buttons: Array.from({ length: 16 }, (_, n) => ({ pressed: pressed.includes(n), value: pressed.includes(n) ? 1 : 0 })) })
test('the devices come and go, have names, and say what is pressed; any button of any of them can be given', () => {
  const panel = 'A panel (Vendor: 1234 Product: abcd)', { page, button, dialog, change, cells, said } = opened()
  button('Devices').click(); expect(dialog.textContent).toContain('No controller is seen yet.')
  page.pads = [device(panel, '', 3), device('Pad (STANDARD GAMEPAD Vendor: 0001 Product: 0002)', 'standard')]; page.tick(); page.pads[0] = device(panel, '', 2, 3); page.tick(); page.tick()
  expect([dialog.all('input').filter(({ said }) => said.get('aria-label') === 'Its name').map(({ value }) => value), dialog.all('p').map(({ textContent }) => textContent)]).toEqual([['A panel', 'Pad'], expect.arrayContaining(['3: nothing yet'])])
  const name = dialog.all('input')[0]!; name.value = 'Side'; name.onchange!({ currentTarget: name })
  button('What does what').click(); change('Dig'); page.tick(); expect(cells('Go: forward')[0]).toBe('W')
  // The switch stood on already: it is no press. Off and on again is one.
  page.pads[0] = device(panel, ''); page.tick(); page.pads[0] = device(panel, '', 3); page.tick()
  expect([said(), cells('Dig')]).toEqual(['Side 4: Dig.', ['1', 'Side 4 or A']])
  page.pads = [device(panel, '', 3)]; page.tick(); expect(dialog.all('div').filter(({ className }) => className === 'row down').map(({ textContent }) => textContent)).toEqual([expect.stringContaining('Dig')])
})
test('while it is open the keys and the devices of the page move nothing, and a stick that is held when it is closed neither', () => {
  const page = new MadePage(), did: string[] = [], hand = createHand({ opens: (_, action, sent) => { did.push(`${action} ${JSON.stringify(sent)}`); return { change: () => undefined, close: () => { did.push('let go') } } }, presses: (_, action) => { did.push(action) }, refused: () => undefined })
  hand.takes(loader); const ends = [keysWork(page.window, hand), padsWork(page.window, hand)], stick = (up: number): void => { page.pads = [{ ...device('Pad', 'standard'), axes: [0, up, 0, 0] }]; page.tick() }
  stick(0); stick(-1); expect(did).toEqual(['move {"go":1}'])
  const close = openSetUp({ page: page.window, hand: () => loader, called: 'Wheel loader', own: ownKeys(page.window), names: deviceNames(page.window) })
  page.tick(); page.key('KeyW'), page.key('Digit1'); expect(did).toEqual(['move {"go":1}', 'let go'])
  close(); stick(-0.9); expect(did.length).toBe(2); stick(0); stick(-1); expect(did.length).toBe(3)
  page.key('Digit1'); expect(did.at(-1)).toBe('dig'); for (const end of ends) end()
})
