// What a key is for: the word a definition says, and the device that works that word. And a hand, which opens, changes and closes what is held.
import { expect, test } from 'bun:test'
import { type ActionSpec, type Answer, type Data, type Named, checkDefinition } from '@leitbild/scenario'
import { CONTROLLER, type HandGiven, type InHand, KEYBOARD, type Keys, LEVERS, REAL_LEVERS, SHIPPED, codeOf, controlOf, createHand, devicesMoved, devicesOf, heldBy, helpOf, inSentence, kindsOf, padMoved, pressOf, reachOf, sinceRest, withControl, worksOf } from '../src/index.ts'

const means = 'm', both = { means, limits: [-1, 1], 'springs to': 0 } as const, one = { means, limits: [0, 1], 'springs to': 0 } as const
const LOADER: Named<ActionSpec> = {
  'move the levers': { means, with: {
    go: { ...both, says: ['Back', 'Forward'], lever: 'go' }, turn: { ...both, says: ['Turn right', 'Turn left'], lever: 'turn' },
    lift: { ...both, label: 'arms', says: ['Lower the arms', 'Raise the arms'], lever: 'lift' }, brake: { ...one, says: ['Up', 'Down'], lever: 'brake' }, horn: { means, sort: 'true or false', 'springs to': false, lever: 'horn' },
    steer: { ...both, label: 'steering lever', says: ['Right', 'Left'], lever: 'wheel' } } },
  dig: { means, label: 'Dig', lever: 'own 1' }, say: { means, with: { text: { means, sort: 'text' } } },
}
const DRONE: Named<ActionSpec> = { fly: { means, with: { ahead: { ...both, lever: 'go' }, aside: { ...both, lever: 'aside' }, up: { ...both, limits: [-2, 5], lever: 'climb' }, flying: { means, sort: 'text', 'one of': ['hold', 'home'], lever: { home: 'own 3', hold: 'brake' } } } } }
const loader: InHand = { works: worksOf('/loader', LOADER), ofs: ['a/loader'] }, drone: InHand = { works: worksOf('/drone', DRONE), ofs: ['a/drone'] }
const moved = (...controls: (string | readonly [string, number])[]) => new Map(controls.map(one => (typeof one === 'string' ? [one, 1] as const : one)))
const held = (hand: InHand, ...controls: (string | readonly [string, number])[]) => heldBy(moved(...controls), hand, SHIPPED).map(({ sent }) => sent)

test('the devices and the list of levers are definitions, and a device names no lever that is not in the list, nor an end that it has not', async () => {
  const folder = `${import.meta.dir}/../input`
  for (const file of new Bun.Glob('*.json').scanSync(folder)) expect({ file, faults: checkDefinition(await Bun.file(`${folder}/${file}`).json()).faults ?? [] }).toEqual({ file, faults: [] })
  for (const { works } of [...SHIPPED, REAL_LEVERS]) for (const word of Object.values(works).flat()) expect({ word, isThere: (LEVERS.get(word.replace(/^-/, '')) ?? 0) >= (word.startsWith('-') ? 2 : 1) }).toEqual({ word, isThere: true })
  for (const control of Object.keys(KEYBOARD.works)) expect(controlOf(codeOf(control)!)).toBe(control)
  expect(['KeyW', 'Digit3', 'Space', 'ArrowUp', 'ShiftLeft'].map(controlOf)).toEqual(['key w', 'key 3', 'space', 'arrow up', 'shift left'])
  expect([codeOf('left stick up'), codeOf('button a'), codeOf('left trigger')]).toEqual([undefined, undefined, undefined])
})

test('a key goes to the first of its levers that the machine has, and a machine nobody wrote keys for has them', () => {
  expect([held(loader, 'key w'), held(loader, 'key a', 'key i'), held(loader, 'space', 'key h'), held(loader, 'left stick up', 'right stick down')])
    .toEqual([[{ go: 1 }], [{ turn: 1, lift: 1 }], [{ brake: 1, horn: true }], [{ go: 1, lift: -1 }]])
  // The same keys go aside and climb where nothing turns or lifts, each to the limits of its own lever.
  expect([held(drone, 'key d'), held(drone, 'key i'), held(drone, 'key k'), held(drone, ['right stick up', 0.5])]).toEqual([[{ aside: -1 }], [{ up: 5 }], [{ up: -2 }], [{ up: 2.5 }]])
  // Two ends at once work against each other, of two at one end the farther counts, and what is at rest is not sent.
  expect([held(loader, 'key w', 'key s'), held(loader, 'key w', ['left stick down', 0.4]), held(loader, 'key w', ['left stick up', 0.4])]).toEqual([[], [{ go: 0.6 }], [{ go: 1 }]])
  expect([held(loader, 'arrow up'), held(loader, 'key 9'), held(loader, 'key p')]).toEqual([[], [], []])
})

test('a press requests an action, or a choice of it; what only goes one way has nothing at its other end', () => {
  const press = (control: string, hand: InHand) => pressOf(control, hand, SHIPPED)
  expect([press('key 1', loader), press('key 3', drone), press('space', drone)]).toEqual([{ component: '/loader', action: 'dig' }, { component: '/drone', action: 'fly', sent: { flying: 'home' } }, { component: '/drone', action: 'fly', sent: { flying: 'hold' } }])
  expect([press('key w', loader), press('key 2', loader)]).toEqual([undefined, undefined])
  expect(reachOf('back', loader, [{ label: 'x', called: {}, works: { back: ['-brake'] } }])).toBeUndefined()
  expect(worksOf('/loader', LOADER, action => action === 'dig').map(({ lever }) => lever)).toEqual(['own 1'])
})

test('one\'s own keys come first, a set for one kind of thing only there, and a key that is emptied does nothing', () => {
  const own: Keys = { label: 'Mine', called: {}, works: { 'key r': ['lift'], 'key h': [] } }, sets = [own, ...SHIPPED], train: InHand = { works: worksOf('/train', { awake: { means, lever: 'own 1' } }), ofs: ['rail/train'] }
  expect([heldBy(moved('key r'), loader, sets), heldBy(moved('key i'), loader, sets), heldBy(moved('key h'), loader, sets), heldBy(moved('key i'), drone, sets), heldBy(moved('right stick up'), loader, sets)].map(all => all.map(({ sent }) => sent))).toEqual([[{ lift: 1 }], [], [], [{ up: 5 }], [{ lift: 1 }]])
  expect([pressOf('key q', train, SHIPPED)?.action, pressOf('key 1', train, SHIPPED)?.action, pressOf('key q', { ...train, ofs: [] }, SHIPPED)]).toEqual(['awake', undefined, undefined])
  expect(heldBy(moved('key a'), loader, [REAL_LEVERS, ...SHIPPED]).map(({ sent }) => sent)).toEqual([{ steer: 1 }])
  expect(helpOf(loader, KEYBOARD, sets).find(({ does }) => does === 'Raise the arms')!.controls).toEqual(['key r'])
})

test('the help says with which key, by the same table', () => {
  const says = (hand: InHand, device: Keys): string[] => helpOf(hand, device, SHIPPED).map(inSentence)
  expect(says(loader, KEYBOARD)).toEqual(['Hold W: Go: forward', 'Hold S: Go: back', 'Hold A: Turn left', 'Hold D: Turn right', 'Hold Space: Brake', 'Hold I: Raise the arms', 'Hold K: Lower the arms', 'Hold H: Horn', 'Steering lever: left', 'Steering lever: right', 'Press 1: Dig'])
  expect(says(loader, CONTROLLER)).toContain('Hold Right stick up: Raise the arms'); expect(says(loader, CONTROLLER)).toContain('Press A: Dig')
  expect(says(drone, KEYBOARD)).toContain('Hold A or J: Aside')
})

test('a key that is changed is moved, for what is of the same kind and nowhere else', () => {
  const lift = reachOf('key i', loader, SHIPPED)!, dig = reachOf('key 1', loader, SHIPPED)!, truck: InHand = { ...loader, ofs: ['a/truck'] }
  const own = withControl(withControl([], loader, lift, 'key r'), loader, dig, 'key g'), sets = [...own, ...SHIPPED]
  expect(own.map(({ for: only, works }) => [only, works])).toEqual([[['a/loader'], { 'key r': ['do move the levers.lift'], 'key g': ['do dig'] }]])
  expect(helpOf(loader, KEYBOARD, sets).filter(({ does }) => ['Raise the arms', 'Lower the arms', 'Dig'].includes(does)).map(inSentence)).toEqual(['Hold R: Raise the arms', 'Hold K: Lower the arms', 'Press G: Dig'])
  expect(helpOf(truck, KEYBOARD, sets)).toEqual(helpOf(truck, KEYBOARD, SHIPPED))
  // Changed once more, the first is as it was; the controller is a device of its own.
  const again = withControl(own, loader, lift, 'key u')
  expect([again[0]!.works, reachOf('key r', loader, [...again, ...SHIPPED]), reachOf('right stick up', loader, [...again, ...SHIPPED])?.work.lever]).toEqual([{ 'key g': ['do dig'], 'key u': ['do move the levers.lift'] }, undefined, 'lift'])
  expect(withControl(own, loader, lift, 'button x')[0]!.works).toEqual({ 'key r': ['do move the levers.lift'], 'key g': ['do dig'], 'button x': ['do move the levers.lift'] })
  // What was kept by the words goes on, and gives way to what is changed since.
  const words: Keys = { label: 'My keys', called: {}, works: { 'key r': ['lift'] } }, since = [...withControl([words], loader, lift, 'key t'), ...SHIPPED]
  expect([reachOf('key r', truck, since)?.work.lever, reachOf('key r', loader, since), reachOf('key t', loader, since)?.work.lever]).toEqual(['lift', undefined, 'lift'])
  // A key that is given away leaves what it did, and the help says that this has none.
  expect(helpOf(loader, KEYBOARD, [...withControl([], loader, dig, 'key w'), ...SHIPPED]).find(({ does }) => does === 'Go: forward')!.controls).toEqual([])
  expect(kindsOf('a/b#2', new Map([['a/b#2', { of: 'a/c' }], ['a/c', {}]]))).toEqual(['a/b', 'a/c'])
})
test('a button of a device that no list names can be given too, and takes no key away', () => {
  const lift = reachOf('key i', loader, SHIPPED)!, own = withControl([], loader, lift, '1234:abcd button 7', 'Panel 7'), sets = [...own, ...SHIPPED]
  expect(helpOf(loader, undefined, sets).find(({ does }) => does === 'Raise the arms')!.called).toEqual(['Panel 7', 'I', 'Right stick up'])
  const pad = (id: string, mapping: string, pressed: readonly boolean[]) => ({ id, mapping, connected: true, buttons: pressed.map(is => ({ pressed: is, value: is ? 1 : 0 })), axes: [] }) as unknown as Gamepad
  const devices = devicesOf([null, pad('A panel (Vendor: 1234 Product: ABCD)', '', [false, true]), pad('1111-2222-A stick', '', [true]), pad('no numbers', '', [true]), pad('Controller (STANDARD GAMEPAD Vendor: 0001 Product: 0002)', 'standard', [true])])
  expect(devices.map(({ id, called, known }) => [id, called, known])).toEqual([['1234:abcd', 'A panel', false], ['1111:2222', 'A stick', false], ['no numbers', 'no numbers', false], ['0001:0002', 'Controller', true]])
  expect([...devicesMoved(devices)].filter(([, far]) => far > 0).map(([control]) => control)).toEqual(['button a', '1234:abcd button 2', '1111:2222 button 1'])
  // A switch that stands on, and a stick that is held, are nothing until they were let go.
  const rest = sinceRest(), at = (far: number): number => rest.of(new Map([['x', far]])).get('x')!
  expect([at(1), at(0.5), at(0), at(0.5)]).toEqual([0, 0, 0, 0.5]); rest.anew(); expect(at(1)).toBe(0)
})
test('what has no word is there when it is asked for, if one press can say it whole, and has no key until it is given one', () => {
  const FERRY: Named<ActionSpec> = { sail: { means, label: 'Sail' }, 'set speed': { means, with: { to: { means, sort: 'number' } } }, 'set lamps': { means, with: { to: { means, sort: 'text', 'one of': ['off', 'on'] } } }, call: { means, with: { who: { means, sort: 'text', 'one of': ['a'] }, text: { means, sort: 'text' } } } }
  expect(worksOf('/ferry', FERRY)).toEqual([])
  const ferry: InHand = { works: [...worksOf('/ferry', FERRY, undefined, '/ferry', true), ...worksOf('/ferry/ramp', { lower: { means } }, undefined, '/ferry', true)], ofs: ['a/ferry'] }
  expect(ferry.works.map(({ id, says }) => [id, says[1]])).toEqual([['do sail', 'Sail'], ['do set lamps.to off', 'Off'], ['do set lamps.to on', 'On'], ['do ramp: lower', 'Lower']])
  const sets = [...withControl([], ferry, { work: ferry.works[3]!, end: 1 }, 'key 1'), ...SHIPPED]
  expect([pressOf('key 1', ferry, sets), pressOf('key 2', ferry, sets)]).toEqual([{ component: '/ferry/ramp', action: 'lower' }, undefined])
})
const EYE: Named<ActionSpec> = { move: { means, with: { ahead: { ...both, lever: 'go' }, up: { ...both, label: 'Rise', lever: 'climb' }, turn: { ...both, lever: 'look across' }, roll: both } } }
const eye: InHand = { works: worksOf('view', EYE, undefined, '', true), ofs: ['view'] }
test('a view is a thing in hand too: alone it has every key, beside a machine those that look and are left', () => {
  const of = (control: string, hand: InHand, sets: readonly Keys[] = SHIPPED): string | undefined => { const reach = reachOf(control, hand, sets); return reach && `${reach.work.component} ${reach.work.name}` }, all: InHand = { ...loader, beside: eye }, lorry: InHand = { works: loader.works.filter(({ lever }) => lever !== 'lift'), ofs: ['a/lorry'], beside: eye }
  expect(['key w', 'key i', 'arrow left'].map(control => of(control, eye))).toEqual(['view ahead', 'view up', 'view turn'])
  expect(['key w', 'key i', 'arrow left'].map(control => of(control, all))).toEqual(['/loader go', '/loader lift', 'view turn'])
  // What the machine has nothing for moves no camera by a word.
  expect(of('key i', lorry)).toBeUndefined()
  // By its name it can have a key beside a machine too, in every view, and never one that the machine has.
  const up = eye.works.find(({ name }) => name === 'up')!, rises = [...withControl([], eye, { work: up, end: 1 }, 'key t'), ...SHIPPED], onW = [...withControl([], eye, { work: up, end: 1 }, 'key w'), ...SHIPPED]
  expect([of('key t', all, rises), of('key t', eye, rises), of('key w', all, onW), of('key w', eye, onW)]).toEqual(['view up', 'view up', '/loader go', 'view up'])
  expect(helpOf(all, KEYBOARD, SHIPPED).filter(({ reach }) => reach.work.component === 'view' && reach.end === 1).map(({ does, controls }) => [does, controls])).toEqual([['Ahead', []], ['Rise', []], ['Turn', ['arrow left']], ['Roll', []]])
})
test('while the brake is held the go is let go; a stick near its middle is at rest, and goes in steps', () => {
  expect([held(loader, 'key w', 'space'), held(loader, 'key w', 'space', 'key a')]).toEqual([[{ brake: 1 }], [{ turn: 1, brake: 1 }]])
  const pad = (axes: number[], ...down: number[]) => Object.fromEntries([...padMoved({ axes, buttons: Array.from({ length: 17 }, (_, n) => ({ value: down.includes(n) ? 1 : 0, pressed: down.includes(n) })) })].filter(([, far]) => far > 0))
  expect([pad([0.1, -0.14, 0, 0]), pad([0, -1, 0, 0.57]), pad([0, 0, 0, 0], 0, 6, 15)]).toEqual([{}, { 'left stick up': 1, 'right stick down': 0.5 }, { 'button a': 1, 'left trigger': 1, 'cross right': 1 }])
})

const page = () => {
  const opened: [string, Named<Data>][] = [], changed: Named<Data>[] = [], pressed: unknown[] = [], refused: Answer[] = []
  let closed = 0, hears: (answer: Answer) => void = () => undefined
  const given: HandGiven = { opens: (component, _action, sent, told) => { opened.push([component, sent]), hears = told; return { change: now => { changed.push(now) }, close: () => { closed += 1 } } }, presses: (component, action, sent) => { pressed.push([component, action, sent]) }, refused: answer => { refused.push(answer) } }
  return { opened, changed, pressed, refused, closed: () => closed, hears: (answer: Answer) => hears(answer), hand: createHand(given) }
}
test('a hand opens one request for all levers of an action, changes it, and closes it when the last is let go', () => {
  const { opened, changed, pressed, closed, hand } = page()
  expect(hand.moves('key w', 1)).toBe(false)
  // What was down before is for nothing until it was let go: a stick that is held does not move what is taken in hand.
  hand.takes(loader); expect([hand.moves('key w', 0.9), opened]).toEqual([true, []]); hand.moves('key w', 0)
  expect([hand.moves('key w', 1), hand.moves('key w', 1), hand.moves('key i', 1), hand.moves('key p', 1), hand.moves('key w', 0)]).toEqual([true, true, true, false, true])
  expect([opened, changed, closed()]).toEqual([[['/loader', { go: 1 }]], [{ go: 1, lift: 1 }, { lift: 1 }], 0])
  hand.moves('key i', 0); expect(closed()).toBe(1)
  hand.moves('key 1', 1), hand.moves('key 1', 1), hand.moves('key 1', 0); expect(pressed).toEqual([['/loader', 'dig', undefined]])
  // A lever that is drawn is a control as any other.
  hand.moves('drawn -lift', 1); expect(opened.at(-1)).toEqual(['/loader', { lift: -1 }]); hand.off(); expect(closed()).toBe(2)
})
test('a key that is down when another thing is taken in hand is silent until it was let go', () => {
  const { opened, closed, hand } = page()
  hand.takes(loader), hand.moves('key w', 1), hand.takes(drone)
  expect([opened.length, closed()]).toEqual([1, 1])
  hand.moves('key i', 1); expect(opened.at(-1)).toEqual(['/drone', { up: 5 }])
  hand.moves('key w', 0), hand.moves('key i', 0), hand.moves('key w', 1); expect(opened.at(-1)).toEqual(['/drone', { ahead: 1 }])
})
test('after a refusal the next move opens another request, and the refusal is told once', () => {
  const { opened, refused, closed, hears, hand } = page(), no: Answer = { done: false, because: 'engine', why: 'It is stuck.', instead: 'Wait.' }
  hand.takes(loader), hand.moves('key w', 1); hears(no), hears(no)
  expect([refused, closed()]).toEqual([[no], 1])
  hand.moves('key a', 1); expect(opened.at(-1)).toEqual(['/loader', { go: 1, turn: 1 }])
})
