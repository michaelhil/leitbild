// What is held (105): a lever goes back by itself when nobody holds it any more, whoever let go and however; and of several hands the farthest counts.
import { expect, test } from 'bun:test'
import type { Answer, Data, EngineCode, Given, Named, Requested } from '../src/index.ts'
import { ADA, ONE, TWO, atDesk, begin, code, definition, done, from, refused, scenario } from './town.ts'

const means = 'm'
/** A machine with three levers and a gear: its engine keeps each as it was told it last. */
const machine = async (given: Partial<Given> = {}, refuses?: (request: Requested) => boolean) => {
  const told: Requested[] = [], drives: EngineCode = () => ({
    compute: () => ({}),
    carryOut: request => {
      if (refuses?.(request)) return { done: false, why: 'it is stuck' }
      if (!request.tried) told.push(request)
      return { done: true, variables: { [request.component]: request.with } }
    },
  })
  const lever = { sort: 'number', 'springs to': 0, limits: [-1, 1], means }, all = { go: lever, turn: lever, brake: { ...lever, limits: [0, 1] }, gear: { sort: 'number', means } }
  const begun = await atDesk('a/one', [
    definition('a/desk', means, { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
    definition('a/drives', means, { engine: { code: 'drives', moves: ['a/car'] } }),
    definition('a/car', means, { variables: { go: { is: 0, means }, turn: { is: 0, means }, brake: { is: 0, means }, gear: { is: 0, means } }, actions: { drive: { means, with: all } } }),
    definition('a/pedals', means, { actions: { press: { means, with: all } } }),
    scenario('a/one', { drives: { of: 'a/drives' }, car: { of: 'a/car' }, pedals: { of: 'a/pedals', link: { to: 'car', as: { press: 'drive' } } }, desk: { of: 'a/desk' }, second: { of: 'a/desk' } }),
  ], { code: { ...code, drives }, ...given })
  const { session, variables } = begun
  done(await session.request(TWO, { component: '/desk', action: 'take' }))
  done(await session.request(ADA, { component: '/second', action: 'take' }))
  /** `open` null: it is let go. */
  const hand = (agent: string, role: string, component = '/car', action = 'drive') => (sent: Named<Data>, open: true | number | null = true, once = 'hand', until?: AbortSignal): Promise<Answer> =>
    session.request(agent as typeof ONE, { from: role, component, action, with: sent, once, ...(open === null ? {} : { open }) }, until)
  const stands = async (): Promise<readonly Data[]> => { const { go, turn, brake, gear } = await variables('/car'); return [go!, turn!, brake!, gear!] }
  return { ...begun, told, stands, one: hand(ONE, from), two: hand(TWO, '/desk'), ada: hand(ADA, '/second'), pedals: hand(ONE, from, '/pedals', 'press') }
}

test('a lever springs back when its request ends, also when whoever sent it is gone; what is no lever stays', async () => {
  const { session, one, stands, told, look } = await machine(), way = new AbortController()
  done(await one({ go: 0.5, gear: 2 })); await session.pass(100)
  expect(await stands()).toEqual([0.5, 0, 0, 2])
  done(await one({ go: 0.5, gear: 2 }, null))
  expect(await stands()).toEqual([0, 0, 0, 2])
  expect(told.at(-1)).toEqual({ component: '/car', action: 'drive', from, with: { go: 0 }, 'let go': ['go'] })
  done(await one({ turn: -1 }, true, 'other', way.signal))
  way.abort(); await session.pass(0.1)
  expect(await stands()).toEqual([0, 0, 0, 2])
  // One line for each, with what was held.
  expect((await look('/car')).written?.map(line => line.with)).toEqual([{ go: 0.5, gear: 2 }, { turn: -1 }])
  // Gone already when it comes: carried out, and let go at once.
  done(await one({ go: 1 }, true, 'late', way.signal))
  expect(await stands()).toEqual([0, 0, 0, 2])
})

test('held for so many seconds, it ends by itself unless it is sent again; sent again as it was the engine is asked nothing', async () => {
  const { session, ada, stands, told } = await machine()
  expect(done(await ada({ go: 1 }, 2))['held for']).toBe(2)
  await session.pass(1.5)
  expect(done(await ada({ go: 1 }, 2))['held for']).toBe(2)
  expect(told).toHaveLength(1)
  await session.pass(1.5)
  expect(await stands()).toEqual([1, 0, 0, 0])
  await session.pass(1)
  expect(await stands()).toEqual([0, 0, 0, 0])
  // It does not come back by being sent again, and is told why it ended and what to do.
  const late = refused(await ada({ go: 1 }, 2), 'message', 'has ended, since for 2 seconds nothing came from you')
  expect(late.instead).toContain('send it again sooner')
  expect(await stands()).toEqual([0, 0, 0, 0])
  // Ended by whoever held it, it was not late, and nothing is said of seconds.
  done(await ada({ go: 1 }, 2, 'other')); done(await ada({ go: 1 }, null, 'other'))
  expect(refused(await ada({ go: 1 }, 2, 'other'), 'message', 'has ended: it is not held any more').why).not.toContain('seconds')
})

test('to hold on is no new request: it counts against no limit, writes no line, and a look is told nothing of it', async () => {
  const { session, one, stands, told } = await machine({ limits: { requests: 4, 'requests in': 1000 } }), seen: Answer[] = []
  done(await session.look(ONE, { from, component: '/car', open: true }, answer => seen.push(answer)))
  done(await one({ go: 1 }, 2))
  const { length } = seen, before = told.length, { n } = done(await one({ go: 1 }, 2))
  for (let k = 0; k < 20; k += 1) expect(done(await one({ go: 1 }, 2)).n).toBe(n)
  expect([seen.length, told.length, await stands()]).toEqual([length, before, [1, 0, 0, 0]])
  // To move it while it is held is none either, and to let go never is.
  for (let k = 1; k < 10; k += 1) done(await one({ go: k / 10 }, 2))
  done(await one({ go: 0 }, null)); expect(await stands()).toEqual([0, 0, 0, 0])
})

test('it ends in the middle of a long pass at its second, also while the time stands', async () => {
  const { session, to, ada, look } = await machine()
  done(await ada({ go: 1 }, 2)); await session.pass(10)
  expect((await look('/car')).written?.at(-1)).toMatchObject({ time: 2, with: { go: 1 } })
  await to('set', '/', { session: { speed: 0 } })
  done(await ada({ go: 1 }, 2, 'again')); await session.pass(3)
  expect((await look('/car')).written?.at(-1)).toMatchObject({ once: 'again', time: 10 })
})

test('with no number it is held as long as whoever runs the server says, and a word that waits its turn counts', async () => {
  const { session, one, stands } = await machine({ 'held for': 3 })
  expect(done(await one({ go: 1 }))['held for']).toBe(3)
  // The session is late: ten seconds pass in it at once, and the hand has sent its word meanwhile.
  const passes = session.pass(10), again = one({ go: 1 })
  await passes; expect(done(await again)['held for']).toBe(3)
  expect(await stands()).toEqual([1, 0, 0, 0])
  await session.pass(3)
  expect(await stands()).toEqual([0, 0, 0, 0])
  // Left out, it is held until it is ended or whoever sent it is gone.
  const other = await machine()
  expect(done(await other.one({ go: 1 }))['held for']).toBeUndefined()
  await other.session.pass(1000)
  expect(await other.stands()).toEqual([1, 0, 0, 0])
})

test('a lever that is left out of what is sent next is let go, and the others stay', async () => {
  const { one, stands, told } = await machine()
  done(await one({ go: 1, turn: 0.5 }))
  done(await one({ turn: 0.5 }))
  expect(await stands()).toEqual([0, 0.5, 0, 0])
  expect(told.at(-1)).toMatchObject({ with: { go: 0, turn: 0.5 }, 'let go': ['go'] })
})

test('of several hands the one that moved a lever farthest counts, of two as far the newer, and the lever goes back to where another still has it', async () => {
  const { one, two, pedals, stands, told } = await machine()
  done(await one({ brake: 1 })); done(await two({ brake: 0, go: 0.5 }))
  expect(await stands()).toEqual([0.5, 0, 1, 0])
  done(await two({ go: 0.5, turn: 1 })); done(await one({ brake: 1, turn: -1 }))
  expect(await stands()).toEqual([0.5, -1, 1, 0])
  done(await one({ brake: 1, turn: -1 }, null))
  expect(await stands()).toEqual([0.5, 1, 0, 0])
  // Through a link it is the same lever.
  done(await pedals({ go: -0.2 }, true, 'pedals'))
  expect(await stands()).toEqual([0.5, 1, 0, 0])
  done(await two({ go: 0.5, turn: 1 }, null))
  expect(await stands()).toEqual([-0.2, 0, 0, 0])
  // Of a hand that changes nothing when it goes the engine is told nothing.
  done(await two({ go: 0.1 }, true, 'small'))
  const many = told.length
  done(await two({ go: 0.1 }, null, 'small'))
  expect(told).toHaveLength(many)
  done(await pedals({ go: -0.2 }, null, 'pedals'))
  expect(await stands()).toEqual([0, 0, 0, 0])
})

test('what is ordered without being held is newer than every hand, and stays', async () => {
  const { to, one, stands } = await machine()
  done(await one({ go: 1, turn: 1 }))
  await to('drive', '/car', { go: 0.2 })
  done(await one({ go: 1, turn: 1 }, null))
  expect(await stands()).toEqual([0.2, 0, 0, 0])
})

test('tried under the name of what is held, it is only told, and the hold stays as it was', async () => {
  const { session, one, stands, look } = await machine()
  done(await one({ go: 0.5 }))
  done(await session.request(ONE, { from, component: '/car', action: 'drive', with: { go: 1 }, once: 'hand', open: true, tried: true }))
  expect(await stands()).toEqual([0.5, 0, 0, 0])
  done(await one({ go: 0.5 }, null))
  expect((await look('/car')).written?.at(-1)).toMatchObject({ with: { go: 0.5 } })
})

test('whoever leaves the role lets go; so does a session that rests; and an engine that refuses to let go is told to whoever runs the server', async () => {
  const { session, two, one, stands } = await machine()
  done(await two({ go: 1 })); done(await session.request(TWO, { component: '/desk', action: 'leave' }))
  expect(await stands()).toEqual([0, 0, 0, 0])
  done(await one({ turn: 1 })); await session.rest()
  expect(await stands()).toEqual([0, 0, 0, 0])
  const tells: string[] = [], stuck = await machine({ tells: words => tells.push(words) }, request => request['let go'] !== undefined)
  done(await stuck.one({ go: 1 })); done(await stuck.one({ go: 1 }, null))
  expect(await stuck.stands()).toEqual([1, 0, 0, 0])
  expect(tells).toEqual(['/drives did not let go of the levers of /car: it is stuck'])
})

test('the engine is told whether whoever held a lever let go of it, or is gone', async () => {
  const { session, one, two, told } = await machine(), way = new AbortController(), last = (): readonly unknown[] => [told.at(-1)!['let go'], told.at(-1)!.gone]
  done(await one({ brake: 1 })); done(await one({ brake: 1 }, null))
  expect(last()).toEqual([['brake'], undefined])
  // Left out of what is sent next, it was let go too.
  done(await one({ brake: 1, go: 1 }, true, 'next')); done(await one({ go: 1 }, true, 'next'))
  expect(last()).toEqual([['brake'], undefined])
  done(await one({ go: 1 }, null, 'next'))
  done(await one({ brake: 1 }, 2, 'late')); await session.pass(3)
  expect(last()).toEqual([['brake'], true])
  done(await one({ brake: 1 }, true, 'lost', way.signal)); way.abort(); await session.pass(1)
  expect(last()).toEqual([['brake'], true])
  done(await two({ brake: 1 })); done(await session.request(TWO, { component: '/desk', action: 'leave' }))
  expect(last()).toEqual([['brake'], true])
})

test('a request says for how long it is held with a number above 0, and a look stays open with no number', async () => {
  const { session } = await begin()
  for (const open of [0, -1, false, '2']) refused(await session.send(ONE, { do: 'request', session: 'try-1', from, component: '/amb', action: 'start', once: 'a', open }), 'message', 'open')
  refused(await session.send(ONE, { do: 'look', session: 'try-1', from, component: '/amb', open: 2 }), 'message', 'open')
})
