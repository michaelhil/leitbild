// A session keeps itself while it runs, and is set back to what it kept: `set` with `of`, of "/" (69, 76).
import { expect, test } from 'bun:test'
import { type Answer, type Done, type EngineCode, type Line, type SessionForm, checkDefinition, definitionsInMemory } from '../src/index.ts'
import { ONE, PUMP, TWO, UNIT, atDesk, begin, code, definition, done, from, handOf, refused, scenario, town } from './town.ts'

const means = 'For a test.', EVERY = 60, HELD = 11
const at = (time: number): object => ({ of: `session/try-1/time ${time}` })
/** At the desk, with a look at "/" open, so that the session does not rest. */
const running = async (...of: Parameters<typeof atDesk>) => {
  const hand = await atDesk(...of), told: Done[] = [], { session, port } = hand
  done(await session.look(ONE, { from, component: '/', open: true }, (answer: Answer) => void told.push(answer as Done)))
  /** Time passes a minute at a time, and the session keeps itself as a server lets it. */
  const pass = async (seconds: number): Promise<void> => {
    for (let left = seconds; left > 0; left -= EVERY) {
      await session.pass(Math.min(left, EVERY))
      if (session.isToKeepItself(EVERY)) expect(await session.keepItself(HELD)).toEqual([])
    }
  }
  const itself = async (): Promise<SessionForm> => (await hand.seen('/')).session!
  return { ...hand, told, pass, itself, backTo: async () => (await itself())['goes back to'], names: async () => port.names('session/try-1', true) }
}

test('69: a session keeps itself for each minute of its time, as many as are held, and no line says so', async () => {
  const { pass, backTo, names, look, port, session } = await running()
  expect([await backTo(), session.isToKeepItself(EVERY)]).toEqual([undefined, false])
  await pass(180)
  expect([await backTo(), session.isToKeepItself(EVERY)]).toEqual([[60, 120, 180], false])
  await pass(600)
  expect(await backTo()).toEqual([180, 240, 300, 360, 420, 480, 540, 600, 660, 720, 780])
  expect(new Set(await names())).toEqual(new Set((await backTo())!.map(time => `session/try-1/time ${time}#1`)))
  expect((await look('/')).written!.map(line => line.action)).toEqual(['take'])
  const kept = (await port.read('session/try-1/time 240'))!
  expect(checkDefinition(kept).faults).toBeUndefined()
  expect([kept.of, kept.kept, kept.session, kept.written, JSON.stringify(kept).includes('taken by')]).toEqual(['site/town#1', true, { time: 240, 'last line': 1 }, undefined, false])
})

test('76: set back, the session is as it was at that minute, whoever has a role has it, and the line says both times and no more', async () => {
  const { pass, to, variables, backTo, told, session, seen, itself, look } = await running()
  await session.request(TWO, { component: '/room/operator', action: 'take' })
  await to('stop', PUMP); await pass(60)
  const then = [await variables(PUMP), await variables(UNIT), await variables('/amb')]
  await to('start', PUMP); await to('start', '/amb'); await to('set', PUMP, { parameters: { capacity: 77 } }); await to('take out', '/room/gauge')
  await to('set', '/', { session: { speed: 2 } })
  await pass(100)
  const { answer: _answer, ...before } = { answer: 0, of: (await seen('/')).of }
  const answer = await to('set', '/', at(60))
  expect(answer).toMatchObject({ told: 'Went back to 00:01:00. It was 00:04:20.', now: { session: { time: 60 } }, was: { session: { time: 260 } } })
  // How fast somebody watches is not part of what happened: the speed stays.
  expect([answer.time, (await itself()).speed]).toEqual([60, 2])
  expect([await variables(PUMP), await variables(UNIT), await variables('/amb')]).toEqual(then)
  expect((await seen(PUMP)).parameters).toEqual({ capacity: 40 })
  expect((await seen('/room')).contains).toHaveProperty('gauge')
  expect((await seen('/room/operator')).role!['taken by']).toEqual([TWO])
  // It is of the scenario it was of: what it kept is let go in time.
  expect((await seen('/')).of).toBe(before.of)
  expect((await itself()).time).toBe(60)
  const line = (await look('/')).written!.at(-1)!
  expect(line).toEqual({ n: answer.n!, time: 260, component: '/', by: ONE, from, action: 'set', with: at(60) as never,
    answer: { done: true, told: expect.any(String) as never, now: { session: { time: 60 } }, was: { session: { time: 260 } } } } as Line)
  expect(JSON.stringify(line).length).toBeLessThan(500)
  // An open look stays, and is told the earlier time with what changed and the line.
  expect(told.at(-1)).toMatchObject({ time: 60, seen: { session: { time: 60 }, contains: { amb: { variables: { along: 0 } } } } })
  expect(told.at(-1)!.written!.at(-1)).toMatchObject({ action: 'set', n: answer.n! })
  // Till the next minute it goes forward again; then the later ones are gone.
  expect([await backTo(), (await itself())['goes forward to']]).toEqual([[60], 260])
  await to('set', '/', { session: { speed: 3 } })
  expect((await to('set', '/', at(260))).told).toBe('Went forward again to 00:04:20. It was 00:01:00.')
  expect([await backTo(), (await itself())['goes forward to']]).toEqual([[60, 180, 260], undefined])
  expect([(await seen(PUMP)).parameters, (await variables('/amb')).along, (await itself()).speed]).toEqual([{ capacity: 77 }, 100, 3])
  await to('set', '/', { ...at(60), session: { speed: 1 } })
  expect((await itself()).speed).toBe(1)
  await pass(60)
  expect([await backTo(), (await itself())['goes forward to']]).toEqual([[60, 120], undefined])
  refused(await session.request(ONE, { from, component: '/', action: 'set', with: at(260) as never }), 'name', 'there is no definition session/try-1/time 260')
})

test('76: what is written anew for a time is what it goes back to, and not what was read before', async () => {
  const { pass, to, variables } = await running()
  await pass(120); await to('set', '/', at(120)); await to('set', '/', at(60))
  await to('stop', PUMP); await pass(60); await to('start', PUMP); await pass(30)
  await to('set', '/', at(120))
  expect((await variables(PUMP)).running).toBe(false)
})

test('100: a request that is to be carried out later is as the engine had it then: it is still to come, and may still be refused', async () => {
  const { to, session, variables, look } = await running(), { n } = await to('start later', '/amb')
  await session.pass(2); await session.keepItself(HELD); await session.pass(2)
  const drove = (await variables('/amb')).along
  expect(drove).toBeGreaterThan(0)
  await to('set', '/', at(2))
  expect(await variables('/amb')).toMatchObject({ along: 0, starts: 3 })
  await session.pass(2)
  expect((await variables('/amb')).along).toBe(drove!)
  // Refused, set back, and refused again: each time it is told.
  await to('set', '/', at(2)); await to('set', '/amb', { variables: { along: 100 } }); await session.keepItself(HELD); await session.pass(2)
  await to('set', '/', at(2)); await session.pass(2)
  expect((await look('/amb', { undone: true })).written!.filter(line => line.refuses !== undefined)).toMatchObject([{ refuses: n!, time: 3 }, { refuses: n!, time: 3 }])
})
test('100: what was requested after that is undone, with no line that refuses it', async () => {
  const { pass, to, variables, look } = await running()
  await pass(60); await to('start later', '/amb', undefined)
  expect((await variables('/amb')).starts).toBe(3)
  await to('set', '/', at(60)); await pass(30)
  expect(await variables('/amb')).toMatchObject({ along: 0, going: false })
  expect((await look('/amb')).written!.some(line => line.refuses !== undefined)).toBe(false)
})

test('105: every request that stays open ends first, at the time it was; tried, none does', async () => {
  const { pass, to, look, session } = await running()
  await pass(90)
  const helm = { from, component: PUMP, action: 'drive', with: { turns: 200 }, once: 'hand', open: true } as const, gone = new AbortController()
  done(await session.request(ONE, helm, gone.signal))
  const lines = async (): Promise<Line[]> => (await look('/', { undone: true })).written as Line[]
  expect((await to('set', '/', at(60), { tried: true })).told).toBe('It would go back to 00:01:00. It is 00:01:30.')
  expect((await lines()).some(line => line.once === 'hand')).toBe(false)
  await to('set', '/', at(60))
  expect((await lines()).slice(-2)).toMatchObject([{ once: 'hand', time: 90, action: 'drive' }, { action: 'set', time: 90 }])
  // What ended is not held again under its name.
  expect(await session.request(ONE, helm, gone.signal)).toMatchObject({ done: false, because: 'message', why: expect.stringContaining('has ended') })
  // Started again from another definition it is the same (76).
  done(await session.request(ONE, { ...helm, once: 'other' }, gone.signal))
  await to('set', '/', { of: 'site/town' })
  expect((await lines()).slice(-2)).toMatchObject([{ once: 'other', time: 60 }, { action: 'set' }])
})

test('39, 76: an engine that stands keeps it from keeping itself, and going back starts it anew; one that gives nothing is told', async () => {
  let gives = true, fails = false
  const carrying: EngineCode = started => {
    let count = (started.component(started.engine)!.variables.count as number | undefined) ?? 0
    return { compute: () => { if (fails) throw new Error('worn out'); count += 1; return {} }, carries: read => { if (!gives) throw new Error('not now'); return { [read.engine]: { count } } } }
  }
  const { pass, session, seen, to, backTo, port } = await running('a/one', [definition('a/carrying', means, { engine: { code: 'carrying', moves: [] },
    variables: { count: { means, sort: 'number' } } }), scenario('a/one', { it: { of: 'a/carrying' } })], { code: { ...code, carrying } })
  await pass(60)
  const carried = (await port.read('session/try-1/time 60'))!.contains!.it!.variables!.count
  expect(carried).toBeGreaterThan(50)
  gives = false
  await session.pass(60)
  expect(await session.keepItself(HELD, true)).toEqual([{ engine: '/it', why: 'its code failed: not now' }])
  // The minute is left out and not tried again, and the session is written all the same.
  expect([session.isToKeepItself(EVERY), await backTo(), (await port.read('session/try-1'))!.contains!.it!.engine!.stands?.time]).toEqual([false, [60], 120])
  gives = true, fails = true
  await session.pass(60)
  expect([session.isToKeepItself(EVERY), (await seen('/it')).engine!.stands?.time]).toEqual([false, 120])
  expect(await session.keepItself(HELD)).toEqual([])
  fails = false
  await to('set', '/', at(60))
  expect([(await seen('/it')).engine!.stands, await backTo()]).toEqual([undefined, [60]])
  await session.keepItself(HELD)
  expect((await port.read('session/try-1/time 60'))!.contains!.it!.variables!.count).toBe(carried!)
})

test('58, 70: who may not change "/" cannot set it back, and who does not see it is not told; nobody else keeps or takes in under these names', async () => {
  const { pass, session, tryTo } = await running()
  await pass(60)
  done(await session.request(TWO, { component: '/room/operator', action: 'take' }))
  const two = handOf(session, TWO, '/room/operator')
  const { session: its } = await two.seen('/')
  expect([its!.time, its!['goes back to']]).toEqual([60, undefined])
  refused(await two.tryTo('set', '/', at(60)), 'role', '/')
  refused(await tryTo('keep', '/', { as: 'session/try-1/time 7', means }), 'name', 'keeps itself')
  done(await tryTo('keep', '/', { as: 'session/try-1/timely', means }))
  refused(await tryTo('take in', '/', { name: 'more', ...at(60) }), 'name', 'only "/"')
  refused(await tryTo('set', '/', { session: { 'goes back to': [1] } }), 'message', 'goes back to')
})

test('78: after a rest it still goes back, and a session that was set back rests as what it is of', async () => {
  const { pass, to, session, port, backTo, itself } = await running()
  await to('stop', PUMP); await pass(120); await to('set', '/', at(60))
  await session.rest()
  expect((await port.read('session/try-1'))!.of).toBe('site/town#1')
  expect([await backTo(), (await itself())['goes forward to']]).toEqual([[60], 120])
  // A server that was stopped finds them too, and may let go of one.
  await session.rest()
  const again = await begin('session/try-1', [], { definitions: port }), one = handOf(again.session)
  await port.takeAway('session/try-1/time 60#1'); again.session.wasLetGo('session/try-1/time 60#1')
  expect((await one.seen('/')).session).toMatchObject({ 'goes forward to': 120 })
  await one.to('set', '/', at(120)); expect((await one.variables(PUMP)).running).toBe(false)
  await one.to('end', '/')
  expect(await port.names('session')).toEqual([])
})

test('76: what led nowhere when it was kept holds nothing up, nor does a definition that is not for whoever sets it back', async () => {
  const mine = definition('agent/one/gauge', means, { of: 'room/indicator', kept: true })
  const names = definition('a/names', means, { parameters: { to: { sort: 'name', means } } })
  const port = definitionsInMemory([...town, mine, names, scenario('a/one', { gauge: { of: 'room/indicator' }, it: { of: 'a/names', parameters: { to: '/gauge' } },
    lead: { of: 'site/lead' } }), definition('site/lead', means, { role: { for: ['person'], sees: ['.'], requests: ['.'], changes: ['.'] } })])
  const { pass, to, session, seen } = await running('a/one', [], { definitions: port })
  await to('take in', '/', { name: 'mine', of: 'agent/one/gauge' }); await to('take out', '/gauge')
  await pass(60); await to('take out', '/mine')
  done(await session.request(TWO, { component: '/lead', action: 'take' }))
  done(await session.request(TWO, { from: '/lead', component: '/', action: 'set', with: at(60) as never }))
  expect([Object.keys((await seen('/')).contains!).includes('mine'), (await seen('/it')).parameters]).toEqual([true, { to: '/gauge' }])
})

/** The numbers of the lines, and what made each undone. */
const marks = (lines: readonly Line[] | undefined): (readonly [number, number | undefined])[] => (lines ?? []).map(line => [line.n, line.undone])
/** At 60 it kept itself; then the pump was stopped and started, and at 120 it kept itself again. */
const twice = async () => {
  const hand = await running(), { pass, to } = hand
  await to('stop', PUMP); await pass(60)
  const start = (await to('start', PUMP)).n!, set = (await to('set', PUMP, { parameters: { capacity: 77 } })).n!
  await pass(60)
  return { ...hand, start, set, stop: start - 1 }
}

test('62, 76: lines the session was set back over are left out of a look, told where it asks, and marked where it names a line', async () => {
  const { to, look, start, set, stop } = await twice(), back = (await to('set', '/', at(60))).n!
  expect(marks((await look(PUMP)).written)).toEqual([[stop, undefined]])
  expect(marks((await look(PUMP, { undone: true })).written)).toEqual([[stop, undefined], [start, back], [set, back]])
  expect(marks((await look('/', { since: start - 1 })).written)).toEqual([[start, back], [set, back], [back, undefined]])
  // Forward again they count, and what was done between does not. The lines by which it went always do.
  const between = (await to('start', '/amb')).n!, forth = (await to('set', '/', at(120))).n!
  expect(marks((await look('/', { since: stop })).written)).toEqual([[start, undefined], [set, undefined], [back, undefined], [between, forth], [forth, undefined]])
  // Back once more, what was undone before stays so, by the same line.
  const again = (await to('set', '/', at(60))).n!
  expect(marks((await look('/', { since: stop })).written)).toEqual([[start, again], [set, again], [back, undefined], [between, forth], [forth, undefined], [again, undefined]])
})

test('76: tried or refused, nothing is undone', async () => {
  const { to, tryTo, look, start } = await twice()
  await to('set', '/', at(60), { tried: true })
  refused(await tryTo('set', '/', at(7)), 'name', 'time 7')
  expect(marks((await look('/', { since: 0 })).written).filter(([, by]) => by !== undefined)).toEqual([])
  expect((await look(PUMP)).written!.some(line => line.n === start)).toBe(true)
})

test('92: a look held open is sent again the lines whose mark is another, under their numbers, and no other', async () => {
  const { to, told, start, set } = await twice(), last = (): readonly Line[] => told.at(-1)!.written!
  const back = (await to('set', '/', at(60))).n!
  expect(marks(last())).toEqual([[start, back], [set, back], [back, undefined]])
  const forth = (await to('set', '/', at(120))).n!
  expect(marks(last())).toEqual([[start, undefined], [set, undefined], [forth, undefined]])
  const next = (await to('stop', PUMP)).n!
  expect(marks(last())).toEqual([[next, undefined]])
})

test('73, 76: started again every line before is undone, but those that came with the scenario; so it is of a role that does not see "/"', async () => {
  const { to, session, look, port, start } = await twice()
  done(await session.request(TWO, { component: '/room/operator', action: 'take' }))
  await to('keep', '/', { as: 'agent/one/mine', means, written: 'all' })
  const reset = (await to('set', '/', { of: 'site/town' })).n!
  const all = (await look('/', { since: 0 })).written!
  expect(all.every(line => line.undone === (line.n === reset ? undefined : reset))).toBe(true)
  const two = handOf(session, TWO, '/room/operator')
  expect((await two.look('/room/operator')).written).toEqual([])
  expect((await two.look('/room/operator', { undone: true })).written!.map(line => line.undone)).toContain(reset)
  // A session of what was kept has the lines, and they count again when it is started again as that.
  const other = await begin('agent/one/mine', [], { definitions: port }), one = handOf(other.session)
  done(await other.session.request(ONE, { component: from, action: 'take' }))
  const later = (await one.to('stop', PUMP)).n!, anew = (await one.to('set', '/', { of: 'agent/one/mine' })).n!
  const lines = marks((await one.look('/', { since: 0 })).written)
  expect(lines).toContainEqual([start, undefined])
  expect(lines).toContainEqual([later, anew])
  expect(lines.filter(([, by]) => by !== undefined).every(([n]) => n >= other.answer.n!)).toBe(true)
})

test('72, 78: undone lines are written at rest as undone, and go forward again after it; a keep takes them along only with all', async () => {
  const { to, session, port, start, set } = await twice(), back = (await to('set', '/', at(60))).n!
  await to('keep', '/', { as: 'agent/one/all', means, written: 'all' }); await to('keep', '/', { as: 'agent/one/some', means, written: 1000 })
  const written = async (name: string) => marks((await port.read(name))!.written).filter(([n]) => n >= start && n <= back)
  expect(await written('agent/one/all')).toEqual([[start, back], [set, back], [back, undefined]])
  expect(await written('agent/one/some')).toEqual([[back, undefined]])
  await session.rest()
  expect(await written('session/try-1')).toEqual([[start, back], [set, back], [back, undefined]])
  const one = handOf((await begin('session/try-1', [], { definitions: port })).session)
  expect(marks((await one.look('/', { undone: true })).written)).toContainEqual([start, back])
  await one.to('set', '/', at(120))
  expect(marks((await one.look('/', { since: 0 })).written).filter(([, by]) => by !== undefined).every(([n]) => n > back)).toBe(true)
  expect((await one.seen('/')).session).not.toHaveProperty('last line')
})

test('76: a speed that is set alone is told as a page writes it; with anything else, all that was set is told', async () => {
  const { to, tryTo } = await running(), set = (speed: number) => ({ session: { speed } })
  expect((await to('set', '/', set(60))).told).toBe('× 60 now. It was × 1.')
  expect(done(await tryTo('set', '/', set(0), { tried: true })).told).toBe('It would stand. It is × 60 now.')
  expect((await to('set', '/', set(0))).told).toBe('Stands now. It was × 60.')
  expect(done(await tryTo('set', '/', set(10), { tried: true })).told).toBe('It would be × 10. It stands now.')
  expect(await to('set', '/', set(10))).toMatchObject({ told: '× 10 now. It stood.', now: { session: { speed: 10 } }, was: { session: { speed: 0 } } })
  expect((await to('set', '/', { session: { speed: 2, 'keep writes': 'all' } })).told).toContain('speed 2')
})
