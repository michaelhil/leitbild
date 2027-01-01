import { expect, test } from 'bun:test'
import { norway } from '../../../engines/rail/laws/engine/country.ts'
import { createNetwork } from '../../../engines/rail/laws/engine/network.ts'
import { practiceLine } from '../line/practice.ts'
import { beginRailway, createRailway, type Railway, type RailwayState, type TrainPlan } from '../../../engines/rail/laws/engine/railway.ts'
import { kinds, regional } from './random-run.ts'
import { plainLine } from './random-runs.ts'

// Station 0 and 2 have two tracks and an end; trains meet at station 1.
const line = practiceLine({ loops: [{ tracks: 2, lengthM: 700 }, { tracks: 2, lengthM: 780 }, { tracks: 2, lengthM: 700 }], between: [{ lengthM: 5_000, kmh: 130, crossings: [2_500] }, { lengthM: 5_000, kmh: 130, crossings: [] }] })
const net = createNetwork(line)
const at = (station: number, track: number, direction: 'down' | 'up'): TrainPlan['comes'] => {
  const exit = net.signal(`st${station}-${direction === 'down' ? 's' : 'n'}${track}`)
  return { track: exit.track, at: exit.at + (direction === 'down' ? -20 : 20) }
}
const begin = (...plans: TrainPlan[]): Railway => {
  const r = createRailway(net, norway, kinds, beginRailway(net))
  for (const plan of plans) r.add(plan)
  r.step(); return r
}
const south = (driver: 'automatic' | 'hand' = 'automatic'): TrainPlan => ({ id: 'S', kind: regional.id, direction: 'down', comesAt: 0, comes: at(0, 1, 'down'), driver })
const north = (driver: 'automatic' | 'hand' = 'automatic'): TrainPlan => ({ id: 'N', kind: regional.id, direction: 'up', comesAt: 0, comes: at(2, 1, 'up'), driver })
const run = (r: Railway, seconds: number, until: () => boolean = () => false, each: () => void = () => undefined): number => {
  let n = 0
  while (n < seconds * 10 && !until()) { each(); r.step(); n++ }
  return n / 10
}
const speed = (r: Railway, id: string): number => r.state.trains[id]!.motion.speed * 3.6
const head = (r: Railway, id: string) => r.state.trains[id]!.motion.head
const what = (r: Railway): string[] => r.state.incidents.map(i => i.what)

test('two trains meet at the middle station and both reach the end, each standing before its signal', () => {
  const r = begin(south(), north())
  expect(r.ask('st0-s1>st1-a', 'a')).toBeUndefined()
  expect(r.ask('st2-n1>st1-b', 'a')).toBeUndefined()
  expect(r.ask('st1-a>st1-s1', 'a')).toBeUndefined()
  // Its safety stretch runs over the points the other needs: one at a time.
  expect(r.ask('st1-b>st1-n2', 'a')?.reason).toContain('Station 1')
  let both = false
  run(r, 1_500, () => both, () => { if (r.ask('st1-b>st1-n2', 'a') === undefined) both = true })
  expect(both).toBe(true)
  run(r, 600, () => speed(r, 'S') === 0 && speed(r, 'N') === 0 && head(r, 'S').track === 'st1-t1' && head(r, 'N').track === 'st1-t2')
  expect(net.signal('st1-s1').at - head(r, 'S').at).toBeWithin(17, 24)
  expect(head(r, 'N').at - net.signal('st1-n2').at).toBeWithin(17, 24)
  let left = ['st1-s1>st2-a', 'st2-a>st2-s1', 'st1-n2>st0-b', 'st0-b>st0-n1']
  run(r, 1_500, () => left.length === 0 && head(r, 'S').track === 'st2-t1' && head(r, 'N').track === 'st0-t1' && speed(r, 'S') === 0 && speed(r, 'N') === 0, () => { left = left.filter(route => r.ask(route, 'a') !== undefined) })
  expect([head(r, 'S').track, head(r, 'N').track]).toEqual(['st2-t1', 'st0-t1'])
  expect(what(r)).toEqual([])
  run(r, 120)
  expect(r.state.interlocking.routes).toEqual({})
  expect(r.state.interlocking.holds).toEqual({})
})

test('what cannot be had is refused in words that name what stands in the way', () => {
  const r = begin(south(), north())
  expect(r.ask('st0-s1>st1-a', 'a')).toBeUndefined()
  expect(r.ask('st1-n1>st0-b', 'a')?.reason).toBe('the line Station 0 to Station 1 is held for the route from Station 0 S1 to Station 1 A')
  expect(r.ask('st0-s2>st1-a', 'a')?.code).toBe('held')
  expect(r.close('l1', 'Kari', 'tree on the line')).toBeUndefined()
  expect(r.ask('st2-n1>st1-b', 'a')?.reason).toBe('the line Station 1 to Station 2 is closed by Kari: tree on the line')
  expect(r.close('l0', 'Kari', '')?.code).toBe('held')
  expect(r.reopen('l1')).toBeUndefined()
  expect(r.ask('st2-n1>st1-b', 'a')).toBeUndefined()
})

test('a signal clears only when its points lie right', () => {
  const r = begin(south())
  r.ask('st0-s2>st1-a', 'a')
  expect(r.aspect('st0-s2')).toBe('stop')
  run(r, norway.pointsS - 1); expect(r.aspect('st0-s2')).toBe('stop')
  run(r, 2); expect(r.aspect('st0-s2')).toBe('reduced')
})

test('a route taken back is free at once with no train near, and locked for 90 s in front of one', () => {
  const far = begin(south())
  far.ask('st1-s1>st2-a', 'a'); run(far, 10)
  expect(far.takeBack('st1-s1>st2-a')).toBeUndefined()
  expect(far.state.interlocking.holds).toEqual({})
  const near = begin({ ...south(), held: true })
  near.ask('st0-s1>st1-a', 'a'); run(near, 10)
  expect(near.aspect('st0-s1')).toBe('proceed')
  expect(near.takeBack('st0-s1>st1-a')).toBeUndefined()
  expect(near.aspect('st0-s1')).toBe('stop')
  run(near, norway.cancelS - 1); expect(near.ask('st1-n1>st0-b', 'a')?.code).toBe('held')
  run(near, 2); expect(near.state.interlocking.holds).toEqual({})
})

test('a driver who starts against red at full power stands before the points', () => {
  const r = begin(south('hand'))
  run(r, 60, undefined, () => { r.setNotch('S', 5) })
  expect(what(r)).toEqual(['passed-stop'])
  expect(speed(r, 'S')).toBe(0)
  expect([...net.sectionsOf(r.body('S'))]).toEqual(['st0-1'])
  expect(r.setNotch('S', 0)).toBeUndefined()
  expect(r.releaseStop('S')?.reason).toContain('Call the dispatcher')
  expect(r.ask('st0-s1>st1-a', 'a')).toBeUndefined()
  run(r, 10)
  expect(r.releaseStop('S')).toBeUndefined()
  r.setNotch('S', 5); run(r, 20)
  expect(speed(r, 'S')).toBeGreaterThan(20)
})

test('no way is set for a train that still runs past red; once it stands, it gets one', () => {
  const r = begin(south('hand'))
  r.setNotch('S', 5)
  run(r, 60, () => r.state.trains['S']!.stop.past !== undefined)
  expect(speed(r, 'S')).toBeGreaterThan(0)
  expect(r.ask('st0-s1>st1-a', 'a')?.reason).toContain('ask again when it stands')
  run(r, 60, () => speed(r, 'S') === 0)
  expect(r.ask('st0-s1>st1-a', 'a')).toBeUndefined()
  r.setNotch('S', 0); run(r, 10)
  expect(r.releaseStop('S')).toBeUndefined()
})

test('a train that was told to go on is held before the points when its route has been taken back', () => {
  const r = begin(south('hand')), S = r.state.trains['S']!, creep = (kmh: number) => () => { r.pressAwake('S'); const want = speed(r, 'S') < kmh ? 3 : -4; if (S.notch !== want) r.setNotch('S', want) }
  r.ask('st0-s1>st1-a', 'a'); r.ask('st1-a>st1-s1', 'a'); r.ask('st1-s1>st2-a', 'a'); run(r, 10)
  run(r, 900, () => S.motion.head.track === 'st1-t1' && S.motion.head.at > 200, creep(60))
  run(r, 60, () => speed(r, 'S') === 0, () => { r.setNotch('S', -5) })
  expect(S.stop.watches).toBeUndefined()
  expect(r.takeBack('st1-s1>st2-a')).toBeUndefined()
  run(r, 180)
  expect(r.ask('st2-n1>st1-b', 'a')).toBeUndefined()
  // Power, whatever the lamps say: the machine lets it creep to the signal and no faster past it.
  run(r, 200, () => S.stop.past !== undefined && speed(r, 'S') === 0, () => { if (S.stop.state === 'brakes' && S.stop.past === undefined && speed(r, 'S') === 0) { r.setNotch('S', 0); r.releaseStop('S') } r.setNotch('S', 5) })
  expect(S.stop.past).toBe('st1-s1')
  expect(what(r)).not.toContain('points-run-through')
  expect([...net.sectionsOf(r.body('S'))].some(s => net.section(s).kind === 'points')).toBe(false)
})

test('a train is not let run faster than the line allows, and gets its handle back by itself', () => {
  const r = begin(south('hand')), S = r.state.trains['S']!
  r.ask('st0-s1>st1-a', 'a'); r.ask('st1-a>st1-s1', 'a'); r.ask('st1-s1>st2-a', 'a'); run(r, 10)
  let most = 0, slowed = false
  run(r, 240, () => S.motion.head.track === 'l1', () => { r.setNotch('S', 5); if (r.limit('S') === 130) most = Math.max(most, speed(r, 'S') - 130); if (S.stop.state === 'slows') slowed = true; else if (slowed) expect(S.stop.state).not.toBe('brakes') })
  expect(slowed).toBe(true)
  expect(most).toBeWithin(norway.trainStop.overKmh, norway.trainStop.overKmh + 8)
})

test('barriers shut for a signal stay shut until the train that passed it is over them', () => {
  const close = createNetwork(practiceLine({ loops: [{ tracks: 2, lengthM: 700 }, { tracks: 2, lengthM: 780 }], between: [{ lengthM: 5_000, kmh: 130, crossings: [900] }] }))
  const r = createRailway(close, norway, kinds, beginRailway(close)), exit = close.signal('st0-s2'), seen: string[] = []
  r.add({ id: 'S', kind: regional.id, direction: 'down', comesAt: 0, comes: { track: exit.track, at: exit.at - 20 }, driver: 'automatic' })
  r.ask('st0-s2>st1-a', 'a')
  const on = () => r.state.trains['S']!.motion
  while (r.state.t < 400_000 && !(on().head.track === 'l0' && on().head.at > 1_100)) { r.step(); const now = r.state.interlocking.crossings['x0-0']!.state; if (seen.at(-1) !== now) seen.push(now) }
  expect(on().head.at).toBeGreaterThan(1_100)
  expect(seen.slice(0, 3)).toEqual(['open', 'closing', 'closed'])
  expect(seen.filter(s => s === 'closing')).toHaveLength(1)
  expect(what(r)).toEqual([])
})

test('a train whose time has come stands on the line before anything moves', () => {
  const r = createRailway(net, norway, kinds, beginRailway(net))
  r.add(south())
  expect(r.occupied().get('st0-1')).toEqual(new Set(['S']))
})

test('trains that shut each other in are named, and trains that only wait are not', () => {
  const at1 = (id: string, track: number): TrainPlan => ({ id, kind: regional.id, direction: 'down', comesAt: 0, comes: at(1, track, 'down'), driver: 'automatic' })
  const r = begin(at1('A', 1), north())
  expect(r.blocked()).toEqual([])
  r.add(at1('B', 2)); r.step()
  // Both tracks at station 1 are full of trains going south, but the one from the south has not left yet.
  expect(r.blocked()).toEqual([])
  expect(r.ask('st2-n1>st1-b', 'a')).toBeUndefined()
  run(r, 60, () => head(r, 'N').track === 'l1')
  expect([...r.blocked()].sort()).toEqual(['A', 'B', 'N'])
})

test('the train stop holds a driver who never brakes to a crawl before red, and past it before the points', () => {
  const r = begin(south('hand'))
  r.ask('st0-s1>st1-a', 'a'); run(r, 10)
  let passedAt = -1
  run(r, 900, () => passedAt >= 0, () => {
    const s = r.state.trains['S']!, before = s.motion.speed
    if (s.motion.speed === 0 && s.stop.state === 'brakes') { r.setNotch('S', 0); r.releaseStop('S') }
    r.setNotch('S', 5)
    if (s.stop.past !== undefined) passedAt = before * 3.6
  })
  expect(what(r)).toContain('train-stop-braked')
  expect(passedAt).toBeWithin(5, norway.trainStop.creepKmh + 4)
  run(r, 60)
  expect([...net.sectionsOf(r.body('S'))].some(s => net.section(s).kind === 'points')).toBe(false)
})

test('nobody at the controls: a warning, then the train brakes by itself', () => {
  const r = begin(south('hand'))
  r.ask('st0-s1>st1-a', 'a'); run(r, 10)
  r.setNotch('S', 2)
  run(r, norway.awake.quietS + 1); expect(r.state.trains['S']!.awake.state).toBe('warns')
  r.pressAwake('S'); expect(r.state.trains['S']!.awake.state).toBe('quiet')
  run(r, norway.awake.quietS + norway.awake.warnS + 1)
  expect(what(r)).toContain('not-awake')
  run(r, 60); expect(speed(r, 'S')).toBe(0)
})

test('barriers are down before the train comes and up again after it', () => {
  const r = begin(south()), seen: string[] = []
  r.ask('st0-s1>st1-a', 'a')
  run(r, 400, () => head(r, 'S').track === 'l0' && head(r, 'S').at > 3_100, () => { const now = r.state.interlocking.crossings['x0-0']!.state; if (seen.at(-1) !== now) seen.push(now) })
  expect(seen).toEqual(['open', 'closing', 'closed', 'opening', 'open'])
  expect(what(r)).toEqual([])
})

test('a run that is saved and read again goes on exactly as it would have', () => {
  const plan = (r: Railway): void => { r.ask('st0-s1>st1-a', 'a'); r.ask('st1-a>st1-s2', 'a'); r.ask('st2-n1>st1-b', 'a') }
  const one = begin(south(), north()); plan(one); run(one, 137)
  const two = createRailway(net, norway, kinds, JSON.parse(JSON.stringify(one.state)) as RailwayState)
  run(one, 200); run(two, 200)
  expect(two.state).toEqual(one.state)
  expect(two.state.trains['S']!.motion.run).toBeGreaterThan(3_000)
})
test('a train at 200 km/h stands before a signal at stop, at a station it runs through too, and nothing brakes it but its driver', () => {
  const fast = createNetwork(plainLine), exit = fast.signal('st0-s1')
  const go = (...routes: string[]): Railway => {
    const r = createRailway(fast, norway, kinds, beginRailway(fast)); let top = 0
    r.add({ id: 'F', kind: regional.id, direction: 'down', comesAt: 0, comes: { track: exit.track, at: exit.at - 20 }, driver: 'automatic' }); r.step()
    for (const route of routes) expect(r.ask(route, 'a')).toBeUndefined()
    for (let n = 0; n < 9_000 && !(r.state.trains.F!.motion.speed === 0 && top > 0); n++) { r.step(); top = Math.max(top, speed(r, 'F')) }
    expect(top).toBeGreaterThan(195); expect(what(r)).toEqual([]); return r
  }
  expect(fast.warnsAt('st1-a')).toBeGreaterThan(3_000); expect(fast.warnsAt('st0-s1')).toBeUndefined()
  for (const [signal, ...routes] of [['st1-a', 'st0-s1>st1-a'], ['st1-s1', 'st0-s1>st1-a', 'st1-a>st1-s1']] as const) {
    const at = head(go(...routes), 'F'), there = fast.signal(signal)
    expect(at.track).toBe(there.track); expect(there.at - at.at).toBeWithin(10, 60)
  }
})
