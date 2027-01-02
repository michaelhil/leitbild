// The eye of a view: every way it can move has a key and a place on a controller, both can be changed, and beside a machine it takes nothing from it.
import { expect, test } from 'bun:test'
import { type EyeMoves, type InHand, type Keys, CONTROLLER, KEYBOARD, OF_VIEWS, SHIPPED, createHand, eyeInHand, eyeWorks, helpOf, keysWork, reachOf, withControl, worksOf } from '../src/index.ts'
import { MadePage } from './page-made.ts'

const ALL = ['ahead', 'aside', 'up', 'turn', 'tilt', 'near', 'lean', 'faster', 'show all', 'next place', 'place before', 'other kind'] as const
const both = { means: 'm', limits: [-1, 1], 'springs to': 0 } as const, held = { means: 'm', limits: [0, 1], 'springs to': 0 } as const
const loader: InHand = { ofs: ['a/loader'], works: worksOf('/loader', { move: { means: 'm', with: { go: { ...both, lever: 'go' }, turn: { ...both, lever: 'turn' }, lift: { ...both, lever: 'lift' }, tilt: { ...both, lever: 'tilt' }, brake: { ...held, lever: 'brake' } } } }) }

test('a view that stands alone: every way of moving, both ways, is on the keys and on a controller', () => {
  for (const device of [KEYBOARD, CONTROLLER]) expect({ device: device.label, none: helpOf(eyeInHand(ALL), device, SHIPPED).filter(({ controls }) => controls.length === 0).map(({ does }) => does) }).toEqual({ device: device.label, none: [] })
  const on = (control: string, can: Parameters<typeof eyeInHand>[0] = ALL): string | undefined => { const reach = reachOf(control, eyeInHand(can), SHIPPED); return reach && reach.work.says[reach.end] }
  expect(['key w', 'key d', 'key i', 'arrow left', 'arrow up', 'key x', 'key q', 'page up', 'right stick up', 'right trigger', 'cross up'].map(one => on(one))).toEqual(['Move ahead', 'Move to the right', 'Move up', 'Turn left', 'Look up', 'Zoom in', 'Roll to the left', 'View before', 'Look up', 'Zoom in', 'Move up'])
  // Where a view has only north up, the arrows and the other stick go along too.
  expect(['arrow left', 'arrow down', 'right stick up'].map(one => on(one, ['ahead', 'aside']))).toEqual(['Move to the left', 'Move back', 'Move ahead'])
  // What a view cannot do is not there, and a trigger goes up and down where nothing is brought nearer.
  expect([on('key q', ['ahead']), on('right trigger', ['up'])]).toEqual([undefined, 'Move up'])
})
test('beside a machine no control of it changes, and the view has the looking that is left', () => {
  const eye = eyeInHand(ALL, false), all: InHand = { ...loader, beside: eye }, controls = [...new Set(SHIPPED.flatMap(({ works }) => Object.keys(works)))]
  for (const control of controls) { const alone = reachOf(control, loader, SHIPPED), now = reachOf(control, all, SHIPPED); if (alone !== undefined) expect(now).toEqual(alone); else if (now !== undefined) expect(OF_VIEWS.has(now.work.lever.replace(/^-/, ''))).toBe(true) }
  expect(['arrow left', 'cross left', 'right bumper'].map(control => reachOf(control, all, SHIPPED)?.work.name)).toEqual(['turn', 'turn', 'near'])
})
test('it is moved for as long as it is held, by keys of one\'s own too; a dialog, a field and a stick that was held before move nothing', () => {
  const page = new MadePage(), did: string[] = [], eye = eyeInHand(ALL); let own: readonly Keys[] = [], drawn: ((now: number) => void) | undefined, now = 0
  const window = Object.assign(page, { requestAnimationFrame: (does: (now: number) => void) => { drawn = does; return 1 }, cancelAnimationFrame: () => { drawn = undefined } }).window
  const picture = (): void => { const does = drawn; drawn = undefined; now += 20; does?.(now) }, /** A device at rest is looked at again, and the next picture comes, if one was asked for. */ round = (): void => { page.late(), picture() }, said = (moves: EyeMoves): void => { did.push(Object.entries(moves).filter(([, far]) => far !== 0 && far !== false).map(([name, far]) => `${name} ${far}`).join(' ')) }
  const stop = eyeWorks(window, { hand: () => eye, sets: () => [...own, ...SHIPPED], steers: said, presses: action => { did.push(action) } })
  const pad = (...axes: number[]): void => { page.pads = [{ id: 'Pad', mapping: 'standard', connected: true, axes, buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }] }
  // At the beginning it looks once whether a device is there.
  picture(); expect([did, drawn]).toEqual([[], undefined])
  page.key('KeyW'), page.key('ShiftLeft'); picture(), picture(); expect(did.splice(0)).toEqual(['ahead 1 faster true', 'ahead 1 faster true'])
  page.key('KeyW', 'keyup'), page.key('ShiftLeft', 'keyup'); picture(), picture(); expect([did.splice(0), drawn]).toEqual([[], undefined])
  page.key('Home'), page.key('Home', 'keyup'), page.key('PageUp'), page.key('PageUp', 'keyup'); expect(did.splice(0)).toEqual(['show all', 'place before'])
  own = withControl([], eye, { work: eye.works.find(({ name }) => name === 'lean')!, end: 1 }, 'key t'); page.key('KeyT'); picture(), picture(); expect(did.splice(0)).toEqual(['lean 1', 'lean 1']); page.key('Escape'); picture()
  // A stick: held when it was found it is silent, and after it was let go it moves.
  pad(0, -1, 0, 0); page.dispatchEvent(new Event('gamepadconnected')); picture(), picture(); expect(did.splice(0)).toEqual([]); pad(0, 0, 0, 0); round(); pad(0, -1, 0, 0); round(); expect(did.splice(0)).toEqual(['ahead 1'])
  // It goes, and is there again with the stick held: that wakes it and moves nothing.
  page.pads = []; picture(), picture(); pad(0, -1, 0, 0); page.dispatchEvent(new Event('gamepadconnected')); picture(), picture(); expect(did.splice(0)).toEqual([]); pad(0, 0, 0, 0); round(); pad(0, -1, 0, 0); round(); expect(did.splice(0)).toEqual(['ahead 1'])
  const dialog = page.document.createElement('dialog'); page.body.append(dialog); dialog.showModal(); picture(); page.key('KeyS'); picture(); expect(did).toEqual([])
  dialog.remove(); round(), round(); expect(did).toEqual([]); stop(); expect([drawn, page.waiting]).toEqual([undefined, 0]); page.key('KeyS'); expect(drawn).toBeUndefined()
})
test('a controller that nobody touches asks for no picture, and a key that was up again before the next picture still moves the eye by one step', () => {
  const did: string[] = []; let drawn: ((now: number) => void) | undefined, now = 0
  const page = Object.assign(new MadePage(), { requestAnimationFrame: (does: (now: number) => void) => { drawn = does; return 1 }, cancelAnimationFrame: () => { drawn = undefined } })
  const picture = (after = 20): void => { const does = drawn; drawn = undefined; now += after; does?.(now) }
  const pad = (up: number, a = false): void => { page.pads = [{ id: 'Pad', mapping: 'standard', connected: true, axes: [0, up, 0, 0], buttons: Array.from({ length: 16 }, (_, n) => ({ pressed: n === 0 && a, value: 0 })) }] }
  pad(0.1); const stop = eyeWorks(page.window, { hand: () => eyeInHand(ALL), sets: () => SHIPPED, steers: ({ ahead }, seconds) => { did.push(`${ahead} ${seconds > 0}`) }, presses: action => { did.push(action) } })
  picture(); for (let n = 0; n < 20; n++) { expect([drawn, page.waiting]).toEqual([undefined, 1]); page.late() }
  // Its stick is pushed: pictures are asked for while it is, and no more after it.
  pad(-1); page.late(); expect(drawn).toBeDefined(); picture(), picture(); pad(0); picture(); expect([did.splice(0), drawn, page.waiting]).toEqual([['1 true', '1 true'], undefined, 1])
  // A key goes down and up between two pictures that lie far apart, twice.
  for (const _ of [1, 2]) { page.key('KeyW'), page.key('KeyW', 'keyup'); picture(300), picture(300); expect([did.splice(0), drawn]).toEqual([['1 true'], undefined]) }
  page.key('KeyS'), page.key('KeyS', 'keyup'), page.key('KeyS'); picture(300), picture(300); expect(did.splice(0)).toEqual(['-1 true', '-1 true'])
  page.pads = []; page.key('KeyS', 'keyup'); picture(); expect([drawn, page.waiting]).toEqual([undefined, 0]); stop()
})
test('a machine in hand on the same page takes its keys from the view, for as long as its keys are for it', () => {
  const did: string[] = []; let drawn: ((now: number) => void) | undefined, now = 0, isHere = true
  const page = Object.assign(new MadePage(), { requestAnimationFrame: (does: (now: number) => void) => { drawn = does; return 1 }, cancelAnimationFrame: () => { drawn = undefined } })
  const picture = (): void => { const does = drawn; drawn = undefined; now += 20; does?.(now) }
  // The view is there first, so it hears each key first.
  const ends = eyeWorks(page.window, { hand: () => eyeInHand(ALL), sets: () => SHIPPED, steers: ({ ahead }) => { did.push(`view ${ahead}`) }, presses: () => undefined })
  const hand = createHand({ opens: (_component, _action, sent) => { did.push(`machine ${JSON.stringify(sent)}`); return { change: () => undefined, close: () => undefined } }, presses: () => undefined, refused: () => undefined })
  hand.takes(loader); const leaves = keysWork(page.window, hand, () => isHere), press = (): string[] => { page.key('KeyW'); picture(), picture(); page.key('KeyW', 'keyup'); picture(); return did.splice(0) }
  picture(); expect(press()).toEqual(['machine {"go":1}'])
  isHere = false; expect(press()).toEqual(['view 1', 'view 1'])
  isHere = true, leaves(); expect(press()).toEqual(['view 1', 'view 1']); ends()
})
