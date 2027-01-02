// The four choices for the mouse: what is kept, what is ours again, and what a view multiplies by; and their page in "Set up controls".
import { expect, test } from 'bun:test'
import { deviceNames, eyeInHand, OUR_MOUSE, ownKeys, ownMouse, turnsBy, wheelBy } from '../src/index.ts'
import { openSetUp } from '../src/set-up.ts'
import { MadePage } from './page-made.ts'

test('only what differs from ours is kept, and what is no choice is ours', () => {
  const { window } = new MadePage(), mouse = ownMouse(window); let told = 0; const stops = mouse.heard(() => { told++ })
  expect(mouse.read()).toEqual(OUR_MOUSE)
  mouse.change({ ...OUR_MOUSE, flips: true, speed: 2 }); expect([window.localStorage.getItem('mouse'), ownMouse(window).read(), told]).toEqual(['{"flips":true,"speed":2}', { flips: true, wheel: false, speed: 2 }, 1])
  mouse.change(OUR_MOUSE); expect(window.localStorage.getItem('mouse')).toBeNull()
  window.localStorage.setItem('mouse', '{"left":"jumps","speed":90,"wheel":true}'); expect(mouse.read()).toEqual({ flips: false, wheel: true, speed: 1 })
  window.localStorage.setItem('mouse', 'no list'); expect(mouse.read()).toEqual({ flips: false, wheel: true, speed: 1 })
  stops(); mouse.change(OUR_MOUSE); expect(told).toBe(2)
})
test('a view multiplies a drag and the wheel by them', () => { expect([turnsBy(OUR_MOUSE), turnsBy({ flips: true, wheel: false, speed: 2 }), wheelBy(OUR_MOUSE), wheelBy({ flips: false, wheel: true, speed: 0.5 })]).toEqual([[1, 1], [2, -2], 1, -0.5]) })
test('the panel has them on a page of its own where the page turns a view by the mouse, and nowhere else', () => {
  const page = new MadePage(), mouse = ownMouse(page.window), more = { page: page.window, hand: () => eyeInHand(['turn', 'tilt']), called: 'The view', own: ownKeys(page.window), names: deviceNames(page.window) }
  const without = openSetUp(more); expect(page.body.all('button').map(({ textContent }) => textContent)).not.toContain('Mouse'); without()
  const close = openSetUp({ ...more, mouse: { own: mouse, left: 'turns' } }), press = (text: string, n = 0): void => page.body.all('button').filter(({ textContent }) => textContent === text)[n]!.click()
  press('Mouse'); expect(page.body.textContent).toContain('Drag with the left button'); expect(page.body.all('button').some(({ textContent }) => textContent === 'All as ours')).toBe(false)
  press('Moves along'), press('The other way round'), press('The other way round', 1); expect(mouse.read()).toEqual({ left: 'moves', flips: true, wheel: true, speed: 1 })
  press('Undo'); expect(mouse.read()).toEqual({ left: 'moves', flips: true, wheel: false, speed: 1 })
  press('All as ours'); expect([mouse.read(), page.window.localStorage.getItem('mouse')]).toEqual([OUR_MOUSE, null]); close()
  const one = openSetUp({ ...more, mouse: { own: mouse } }); press('Mouse'); expect(page.body.textContent).not.toContain('Drag with the left button'); one()
})
