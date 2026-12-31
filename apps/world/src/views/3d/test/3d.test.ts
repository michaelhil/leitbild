// The 3D view on the real traffic in a session in memory: what it draws is what the looks told, and hands change nothing but what the
// engine is asked. And the parts of it that need no session: the way between two places, the moment that is drawn, the hands.
import { expect, test } from 'bun:test'
import { type Answer, type Definition, type Message, type Named, type Session, definitionOver, definitionsInMemory, startSession } from '@leitbild/scenario'
import desk from '../../../scenarios/shared/definitions/people/desk.json' with { type: 'json' }
import { code as ofDispatch, definitions as toDispatch } from '../../../engines/dispatch/test/tried.ts'
import { code, files, metres, written } from '../../../engines/traffic/test/definitions.ts'
import { type Held, type Transport, type Watch, createClient } from '@leitbild/view'
import { cornersOf, metresFrom, onFrom } from '../boxes.ts'
import { type Place, createMoment, createWay } from '../between.ts'
import { goalInWords, goalOf, markOf } from '../goal.ts'
import { type Order, createHandle, createHands, handleOf, offersOf, orderOf, pedalsOf, sentBy } from '../hands.ts'
import { createShown, notDrawn, toGoAlong } from '../shown.ts'
import { EYE, bodyOf, eyeOf, eyeOver, inLink, isPlainBox, onCard, opensFor, seatOf, southBy, visual3d } from '../visual.ts'
import scenario from '../definitions/halden-drive.json' with { type: 'json' }

const CAR = '/roads/blue car', CAB = `${CAR}/cab`, all = [...written, desk, scenario] as unknown as Definition[]
/** A page of an agent, with no server between it and the session. What was sent is held for the test to read. */
const pageOf = (session: Session, agent: `person ${string}`) => {
  const sent: Message[] = [], cuts: (() => void)[] = []
  const transport: Transport = {
    send: message => { sent.push(message); return session.send(agent, message) },
    open: (message, told, broken) => {
      const gone = new AbortController(), tells = (answer: Answer): void => { if (!gone.signal.aborted) told(answer) }
      const go = (one: Message): void => { sent.push(one); void session.send(agent, one, tells, gone.signal).then(tells) }
      cuts.push(() => { gone.abort(); broken('the way to the server is lost') })
      go(message)
      return { send: go, close: () => gone.abort() }
    },
  }
  let names = 0
  const inSession = createClient({ transport, wait: () => new Promise(() => undefined), newName: () => `${agent.slice(7)}-${++names}` }).session(session.name)
  return { sent, cut: () => cuts.at(-1)!(), session: inSession, take: async (role: string, told: () => void = () => undefined): Promise<Watch> => {
    expect(await inSession.request(undefined, role, 'take')).toMatchObject({ done: true })
    const watch = await inSession.watch(role, told)
    if ('done' in watch) throw new Error(watch.why)
    return watch
  } }
}
const begin = async (): Promise<Session> => {
  const { answer, session } = await startSession({ definitions: definitionsInMemory(all), code, files, name: 'try-1', by: 'person one', scenario: 'halden-drive' })
  expect(answer).toMatchObject({ done: true }); expect(answer).not.toHaveProperty('faults')
  return session!
}
const definitions = new Map(all.map(one => [`${one.name}#1`, one])), placeOf = (watch: Watch, name = CAR): Place => watch.components.get(name)!.variables!.at as unknown as Place
/** What the hands send where the visual says no `hands`, as a car's. */
const asTheyAre = (order: Order): Named<number> => sentBy(order, undefined)
const of = (watch: Watch, name: string): unknown => watch.components.get(CAR)!.variables![name]

test('two views draw one car at one place: only where a look told it, or on the straight way between two such places', async () => {
  const session = await begin(), driver = pageOf(session, 'person one'), other = pageOf(session, 'person two')
  const cab = await driver.take(CAB), watch = await other.take('/desk'), views = [createShown(), createShown()], told: Place[] = []
  const drawnBy = (k: number, now: number) => views[k]!.at(now).find(({ name }) => name === CAR)?.place
  let now = 0, moved = 0, went: Place | undefined
  const opens = (sent: Named<number>, hears: (answer: Answer) => void) => driver.session.hold(CAB, CAR, 'steer', sent, hears), refused: Answer[] = [], hands = createHands(asTheyAre, opens, answer => refused.push(answer))
  await session.pass(3)
  hands.take({ wheel: 0, go: 1 })
  for (let k = 0; k < 60; k += 1) {
    // Real seconds never pass quite evenly, and the time told lies between two steps of the engine.
    const seconds = 0.1 + (k % 3 - 1) * 0.02
    await session.pass(seconds)
    now += seconds
    views[0]!.hear(cab.components, definitions, cab.time, now), views[1]!.hear(watch.components, definitions, watch.time, now)
    told.push(placeOf(cab))
    for (const part of [0.02, 0.05]) {
      const mine = drawnBy(0, now + part)
      expect(mine).toEqual(drawnBy(1, now + part)!)
      expect(told.some((one, i) => { const before = told[i - 1] ?? one; return metres(before, mine as never) + metres(mine as never, one as never) - metres(before, one as never) < 0.01 })).toBe(true)
      moved += went === undefined ? 0 : metres(went as never, mine as never), went = mine
    }
  }
  expect(moved).toBeGreaterThan(10)
  // It is behind by the time it takes from one answer to the next, and no more.
  expect(metres(went as never, placeOf(cab) as never)).toBeLessThan((of(cab, 'speed') as number) * 0.3)
  expect([...cab.components.keys()].filter(name => name.includes('/car-')).length).toBeGreaterThan(5)
  // When nothing is told any more, what is drawn stands at the last place told: it is not guessed on.
  expect(drawnBy(0, now + 5)).toEqual(placeOf(cab))
  // Of everything the view sent, nothing says a place.
  hands.off()
  await session.pass(0.1)
  const requests = driver.sent.filter(one => one.do === 'request' && 'action' in one && one.action === 'steer') as { with?: Named<unknown> }[]
  expect(requests.map(one => one.with)).toEqual([{ wheel: 0, go: 1 }, { wheel: 0, go: 0 }])
  expect(refused).toEqual([])
}, 30_000)

test('hands off, or a way to the server that is lost: the car is steered at rest, and the next key takes it again', async () => {
  const session = await begin(), driver = pageOf(session, 'person one'), watch = await driver.take(CAB), refused: Answer[] = []
  const hands = createHands(asTheyAre, (sent, told) => driver.session.hold(CAB, CAR, 'steer', sent, told), answer => refused.push(answer))
  const orders = async () => { await session.pass(0.2); return [of(watch, 'ordered wheel'), of(watch, 'ordered go')] }
  await session.pass(1)
  hands.take({ wheel: 1, go: 1 })
  expect(await orders()).toEqual([1, 1])
  driver.cut()
  expect(refused).toMatchObject([{ done: false, because: 'server' }])
  expect(await orders()).toEqual([0, 0])
  await session.pass(8)
  expect([of(watch, 'does'), of(watch, 'speed')]).toEqual(['steered', 0])
  hands.take({ wheel: 0, go: -1 })
  expect(await orders()).toEqual([0, -1])
  hands.off()
  expect(await orders()).toEqual([0, 0])
}, 30_000)

test('what a view may draw and go along with is said in visuals: a car has a body, a cab an eye', async () => {
  const session = await begin(), watch = await pageOf(session, 'person one').take(CAB)
  await session.pass(1)
  expect(toGoAlong(watch.components, definitions)).toEqual([{ name: CAR, label: 'Blue car' }, { name: '/roads/other car', label: 'Other car' }, { name: '/roads/patrol car', label: 'Patrol car' }, { name: '/roads/truck', label: 'Tipper truck' }])
  expect(notDrawn(watch.components, definitions)).toEqual([])
  const plain = new Map([...definitions].map(([name, one]) => [name, name === 'traffic/car#1' ? { ...one, visuals: { map: {} } } : one]))
  expect(notDrawn(watch.components, plain)).toEqual([definitions.get('traffic/car#1')!.means])
  expect(eyeOf(visual3d(definitions.get('traffic/cab#1')))).toEqual({ back: 11, up: 4.2, ahead: 14 })
})

test('between two places it turns the short way, and what was put elsewhere does not drive there', () => {
  const way = createWay(), at = (lon: number, turn: number): Place => ({ lon, lat: 59, turn })
  expect(way.at(0)).toBeUndefined()
  way.hear(1, at(11, 350)), way.hear(2, at(11.0001, 10))
  expect(way.at(0.5)).toEqual(at(11, 350))
  expect(way.at(1.5)).toEqual({ lon: expect.closeTo(11.00005, 7), lat: 59, turn: 360 })
  way.hear(2, at(11.0002, 20)), way.hear(3, at(11.1, 20))
  expect([way.at(2)!.lon, way.at(2.9)!.lon, way.at(3)!.lon, way.at(9)!.lon]).toEqual([11.0002, 11.0002, 11.1, 11.1])
  // An answer that came late, from another look, is passed over; the session that went back to what was kept is not.
  way.hear(2.9, at(12, 0))
  expect(way.at(9)).toEqual(at(11.1, 20))
  way.hear(1, at(11, 0))
  expect(way.at(9)).toEqual(at(11, 0))
})

test('the moment that is drawn runs as fast as the answers tell, late ones too, never past the last and never back', () => {
  for (const speed of [1, 10]) {
    const moment = createMoment(0.2)
    let last = -Infinity
    for (let k = 0; k < 50; k += 1) {
      moment.hear(k * 0.1 * speed, 100 + k * 0.1 + (k % 5 === 0 ? 0.06 : 0))
      const now = moment.at(100 + k * 0.1 + 0.07)!
      expect(now).toBeGreaterThanOrEqual(last), expect(now).toBeLessThanOrEqual(k * 0.1 * speed)
      // Real seconds behind the newest time there: about 0.2, whatever the speed, though every fifth answer is late.
      const behind = k * 0.1 + 0.07 - now / speed
      if (k > 10) expect(behind).toBeGreaterThan(0.1), expect(behind).toBeLessThan(0.3)
      last = now
    }
    expect(moment.at(200)).toBe(49 * 0.1 * speed)
    moment.hear(2, 201)
    expect(moment.at(201.1)).toBeLessThanOrEqual(2)
  }
})

test('keys are orders, two against each other are none; each corner of a body lies where the car is and points', () => {
  expect(orderOf(['KeyW', 'KeyA', 'ArrowUp'])).toEqual({ wheel: 1, go: 1 })
  expect(orderOf(['KeyA', 'KeyD', 'KeyS', 'KeyX'])).toEqual({ wheel: 0, go: -1 })
  const from = { lon: 11.39, lat: 59.125 }, ahead = onFrom({ ...from, turn: 90 }, 10)
  // Turned 90 degrees to the left from north, its front looks west.
  expect(metresFrom(from, ahead).map(x => Math.round(x * 100) / 100 + 0)).toEqual([-10, 0])
  const corners = cornersOf([{ name: 'a', body: { long: 4, wide: 2, high: 1.5, colour: '#ff0000' }, place: { ...from, turn: 90 } }], from), xs = corners.filter((_, i) => i % 6 === 0), ys = corners.filter((_, i) => i % 6 === 1)
  expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map(x => Math.round(x * 10) / 10)).toEqual([-2, 2, -1, 1])
})

test('what tells a heading is drawn turned so: the heading goes to the right from north, and a turn to the left', () => {
  const ship = { form: 'definition/1', name: 'ship', means: 'A ship.', visuals: { '3d': { size: [140, 20, 14], shows: { heading: 'heading' } } } } as unknown as Definition
  const view = createShown(), at = { lon: 10.5, lat: 59.4 }
  view.hear(new Map([['/ship', { name: '/ship', of: 'ship', at, where: at, variables: { heading: 90 }, contains: [] }]]) as never, new Map([['ship', ship]]), 0, 0)
  expect(view.at(0)[0]).toMatchObject({ name: '/ship', body: { long: 140, wide: 20, high: 14 }, place: { ...at, turn: -90 } })
  expect(eyeOver(view.at(0)[0]!.body).back).toBeGreaterThan(140)
  expect(eyeOver({ long: 4.5, wide: 1.8, high: 1.5, colour: '#000000' })).toEqual(EYE)
})

test('the eye of who sits in it is where its visual says a seat, and looks the other way while it goes stern first', () => {
  const visual = { size: [140, 20, 14], seat: { ahead: 1.6, right: 0.75, up: 21.6 }, shows: { astern: 'astern' } }, ship = (astern: boolean) => ({ name: '/ship', of: 'ship', variables: { astern }, contains: [] }) as never
  expect(seatOf(visual, ship(false))).toEqual({ back: -1.6, up: 21.6, ahead: 216, seated: true })
  expect(seatOf(visual, ship(true))).toMatchObject({ seated: true, turned: true })
  expect(seatOf({ size: [140, 20, 14] }, ship(false))).toBeUndefined()
})

test('from above it looks from the south, down at half a right angle or as steeply as the place says', () => {
  expect(southBy(70)).toBeCloseTo(70)
  expect(southBy(400, 60)).toBeCloseTo(230.9, 1)
  // Straight down is never quite that: the picture would have no way up.
  expect(southBy(400, 90)).toBeGreaterThan(0)
  expect(southBy(400, 90)).toBeLessThan(8)
  expect(southBy(100, 0)).toBe(southBy(100, 20))
})
test('from a role the view opens at the eye it says, else in the seat of what it is in, else over the place it says, else behind the body it is in', () => {
  const at = { lon: 10.5, lat: 59.4 }, held = (name: string, more: object = {}) => ({ name, of: 'x', contains: [], ...more }) as never, crew = held('/truck/crew', { variables: { over: at } }), truck = held('/truck')
  const body = { size: [8.3, 2.55, 3.15] }, seat = { ...body, seat: { ahead: 2.95, right: -0.61, up: 2.4 } }, says = { shows: { opens: 'over' } }
  expect(opensFor(crew, { eye: { up: 5 } }, truck, seat)).toEqual({ eye: { ...EYE, up: 5 } })
  expect(opensFor(crew, undefined, truck, seat)).toEqual({ eye: { back: -2.95, up: 2.4, ahead: 24, seated: true } })
  expect(opensFor(crew, says, truck, seat)).toMatchObject({ eye: { seated: true } })
  expect(opensFor(crew, says, truck, body)).toEqual({ at })
  // A crew in a thing with a body and no seat goes along with it; a desk in something that is not drawn opens nothing.
  expect(opensFor(crew, undefined, truck, body)).toEqual({ eye: EYE })
  expect(opensFor(held('/desk'), undefined, held('/'), undefined)).toBeUndefined()
})

test('what a unit sees near it is drawn as cars, until it is near no more; one that a role sees by itself is drawn once', () => {
  const unit = { form: 'definition/1', name: 'unit', means: 'A unit.', visuals: { '3d': { size: [6, 2, 3], shows: { near: 'near' } } } } as unknown as Definition, at = { lon: 11.39, lat: 59.125, turn: 0 }
  const view = createShown(0), hears = (time: number, list: readonly string[]) => view.hear(new Map([['/unit', { name: '/unit', of: 'unit', at, where: at, variables: { near: { list: list.map(name => ({ name, at })) } }, contains: [] }]]) as never, new Map([['unit', unit]]), time, time)
  hears(0, ['/roads/car-1', '/unit']); expect(view.at(0).map(({ name }) => name)).toEqual(['/unit', '/roads/car-1'])
  hears(1, []); expect(view.at(1).map(({ name }) => name)).toEqual(['/unit'])
})

test('where something goes is a mark at the place, or in its direction when that is farther than the picture reaches, and words on the card', () => {
  const visual = { shows: { 'goes to': 'goes to' } } as never, unit = (goal: unknown) => ({ name: '/unit', contains: [], variables: { 'goes to': goal } }) as never, from = { lon: 11.39, lat: 59.13, turn: 0 }
  const north = (metres: number) => ({ to: 'Kitchen', lon: 11.39, lat: 59.13 + metres / 111_195 })
  expect(goalOf(visual, unit(north(640)))).toEqual(north(640))
  for (const none of [null, undefined, { to: 'Contact 3' }]) expect(goalOf(visual, unit(none))).toBeUndefined()
  expect(goalOf({ shows: {} } as never, unit(north(640)))).toBeUndefined()
  const metres = (goal: { lon: number; lat: number }) => (markOf(from, goal).place.lat - from.lat) * 111_195
  expect([metres(north(640)), metres(north(25))].map(Math.round)).toEqual([60, 25])
  expect(markOf(from, from).place).toEqual({ ...from, turn: from.turn + 180 })
  // From the air it stands on the line down to the place.
  expect(markOf({ ...from, up: 150 }, north(600)).place.up).toBeCloseTo(135, 0); expect(markOf({ ...from, up: 150 }, north(30)).place.up).toBeUndefined()
  expect([goalInWords(from, north(640)), goalInWords(from, north(4_300)), goalInWords(from, { lon: 11.39, lat: 59.13 })]).toEqual(['Kitchen, 640 m', 'Kitchen, 4.3 km', '0 m'])
  // Near enough it says what is to be done there; one that says only half of that is told as any other.
  const tip = (metres: number, more: object = { within: 12, there: 'Tip here' }) => goalOf(visual, unit({ ...north(metres), ...more }))!
  expect(tip(40)).toEqual({ ...north(40), within: 12, there: 'Tip here' })
  expect([goalInWords(from, tip(40)), goalInWords(from, tip(11)), goalInWords(from, tip(11, { within: 12 })), goalInWords(from, tip(11, { there: 'Tip here' }))]).toEqual(['Kitchen, 40 m', 'Tip here', 'Kitchen, 10 m', 'Kitchen, 10 m'])
})

test('the body is the one a use sets where the visual follows it, else the one the visual says, else none', () => {
  const bodyIn = (visual: object, parameters: object) => bodyOf({ size: [4, 2, 1.5], ...visual } as never, { name: '/van', contains: [], parameters } as never), follows = { shows: { body: 'body' } }
  expect(bodyIn({ ...follows, body: 'try/van' }, { body: 'try/red-van' })).toMatchObject({ of: 'try/red-van', long: 4, wide: 2 })
  expect(bodyIn(follows, { body: 'try/red-van' })?.of).toBe('try/red-van')
  expect(bodyIn({ ...follows, body: 'try/van' }, {})?.of).toBe('try/van')
  expect(bodyIn({ ...follows, body: 'try/van' }, { body: '' })?.of).toBe('try/van')
  expect(bodyIn(follows, {})).toEqual({ long: 4, wide: 2, high: 1.5, colour: '#5b6472' })
})

test('the hands send the names and the limits of the action, as the visual says, and without that their own', () => {
  const hands = { wheel: 'turn', go: 'go' }, limits = (least: number, most: number) => ({ sort: 'number', limits: [least, most], means: 'A lever.' }) as const
  expect(sentBy({ wheel: 1, go: -1 }, { action: 'move', hands } as never)).toEqual({ turn: 1, go: -1 })
  expect(sentBy({ wheel: -1, go: 1 }, { hands } as never, { turn: limits(-35, 40), go: limits(-0.5, 1) })).toEqual({ turn: -35, go: 1 })
  expect(sentBy({ wheel: 0, go: -1 }, { hands } as never, { turn: limits(-35, 40), go: limits(-0.5, 1) })).toEqual({ turn: 0, go: -0.5 })
  // Only the hands that are named send anything; with no word of hands both do, as before.
  expect(sentBy({ wheel: 1, go: 1 }, { hands: { go: 'power', other: 'x' } } as never)).toEqual({ power: 1 })
  expect(sentBy({ wheel: 1, go: 1 }, { action: 'steer' } as never)).toEqual({ wheel: 1, go: 1 })
})

test('every change of the hands is sent under the names of the action, as the opening is: a second key, one let go, all let go', () => {
  const visual = { action: 'move', hands: { wheel: 'turn', go: 'go' } }, specs = { turn: { limits: [-35, 40] }, go: { limits: [-0.5, 1] } }, opened: unknown[] = [], changed: unknown[] = []
  let closed = 0
  const hands = createHands(order => sentBy(order, visual as never, specs as never), sent => { opened.push(sent); return { change: now => { changed.push(now) }, close: () => { closed += 1 } } }, () => undefined)
  for (const down of [['KeyW'], ['KeyW', 'KeyA'], ['KeyA'], ['KeyD', 'KeyS']]) hands.take(orderOf(down))
  expect([opened, changed, closed]).toEqual([[{ turn: 0, go: 1 }], [{ turn: 40, go: 1 }, { turn: 40, go: 0 }, { turn: -35, go: -0.5 }], 0])
  hands.off()
  expect([opened.length, changed.at(-1), closed]).toEqual([1, { turn: 0, go: 0 }, 1])
})

test('while the stop key is held the brake that a visual names is sent with 1 and go with 0, in the one request; let go, with 0', () => {
  const visual = { action: 'move', hands: { wheel: 'turn', go: 'go', brake: 'brake' } }, opened: unknown[] = [], changed: unknown[] = []
  let closed = 0
  const hands = createHands(order => sentBy(order, visual as never), sent => { opened.push(sent); return { change: now => { changed.push(now) }, close: () => { closed += 1 } } }, () => undefined)
  for (const down of [['KeyW'], ['KeyW', 'Space'], ['KeyW', 'Space', 'KeyA'], ['KeyW']]) hands.take(orderOf(down))
  expect([opened, changed, closed]).toEqual([[{ turn: 0, go: 1, brake: 0 }], [{ turn: 0, go: 0, brake: 1 }, { turn: 1, go: 0, brake: 1 }, { turn: 0, go: 1, brake: 0 }], 0])
  // Alone it opens a request of its own, which ends as the key is let go.
  hands.off(), hands.take(orderOf(['Space']))
  expect([opened.at(-1), closed]).toEqual([{ turn: 0, go: 0, brake: 1 }, 1])
  hands.take(orderOf([]))
  expect([opened.length, changed.at(-1), closed]).toEqual([2, { turn: 0, go: 0, brake: 0 }, 2])
  // Where no brake is named the key is no hand and changes nothing that is sent.
  expect([visual, { action: 'move', hands: { wheel: 'turn', go: 'go' } }, { action: 'steer' }].map(one => pedalsOf(one as never))).toEqual([['wheel', 'go', 'brake'], ['wheel', 'go'], ['wheel', 'go']])
  expect(sentBy(orderOf(['KeyW', 'Space']), { action: 'move', hands: { wheel: 'turn', go: 'go' } } as never)).toEqual({ turn: 0, go: 1 })
  expect(sentBy(orderOf(['KeyW', 'Space']), { action: 'steer' } as never)).toEqual({ wheel: 0, go: 1 })
})

/** A visual and an action of a train, as the model's own example of a handle has them. */
const train = { '3d': { size: [105.5, 3.2, 4.3], action: 'set handle', hands: { handle: 'notch' }, shows: { handle: 'handle' } } }
const notch = { sort: 'number', limits: [-6, 5], 'one of': [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], means: '5 full power, 0 rolling, -6 the emergency brake' } as const

test('hands are offered only where the visual names one this view has: a train has no wheel and no go, and nothing is sent for them', () => {
  expect(pedalsOf(train['3d'] as never)).toEqual([])
  expect(sentBy({ wheel: 1, go: 1 }, train['3d'] as never, { notch })).toEqual({})
  expect([{ action: 'steer' }, { action: 'move', hands: { go: 'power' } }, { hands: { wheel: 'turn' } }, undefined].map(visual => pedalsOf(visual as never))).toEqual([['wheel', 'go'], ['go'], [], []])
  expect([handleOf(train['3d'] as never, { notch }), handleOf(train['3d'] as never), handleOf({ action: 'steer' } as never, { notch })]).toEqual([{ name: 'notch', steps: [...notch['one of']], means: notch.means }, undefined, undefined])
})

test('a handle goes a step at a time, each a request; held on it stops at 0 and one step before either end; a refusal drops the rest', async () => {
  let told = -1, refuses = false
  const sent: number[] = [], refused: Answer[] = []
  const puts = createHandle(handleOf(train['3d'] as never, { notch })!, async ({ notch: to }) => {
    sent.push(to!)
    if (refuses) return { done: false, because: 'engine', why: 'It is locked.', instead: 'Wait.' }
    told = to!
    return { done: true }
  }, answer => { refused.push(answer) })
  const settles = (): Promise<void> => new Promise(done => setTimeout(done, 0))
  /** A press, and the key held on for as long as it goes. */
  const holds = async (by: number): Promise<number[]> => { sent.length = 0; let goes = puts(by, told); while (goes) { await settles(); goes = puts(by, told, true) } return [...sent] }
  expect([await holds(1), await holds(1), await holds(1), await holds(1)]).toEqual([[0], [1, 2, 3, 4], [5], []])
  expect([await holds(-1), await holds(-1), await holds(-1)]).toEqual([[4, 3, 2, 1, 0], [-1, -2, -3, -4, -5], [-6]])
  // Presses quicker than the answers are steps of their own, in their order; a key that is only held on waits for the answer.
  sent.length = 0
  expect([puts(1, told), puts(1, told), puts(1, told, true)]).toEqual([true, true, true])
  await settles()
  expect([sent, told]).toEqual([[-5, -4], -4])
  refuses = true, sent.length = 0
  puts(1, told), puts(1, told)
  await settles()
  expect([sent, refused.length]).toEqual([[-3], 1])
  // The next is counted from where it stands again.
  refuses = false
  puts(1, told)
  await settles()
  expect([sent, puts(1, undefined)]).toEqual([[-3, -3], false])
})

test('what takes nothing is offered of the component the hands are on and of those in it, where it may be requested', () => {
  const one = (name: string, of: string, may: readonly string[], contains: readonly string[] = []) => [name, { name, of, 'may be requested': may, contains }] as const
  const known = new Map(Object.entries({ train: { actions: { 'set handle': { means: 'Put it.', with: { notch } }, 'press awake': { means: 'Show it.' }, 'change ends': { means: 'Go over.' } } }, door: { actions: { open: { means: 'Open it.', label: 'Open the door' } } } }))
  const seen = new Map([one('/t', 'train', ['set handle', 'press awake'], ['/t/door', '/t/cab']), one('/t/door', 'door', ['open']), one('/t/cab', 'cab', []), one('/other', 'door', ['open'])])
  expect(offersOf('/t', seen as never, known as never)).toEqual([{ component: '/t', action: 'press awake', called: 'Press awake', means: 'Show it.' }, { component: '/t/door', action: 'open', called: 'Open the door', means: 'Open it.' }])
})

test('the address says one role: the one the view was opened from last, else the newest that is held', () => {
  const held = ['/supervisor', '/truck/driver', '/loader/driver']
  expect([inLink('/truck/driver', held), inLink('/gone', held), inLink(undefined, held), inLink('/gone', [])]).toEqual([['/truck/driver'], ['/loader/driver'], ['/loader/driver'], []])
})

test('a body lies with its middle ahead of its place, and is tilted as its engine tells; without that it lies flat', () => {
  const loader = (shows: object) => ({ form: 'definition/1', name: 'loader', means: 'A loader.', visuals: { '3d': { size: [4, 2, 2], middle: 1.5, shows } } }) as unknown as Definition
  const at = { lon: 11.39, lat: 59.125, turn: 0 }, drawnOf = (shows: object, pitch: number, roll: number) => {
    const view = createShown()
    view.hear(new Map([['/l', { name: '/l', of: 'loader', at, where: at, variables: { pitch, roll }, contains: [] }]]) as never, new Map([['loader', loader(shows)]]), 0, 0)
    return view.at(0)[0]!
  }
  /** The most and the least to the east, to the north and up, of the hull without the lamps. */
  const reach = (one: ReturnType<typeof drawnOf>) => { const all = cornersOf([one], { ...at, lat: 59.12 }); return [0, 1, 2].map(k => { const its = all.filter((_, i) => i % 6 === k).map(x => x - (k === 1 ? metresFrom({ ...at, lat: 59.12 }, at)[1] : 0)); return [Math.min(...its), Math.max(...its)].map(x => Math.round(x * 100) / 100 + 0) }) }
  const both = { pitch: 'pitch', roll: 'roll' }
  expect(drawnOf({}, 10, 5).place).toEqual(at)
  expect(reach(drawnOf({}, 10, 5))).toEqual([[-1, 1], [-0.5, 3.5], [0.02, 2]])
  // Its nose, 3.5 m ahead, goes down; its rear, half a metre behind its place, goes up.
  const [, along, up] = reach(drawnOf(both, 30, 0))
  expect([along![1]! < 4.05, Math.abs(up![0]! - (0.02 * Math.cos(Math.PI / 6) - 3.5 / 2)) < 0.02]).toEqual([true, true])
  // Its left, which is west, goes up: the lowest corner is one on its right, to the east.
  const all = cornersOf([drawnOf(both, 0, 30)], at), low = Math.min(...all.filter((_, i) => i % 6 === 2)), k = all.findIndex((z, i) => i % 6 === 2 && z === low)
  expect([all[k - 2]! > 0.8, low < -0.4]).toEqual([true, true])
  const way = createWay()
  way.hear(1, { ...at, pitch: 2, roll: -4 }), way.hear(2, { ...at, pitch: 4, roll: 4 })
  expect(way.at(1.5)).toEqual({ ...at, pitch: 3, roll: 0 })
})

test('what tells that it is up is drawn so far above the ground, level, and rises evenly between two places told', () => {
  const flies = { form: 'definition/1', name: 'flies', means: 'It flies.', visuals: { '3d': { size: [10, 2, 3] } } } as unknown as Definition, at = { lon: 11.39, lat: 59.125, turn: 0 }, view = createShown(0)
  const hears = (time: number, up: number): void => view.hear(new Map([['/f', { name: '/f', of: 'flies', contains: [], variables: { at: { ...at, up } } }]]) as never, new Map([['flies', flies]]), time, time)
  const heights = (now: number) => { const all = cornersOf(view.at(now), at).filter((_, i) => i % 6 === 2); return [Math.min(...all), Math.max(...all)].map(z => Math.round(z * 100) / 100) }
  hears(0, 0)
  expect(view.at(0)[0]!.place).toEqual(at); expect(heights(0)).toEqual([0.02, 3])
  hears(1, 150)
  expect(heights(1)).toEqual([150.02, 153])
  const way = createWay()
  way.hear(1, at), way.hear(2, { ...at, up: 10 }), way.hear(3, at)
  expect([1, 1.5, 2, 2.5].map(time => way.at(time)!.up ?? 0)).toEqual([0, 5, 10, 5])
})

test('what has no body and is no car by its size is a plain box of its size and colour, with no cabin and no lamps', () => {
  const at = { lon: 11.39, lat: 59.125, turn: 0 }, sized = (long: number, wide: number, high: number, of?: string) => ({ long, wide, high, colour: '#ff0000', ...(of === undefined ? {} : { of }) })
  /** Its corners, six numbers each. */
  const drawn = (body: ReturnType<typeof sized>) => { const all = cornersOf([{ name: 'a', body, place: at }], at); return Array.from({ length: all.length / 6 }, (_, i) => all.slice(i * 6, i * 6 + 6)) }
  const box = drawn(sized(11, 2.2, 3.5)), reach = [0, 1, 2].map(k => [Math.min(...box.map(one => one[k]!)), Math.max(...box.map(one => one[k]!))].map(x => Math.round(x * 100) / 100))
  // Five sides of two triangles, and every one in its paint.
  expect(box).toHaveLength(30); expect(reach).toEqual([[-1.1, 1.1], [-5.5, 5.5], [0.02, 3.5]])
  expect(box.filter(([, , , red, green, blue]) => red! < 0.5 || green !== 0 || blue !== 0)).toEqual([])
  expect([sized(4.5, 1.8, 1.5), sized(7, 2.1, 2), sized(7.1, 1.8, 1.5), sized(4.5, 2.2, 1.5), sized(4.5, 1.8, 2.1), sized(8.7, 2.55, 3.1, 'machine/tipper-truck')].map(isPlainBox)).toEqual([false, false, true, true, true, false])
  expect(drawn(sized(4.5, 1.8, 1.5)).length).toBeGreaterThan(30)
})

/** A session with ten units, which stands as it starts, and the definitions of all that is in it, as they come to a page. */
const withUnits = async (name: string) => {
  const { session } = await startSession({ definitions: toDispatch(), code: ofDispatch, name, by: 'person one', scenario: 'halden-emergency' })
  const page = pageOf(session!, 'person one'), watch = await page.take('/instructor'), store = toDispatch(), known = new Map<string, Definition>()
  /** With everything of the definitions it is of, as the client gives it to a page. */
  const whole = async (name: string): Promise<Definition> => { const own = await store.read(name) as Definition; return own.of === undefined ? own : definitionOver(await whole(own.of), own) }
  for (const { of } of watch.components.values()) if (of !== undefined) known.set(of, await whole(of))
  const units = [...watch.components.values()].filter(({ variables }) => variables?.lamps !== undefined).map(({ name }) => name)
  expect(units).toHaveLength(10)
  return { session, page, watch, units, known }
}
test('units of a dispatch are drawn where they say they are, before any time passes, and turned the way they go or went last', async () => {
  const { session, page, watch, units, known } = await withUnits('units'), view = createShown()
  for (const name of units) { const { lon, lat } = placeOf(watch, name); expect([typeof lon, typeof lat]).toEqual(['number', 'number']) }
  view.hear(watch.components, known, watch.time, 1)
  expect(view.at(2).map(({ name }) => name).sort()).toEqual([...units].sort())
  const patrol = units.find(name => name.endsWith('/patrol-1'))!, its = (what: string) => watch.components.get(patrol)!.variables![what]
  const drawn = (now: number): Place => view.at(now)!.find(({ name }) => name === patrol)!.place
  expect(await page.session.request('/instructor', '/', 'set', { session: { speed: 1 } })).toMatchObject({ done: true })
  expect(await page.session.request('/instructor', patrol, 'order', { stops: { list: [{ lon: 11.4, lat: 59.126 }] } })).toMatchObject({ done: true })
  for (let k = 0; k < 600 && its('does') !== 'holding'; k++) { await session!.pass(1); view.hear(watch.components, known, watch.time, k + 3) }
  // It stands, and its place and its heading say how it went last.
  expect(its('does')).toBe('holding'); expect(its('heading')).toEqual(expect.any(Number)); expect(its('heading')).not.toBe(0)
  expect(placeOf(watch, patrol).turn).toBe(-(its('heading') as number))
  expect(drawn(1e4).turn).toBe(-(its('heading') as number))
}, 20_000)

test('the definitions come after the one answer of a session that stands: all that has a body is drawn, and no time has passed', async () => {
  const { watch, units, known } = await withUnits('stands'), view = createShown(), came = new Map<string, Definition>()
  view.hear(watch.components, came, watch.time, 1)
  expect(view.at(2)).toEqual([])
  // One by one, as each comes from the server.
  for (const [of, definition] of known) { came.set(of, definition); view.learn(came) }
  expect(watch.time).toBe(0)
  expect(toGoAlong(watch.components, came).map(({ name }) => name).sort()).toEqual([...units].sort())
  const drawn = view.at(2)
  expect(drawn.map(({ name }) => name).sort()).toEqual([...units].sort())
  for (const { name, place } of drawn) expect([place.lon, place.lat]).toEqual([placeOf(watch, name).lon, placeOf(watch, name).lat])
})

test('a definition that comes moves nothing that is drawn, and a vehicle under way goes on as in a view that had it from the start', () => {
  const car: Definition = { form: 'definition/1', name: 'try/car', means: 'A car.', visuals: { '3d': { size: [4, 2, 1.5], shows: { heading: 'heading' } } } }, first = new Map([['try/car#1', car]])
  const both = new Map([...first, ['try/late#1', { ...car, name: 'try/late' }]]), views = [createShown(), createShown()] as const
  const cars = (k: number): Map<string, Held> => new Map(['car', 'late'].map(of => [`/${of}`, { name: `/${of}`, of: `try/${of}#1`, contains: [], variables: { at: { lon: 10.5 + k * 1e-5, lat: 59.4 }, heading: 90 } }]))
  const drawn = (view: number, now: number, name = '/car') => views[view]!.at(now).find(one => one.name === name)?.place
  let late = 0
  for (let k = 0; k < 30; k++) {
    const now = k / 10
    for (const [i, view] of views.entries()) view.hear(cars(k), i === 1 || late > 0 ? both : first, now, now)
    // Between two answers one view is told of the other definition, again and again.
    if (k >= 15) { const was = drawn(0, now + 0.03); views[0].learn(both); late++; expect(drawn(0, now + 0.03)).toEqual(was!); expect(drawn(0, now + 0.03, '/late')).toBeDefined() }
    for (const part of [0.03, 0.07]) expect(drawn(0, now + part)).toEqual(drawn(1, now + part)!)
  }
  expect(late).toBe(15)
  expect(drawn(0, 9)!.lon).toBeCloseTo(10.5 + 29e-5, 9)
  // Before anything was heard there is nothing to draw.
  const none = createShown(); none.learn(both); expect(none.at(1)).toEqual([])
})

test('the card says a list and data under names as words, and leaves out what is for the picture or no person can read', () => {
  const shows = Object.fromEntries(['label', 'body', 'length', 'lamps', 'speed', 'main signal', 'sight', 'heights', 'on'].map(name => [name, name]))
  const card = (variables: Named<unknown>) => onCard({ shows } as never, { name: '/it', contains: [], variables } as never, { form: 'definition/1', name: 'a/b', means: 'm', variables: { speed: { sort: 'number', unit: 'km/h', means: 'm' }, on: { sort: 'true or false', label: 'Engine', says: ['Stop it', 'Start it'], means: 'm' } } }).map(({ called, words }) => `${called}: ${words}`)
  expect(card({ label: 'It', body: 'tipper-truck', length: 9, lamps: ['head', 'blue'], speed: 40, 'main signal': { label: 'A 12', aspect: 'proceed', size: 0.25 }, sight: { bodies: [{ id: 1 }] }, heights: [1, 2, 3], on: null })).toEqual([
    'Lamps: head, blue', 'Speed: 40 km/h', 'Main signal: label A 12, aspect proceed, size 0.25'])
  expect(card({ lamps: [], speed: 0, on: true })).toEqual(['Lamps: none', 'Speed: 0 km/h', 'Engine: yes'])
})
