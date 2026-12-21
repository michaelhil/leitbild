// What happens to a scene: arranging, playing, Reset, and a new scene from this one.
import { expect, test } from 'bun:test'
import { another, apply, change, difference, edits, faults, free, play, playing, reset, sinceArranged, standsOn, touched, type Edit, type Scene, type Stand, type Things } from '../src/index.ts'
import { app, halden, quarry } from './scene-example.ts'

const start: Stand = { arranged: halden }, lookup = app.scene, crew = (n: number): Edit => ({ alter: { 'ambulance-1': { set: { crew: n } } } })
const now = (s: Stand) => s.now!.scene, sound = (s: Scene, done: readonly string[] = [], scene = lookup) => expect(faults(s, { ...app, ...(scene && { scene }) }, done)).toEqual([])
const nothing = { came: [], gone: [], other: [] }
/** As the runner does it: the call comes at 30 s. */
const called = (s: Stand): Stand => { const x = change(s, { add: (halden.events!.call!.do[0] as { add: Things }).add }, false, lookup); return { ...x, now: { ...x.now!, time: 30, done: ['call'] } } }

test('before Play everything arranges; afterwards only arranging stays, and Reset returns to it', () => {
  let s = change(start, crew(1))
  expect(s.now).toBeUndefined(); expect(s.arranged.parts['ambulance-1']!.set).toEqual({ crew: 1 }); expect(sinceArranged(s)).toEqual(nothing)
  s = play(s, lookup); expect(play(s)).toBe(s)
  s = change(s, crew(4)); s = change(s, { remove: ['grid'] })
  expect(s.arranged.parts['ambulance-1']!.set).toEqual({ crew: 1 })
  expect(sinceArranged(s, lookup)).toEqual({ came: [], gone: ['grid', 'connections.line'], other: ['ambulance-1'] })
  s = change(s, { write: { conditions: { weather: { visibilityM: 100 } }, roles: { driver: null } } })
  expect(sinceArranged(s, lookup)).toEqual({ came: [], gone: ['grid', 'connections.line', 'roles.driver'], other: ['ambulance-1', 'conditions.weather'] })
  // Arranged while it plays: in both, and Reset keeps it, without what was only played.
  s = change(s, { add: { new: { is: 'desk' } }, in: 'building' }, true)
  expect(now(s).parts['ambulance-1']!.set).toEqual({ crew: 4 })
  s = reset(s)
  expect(s.now).toBeUndefined(); expect(difference(change(start, crew(1)).arranged, s.arranged)).toEqual({ came: ['new'], gone: [], other: [] })
  sound(s.arranged)
})

test('a setting given back is the component\'s own again', () => {
  expect(apply(halden, { alter: { 'ambulance-1': { set: { crew: null }, label: 'A 1' } } }).parts['ambulance-1']).toEqual({ is: 'blue-ambulance', label: 'A 1', at: { lon: 11.39, lat: 59.12 } })
  expect(() => apply(halden, { remove: ['nobody'] })).toThrow('not a thing'); expect(() => apply(halden, { add: { grid: { is: 'grid' } } })).toThrow('there already')
})

test('what goes takes its cables with it, what points at it, and what was planned for it', () => {
  const s = apply(halden, { remove: ['unit-2'] })
  expect(difference(halden, s)).toEqual({ came: [], gone: ['unit-2', 'building', 'desk', 'connections.line'], other: ['wall'] })
  expect(s.parts.wall!.set).toEqual({ right: { to: 'quarry/loader-a' } }); sound(s)
  // An inner scene goes with everything that names something in it.
  const t = apply(halden, { remove: ['quarry'] })
  expect(t.parts.wall!.set).toEqual({ left: { to: 'unit-2', view: 'alarms' } }); expect(t.events!.call!.do).toHaveLength(1); sound(t)
})

test('a scene that has played is still a scene', () => {
  const s = called(play(start, lookup))
  expect(faults(now(s), app).map(f => f.code)).toEqual(['same-name']); sound(now(s), s.now!.done, playing(s.now!))
  expect(sinceArranged(s, lookup)).toEqual({ came: ['c-1'], gone: [], other: [] })
})

test('what only came while it played can be arranged, and then stays whole', () => {
  const s = change(called(play(start, lookup)), { alter: { 'c-1': { label: 'C 1' } } }, true)
  expect(s.arranged.parts['c-1']).toEqual({ is: 'call', label: 'C 1', at: { lon: 11.375, lat: 59.118 } })
  // Taken away again while arranging, it is gone from both.
  expect(change(s, { remove: ['c-1'] }, true).arranged.parts['c-1']).toBeUndefined()
  expect(change(called(play(start, lookup)), { remove: ['c-1'] }, true).arranged).toEqual(halden)
})

test('an inner scene plays along as it was at Play; it is arranged where it belongs', () => {
  let s = play(start, lookup)
  expect(s.now!.inner).toEqual({ quarry })
  const move: Edit = { alter: { 'quarry/loader-a': { at: { pos: [1, 2, 0] } } } }
  expect(() => change(s, move, true)).toThrow('arrange it there'); expect(() => change(start, move)).toThrow('arrange it there')
  s = change(s, move)
  expect(s.now!.inner.quarry!.parts['loader-a']!.at).toEqual({ pos: [1, 2, 0] }); expect(sinceArranged(s, lookup)).toEqual({ came: [], gone: [], other: ['quarry/loader-a'] })
  // Improved meanwhile, it is the improved one after Reset.
  const better = { ...quarry, label: 'Better' }
  expect(play(reset(s), () => undefined).now!.inner).toEqual({}); expect(play(reset(s), is => is === 'quarry' ? better : undefined).now!.inner.quarry!.label).toBe('Better')
  // One that comes while it plays, plays from then on.
  expect(Object.keys(change(s, { add: { second: { is: 'quarry' } } }, false, lookup).now!.inner)).toEqual(['quarry', 'second'])
})

test('a new scene from the middle begins there, and returns there', () => {
  const s = called(play(start, lookup)), tripped: Stand = { ...s, now: { ...s.now!, time: 75, done: ['call', 'answer', 'quarry/shift'], states: { plant: { things: { 'unit-2': { tripped: true } }, rest: 7 } } } }
  const b = another(tripped, 'after-the-trip', 'After the trip')
  expect(b.arranged).toMatchObject({ id: 'after-the-trip', from: { scene: 'halden', at: 75 } }); expect(Object.keys(b.arranged.events!)).toEqual(['rain']); expect(Object.keys(b.begins!.inner.quarry!.events!)).toEqual(['late'])
  sound(b.arranged)
  const begun = play(b, lookup), later: Stand = { ...begun, now: { ...begun.now!, time: 900, states: {} } }
  expect(begun.now).toMatchObject({ time: 75, done: [], states: { plant: { rest: 7 } } }); expect(sinceArranged(begun, lookup)).toEqual(nothing)
  expect(play(reset(later), lookup)).toEqual(begun)
  // What is taken out of it takes what was remembered of it along.
  expect(change(b, { remove: ['unit-2'] }).begins!.states).toEqual({ plant: { things: {}, rest: 7 } }); expect(change(begun, { remove: ['unit-2'] }).now!.states).toEqual({ plant: { things: {}, rest: 7 } })
  // From one that has not played: as arranged, and it begins at the beginning.
  expect(another(start, 'copy', 'Copy')).toEqual({ arranged: { ...halden, id: 'copy', label: 'Copy', from: { scene: 'halden' } } })
})

test('from one scene to another and back, in the changes there are', () => {
  const done = (s: Scene, e: readonly Edit[]) => e.reduce(apply, s), { grid: _, ...rest } = halden.parts, unit = halden.parts['unit-2']!
  const others: Scene[] = [
    halden, apply(halden, { remove: ['unit-2'] }), apply(halden, { remove: ['quarry', 'ambulance-1'] }), apply(halden, crew(1)), apply(halden, { alter: { 'ambulance-1': { set: { crew: null } } } }),
    apply(halden, { write: { conditions: { weather: null }, connections: { line: null }, roles: { one: null } } }),
    // The building stands by itself now, the desk is another thing, and the grid has gone while everything else stayed.
    { ...halden, parts: { ...halden.parts, 'unit-2': { is: unit.is, at: unit.at!, parts: {} }, building: { is: 'building', at: { lon: 11.4, lat: 59 }, parts: { desk: { is: 'board' } } } } }, { ...halden, parts: rest, connections: {} },
  ]
  for (const a of others) for (const b of others) { const e = edits(a, b); expect(difference(done(a, e), b)).toEqual(nothing); if (a === b) expect(e).toEqual([]) }
  // One change, one word.
  expect(edits(halden, others[3]!)).toEqual([crew(1)]); expect(edits(halden, others[1]!)).toEqual([{ remove: ['unit-2'] }])
})

test('an earlier change can be taken back while no later one stands on it', () => {
  const changes = (...es: Edit[]) => { let s = halden; return es.map(e => { const b = apply(s, e), t = touched(edits(s, b), edits(b, s)); s = b; return t }) }
  const on = (...es: [Edit, Edit]) => { const [a, b] = changes(...es); return standsOn(b!, a!) }
  const add: Edit = { add: { mast: { is: 'mast', at: { lon: 11.4, lat: 59 } } } }, set = (id: string, x: Record<string, unknown>): Edit => ({ alter: { [id]: { set: x } } }) as Edit
  // The same property again; another property of the same thing does not matter.
  expect(on(crew(1), crew(3))).toBe(true); expect(on(crew(1), set('ambulance-1', { siren: true }))).toBe(false); expect(on(crew(1), set('unit-2', { crew: 1 }))).toBe(false)
  // A name it did not have can only go with the thing, so that one is whole.
  expect(on(crew(1), { alter: { 'ambulance-1': { label: 'The first' } } })).toBe(true)
  // What came: set, filled, pointed at, connected or gone since.
  expect(on(add, set('mast', { height: 30 }))).toBe(true); expect(on(add, { add: { lamp: { is: 'lamp' } }, in: 'mast' })).toBe(true); expect(on(add, set('ambulance-1', { follows: { to: 'mast' } }))).toBe(true)
  expect(on(add, { write: { connections: { feed: { a: { part: 'mast' }, b: { part: 'grid' } } } } })).toBe(true); expect(on(add, { remove: ['mast'] })).toBe(true); expect(on(add, crew(1))).toBe(false)
  expect(on(add, { write: { events: { light: { at: 5, do: [{ alter: { mast: { label: 'Lit' } } }] } } } })).toBe(true)
  // What went, and what it stood in, or pointed at, has gone since; and what is written in the named tables.
  expect(on({ remove: ['unit-2'] }, { add: { 'unit-2': { is: 'mast' } } })).toBe(true)
  const [, put, gone] = changes(add, { add: { lamp: { is: 'lamp' } }, in: 'mast' }, { remove: ['mast'] }); expect(standsOn(gone!, put!)).toBe(true); expect(standsOn(put!, gone!)).toBe(true)
  // Of three changes the newest is free, and what nothing later stands on.
  expect(free(changes(crew(1), add, crew(3)).reverse())).toEqual([true, true, false])
  expect(on({ write: { conditions: { weather: 'rain' } } }, { write: { conditions: { weather: 'snow' } } })).toBe(true); expect(on({ write: { conditions: { weather: 'rain' } } }, { write: { conditions: { light: 'dusk' } } })).toBe(false)
})

test('a setting that held only what has gone goes as well; what else it held stays', () => {
  const s = apply(apply(halden, { add: { mast: { is: 'mast' } } }), { alter: { 'ambulance-1': { set: { left: { point: { to: 'mast', view: 'top' } }, both: { one: { to: 'mast' }, two: { to: 'unit-2' } }, many: [{ to: 'mast' }, { to: 'unit-2' }] } } } })
  const set = apply(s, { remove: ['mast'] }).parts['ambulance-1']!.set!
  expect('left' in set).toBe(false); expect([set.both, set.many]).toEqual([{ two: { to: 'unit-2' } }, [{ to: 'unit-2' }]])
})
