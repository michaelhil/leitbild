import { describe, expect, test } from 'bun:test'
import type { IsoTimestamp, OperationalObject } from '../../core/model/index.ts'
import { REPORT_EVERY_S } from '../../engines/fire/laws/fires.ts'
import { FIRE_CLASSES, SPREAD, type FireClassId } from '../../engines/fire/laws/law/classes.ts'
import { fireDataOf, fireObjectId } from '../../engines/fire/laws/model.ts'
import { firePlugin } from './plugin.ts'
import { BEHIND_S, createFireRuntimeAdapter } from './runtime.ts'
import { call, openSession, timeOf, unit, type Session } from './test-session.ts'
import { unitKindOf, UNIT_KINDS } from '../../engines/fire/laws/units.ts'

const MINUTE = 60, HERE = [11.39, 59.12] as const
const ENGINE = UNIT_KINDS['fire-engine']!
/** The numbers of the middle of a class, given so that nothing is drawn: the sums of the law were done with them. */
const middle = (kind: FireClassId) => ({ growth: FIRE_CLASSES[kind].growth, peakKW: FIRE_CLASSES[kind].peakKW, energyMJ: FIRE_CLASSES[kind].energyMJ })
const ignition = (kind: FireClassId, more: object = {}) => ({ at: HERE, call: 'c1', kind, ...middle(kind), ...more })
/** An engine that stands at the call from a second on, and one that has left it. */
const engineAt = (id: string, sinceS: number) => unit(id, 'fire-engine:2', 'on-task', sinceS, 'c1')
const engineGone = (id: string, sinceS: number) => unit(id, 'fire-engine:2', 'returning', sinceS)
/** What the others commit at one second and nothing at any other. */
const at = (moments: Readonly<Record<number, ReadonlyArray<OperationalObject>>>) => (s: number): ReadonlyArray<OperationalObject> => moments[s] ?? []
const events = (r: Session) => r.recorded('c1', 'event')
const last = (r: Session, signal: Parameters<Session['recorded']>[1]) => r.recorded('c1', signal).at(-1)!
const secondOf = (r: Session, event: string): number => events(r).find(([, word]) => word === event)![0]
const settled = async (r: Session): Promise<void> => { await r.runtime.checkpoint!() }
/** Waits until something is so, for five seconds at most. */
const until = async (so: () => boolean): Promise<void> => { const end = performance.now() + 5_000; while (!so()) { if (performance.now() > end) throw new Error('It never came'); await Bun.sleep(20) } }

describe('lighting a fire', () => {
  test('takes a place, a call and a kind, and refuses anything else in plain words', async () => {
    const r = await openSession({ world: [call('c1'), unit('e1', 'fire-engine:2', 'available', 0)] })
    const refused: ReadonlyArray<readonly [object, string]> = [
      [{}, 'at is not stated: say where it burns, as longitude, then latitude; call is not stated: name the call the fire belongs to; kind is not stated: say what burns, one of bin, car, room, house, nothing'],
      [{ at: HERE, call: 'c1' }, 'kind is not stated: say what burns, one of bin, car, room, house, nothing'],
      [{ at: HERE, call: 'c1', kind: 'shed' }, 'there is no kind "shed": what burns is one of bin, car, room, house, nothing'],
      [{ at: HERE, call: 'c1', kind: 'car', burningForS: -1 }, 'burningForS is how long it has burnt already, in whole seconds from 0 to 86400'],
      [{ at: HERE, call: 'c1', kind: 'car', burningForS: 86_400 }, 'a car that has burnt for 86400 s has burnt out: burningForS must be less'],
      [{ at: HERE, call: 'c1', kind: 'nothing', burningForS: 60, hydrantLPerMin: 900 }, 'nothing burns at a false alarm, so it has no burningForS, hydrantLPerMin'],
      [{ at: HERE, kind: 'car' }, 'call is not stated: name the call the fire belongs to'],
      [{ at: [11.39], call: 'c1', kind: 'car' }, 'at is where it burns: longitude, then latitude'],
      [{ at: [11.39, 590], call: 'c1', kind: 'car' }, 'at is where it burns: longitude, then latitude'],
      [{ at: HERE, call: 'c1', kind: 'car', peakKW: -3 }, 'peakKW is the most heat the fire releases, in kW: a number above 0'],
      [{ at: HERE, call: 'c1', kind: 'car', growth: 'fast' }, 'growth is how fast the fire grows, in kW/s²: a number above 0'],
      [{ at: HERE, call: 'c1', kind: 'car', hydrantLPerMin: 0 }, 'hydrantLPerMin is what the hydrant at the place gives, in l/min: a number above 0'],
      [{ at: HERE, call: 'c1', kind: 'house', peakKW: 3_000 }, 'a house burns hotter than its first room: peakKW must be above 4000'],
      [{ at: HERE, call: 'c9', kind: 'car' }, 'there is no call c9 in this scene'],
      // A unit is no call.
      [{ at: HERE, call: 'e1', kind: 'car' }, 'there is no call e1 in this scene'],
    ]
    for (const [order, reason] of refused) expect([order, await r.ignite(order)]).toEqual([order, reason])
    expect(await r.ignite({ at: HERE, call: 'c1', kind: 'car', wind: 3 })).toContain('wind')
    expect(events(r)).toEqual([])
    expect(await r.ignite({ at: HERE, call: 'c1', kind: 'car' })).toBeUndefined()
    expect(await r.ignite({ at: HERE, call: 'c1', kind: 'bin' })).toBe('the call c1 has a fire already: one fire a call')
    expect(events(r)).toEqual([[0, 'lit']])
    await r.runtime.close()
  })

  test('draws what is not given once, by the scene and the call, and writes it out', async () => {
    const numbers = async (seed: string, order: object = {}) => {
      const r = await openSession({ world: [call('c1')], seed })
      expect(await r.ignite({ at: HERE, call: 'c1', kind: 'car', ...order })).toBeUndefined()
      await r.advance(120); await settled(r)
      const written = Object.fromEntries((['seed', 'kind', 'growth', 'peak', 'energy', 'drawn'] as const).map(signal => [signal, r.recorded('c1', signal)]))
      const all = r.samples.map(sample => [sample.seriesId, sample.elapsedMs, sample.value])
      await r.runtime.close()
      return { written, all }
    }
    const one = await numbers('a scene'), again = await numbers('a scene'), other = await numbers('another scene')
    // Written once, at the second it was lit.
    expect(one.written.seed).toEqual([[0, 'a scene']])
    expect(one.written.kind).toEqual([[0, 'car']])
    expect(one.written.drawn).toEqual([[0, 'growth peakKW energyMJ']])
    const car = FIRE_CLASSES.car
    for (const [signal, of] of [['growth', car.growth], ['peak', car.peakKW], ['energy', car.energyMJ]] as const) {
      const [[s, value]] = one.written[signal] as [[number, number]]
      expect(s).toBe(0)
      expect(Math.abs(value / of - 1)).toBeLessThanOrEqual(SPREAD + 0.001)
      expect(value).not.toBe(of)
    }
    // The same scene and call: the same fire, to the last number of its recording. Another scene: another fire.
    expect(again.all).toEqual(one.all)
    expect(other.written.growth).not.toEqual(one.written.growth)
    expect(other.written.peak).not.toEqual(one.written.peak)
    // What is given is taken as it is, and the recording says which numbers were drawn.
    const given = await numbers('a scene', { peakKW: 4_321 })
    expect(given.written.peak).toEqual([[0, 4_321]])
    expect(given.written.drawn).toEqual([[0, 'growth energyMJ']])
    expect(given.written.growth).toEqual(one.written.growth)
    expect((await numbers('a scene', middle('car'))).written.drawn).toEqual([[0, 'none']])
  })
})

describe('a fire nobody has seen', () => {
  test('grows by its law, is recorded once a second, and is not on the map', async () => {
    const r = await openSession({ world: [call('c1'), unit('e1', 'fire-engine:2', 'available', 0)] })
    await r.advance(30)
    expect(await r.ignite(ignition('house'))).toBeUndefined()
    await r.advance(10 * MINUTE)
    // Asked for a boundary, Fire steps to the one before it; at a checkpoint it is at the clock.
    expect(last(r, 'stage')[0]).toBe(30 + 10 * MINUTE - 1)
    await settled(r)
    const kW = r.recorded('c1', 'heat-release') as ReadonlyArray<readonly [number, number]>
    expect(kW.map(([s]) => s)).toEqual(Array.from({ length: 10 * MINUTE }, (_, k) => 31 + k))
    // The first room of a house: 1 MW after 2.2 minutes, and it stays at 4 MW until that room has burnt.
    expect(kW.find(([, value]) => value >= 1_000)![0] - 30).toBeCloseTo(2.2 * MINUTE, -1)
    expect(Math.max(...kW.map(([, value]) => value))).toBe(FIRE_CLASSES.house.first.peakKW)
    for (let k = 1; k < kW.length; k++) expect(kW[k]![1]).toBeGreaterThanOrEqual(kW[k - 1]![1])
    expect(new Set(r.recorded('c1', 'stage').map(([, stage]) => stage))).toEqual(new Set(['growing']))
    expect(new Set(r.recorded('c1', 'water-flowing').map(([, flow]) => flow))).toEqual(new Set([0]))
    expect(events(r)).toEqual([[30, 'lit']])
    expect(r.told).toEqual([])
    expect((await r.runtime.getSnapshot()).objects).toEqual([])
    // Every series says what it is, by the fire it belongs to.
    expect(r.descriptors.map(d => [d.subjectId, d.signalId, d.unit ?? ''])).toContainEqual([fireObjectId('c1'), 'heat-release', 'kW'])
    expect(new Set(r.descriptors.map(d => d.subjectId))).toEqual(new Set([fireObjectId('c1')]))
    expect(new Set(r.samples.map(sample => sample.seriesId)).size).toBeLessThanOrEqual(r.descriptors.length)
    await r.runtime.close()
  })
})

describe('a fire that burnt before its call came', () => {
  test('stands where one lit so much earlier stands, and goes on from there', async () => {
    const early = await openSession({ world: [call('c1')] }), late = await openSession({ world: [call('c1')] })
    expect(await early.ignite(ignition('house'))).toBeUndefined()
    await early.advance(5 * MINUTE); await late.advance(4 * MINUTE)
    expect(await late.ignite({ ...ignition('house'), burningForS: 4 * MINUTE })).toBeUndefined()
    await late.advance(1 * MINUTE)
    await settled(early); await settled(late)
    expect(late.recorded('c1', 'heat-release')).toEqual(early.recorded('c1', 'heat-release').slice(4 * MINUTE))
    expect(late.recorded('c1', 'burning-for')).toEqual([[4 * MINUTE, 4 * MINUTE]])
    expect(events(late)).toEqual([[4 * MINUTE, 'lit']])
    await early.runtime.close(); await late.runtime.close()
  })
})

describe('a false alarm', () => {
  test('shows nothing until a unit is there, which reports once that nothing was found', async () => {
    const r = await openSession({ world: [call('c1'), unit('e1', 'fire-engine:2', 'available', 0)] })
    expect(await r.ignite({ at: HERE, call: 'c1', kind: 'nothing' })).toBeUndefined()
    await r.advance(5 * MINUTE)
    expect(r.told).toEqual([])
    await r.advance(5 * MINUTE, at({ [6 * MINUTE]: [engineAt('e1', 6 * MINUTE)] })); await settled(r)
    expect(r.told.map(o => [o.lifecycle, fireDataOf(o)!.report])).toEqual([['resolved', { smoke: 'none', flames: 'none', stage: 'nothing found', by: 'E1', at: timeOf(6 * MINUTE) }]])
    // The recording says that nothing burnt, and holds no number of a fire.
    expect(r.recorded('c1', 'kind')).toEqual([[0, 'nothing']])
    expect(r.recorded('c1', 'heat-release')).toEqual([])
    expect(events(r)).toEqual([])
    await r.runtime.close()
  })
})

describe('a unit at the call', () => {
  test('reports in fixed words every minute, and its water is on after its set-up: a house that is still one room is put out', async () => {
    const r = await openSession({ world: [call('c1'), unit('e1', 'fire-engine:2', 'available', 0)] })
    expect(await r.ignite(ignition('house'))).toBeUndefined()
    const arrives = 8 * MINUTE - ENGINE.setUpS
    await r.advance(arrives, at({ [arrives]: [engineAt('e1', arrives)] }))
    expect(r.told).toEqual([])
    await r.advance(60 * MINUTE - arrives); await settled(r)
    // The first report, at the second it came: a room well alight.
    const [first] = r.told
    expect(first).toMatchObject({ id: fireObjectId('c1'), pluginId: 'fire', kind: 'incident', label: 'Fire', lifecycle: 'active', revision: 0, operational: { status: 'growing' } })
    expect(first!.spatial.position!.point.coordinates.slice(0, 2).map(Number)).toEqual([...HERE])
    expect(first!.pluginData).toEqual({ type: 'fire', call: 'c1', report: { smoke: 'heavy', flames: 'one opening', stage: 'growing', by: 'E1', at: timeOf(arrives) } })
    // Water from arrival and set-up on; held, damped down, out.
    expect(events(r).map(([, word]) => word)).toEqual(['lit', 'water on', 'held', 'out'])
    expect(secondOf(r, 'water on')).toBe(8 * MINUTE + 1)
    expect((last(r, 'energy-burnt')[1] as number) / FIRE_CLASSES.house.energyMJ).toBeLessThan(0.02)
    expect(Math.max(...r.recorded('c1', 'water-flowing').map(([, flow]) => flow as number))).toBe(ENGINE.hoses * ENGINE.lPerMinPerHose)
    expect(Math.max(...r.recorded('c1', 'water-left').map(([, left]) => left as number))).toBeLessThanOrEqual(ENGINE.tankL)
    // Nothing is recorded of a fire that is over.
    expect(last(r, 'stage')).toEqual([secondOf(r, 'out'), 'out'])
    // A report every minute while it burns, each the next revision; the last says it is out, and nothing more is reported.
    const reports = r.told.map(o => (o.pluginData as { report: { stage: string; at: IsoTimestamp } }).report)
    expect(reports.map(report => report.at)).toEqual(reports.map((_, k) => timeOf(arrives + k * REPORT_EVERY_S)))
    expect(r.told.map(o => o.revision)).toEqual(reports.map((_, k) => k))
    expect(reports.at(-1)!.stage).toBe('out')
    expect(Date.parse(reports.at(-1)!.at) - Date.parse(timeOf(secondOf(r, 'out')))).toBeLessThan(REPORT_EVERY_S * 1_000)
    expect(r.told.at(-1)).toMatchObject({ lifecycle: 'resolved', operational: { status: 'out' } })
    expect(new Set(reports.map(report => report.stage))).toEqual(new Set(['growing', 'falling', 'held', 'out']))
    // The map never carries a number of the fire: every object is a report in words.
    for (const o of r.told) {
      const { report, ...rest } = o.pluginData as { report: Record<string, string> }
      expect(rest).toEqual({ type: 'fire', call: 'c1' })
      expect(Object.keys(report)).toEqual(['smoke', 'flames', 'stage', 'by', 'at'])
      expect(JSON.stringify({ ...report, by: '', at: '' })).not.toMatch(/\d/)
    }
    expect(r.runtime.health!()[0]!.state).toBe('ready')
    await r.runtime.close()
  })

  test('with one engine whose water is on at minute 16 a house is lost; two engines on a hydrant put it out', async () => {
    const arrives = 16 * MINUTE - ENGINE.setUpS
    const lost = await openSession({ world: [call('c1')] })
    expect(await lost.ignite(ignition('house'))).toBeUndefined()
    await lost.advance(3 * 60 * MINUTE, at({ [arrives]: [engineAt('e1', arrives)] })); await settled(lost)
    expect(events(lost).map(([, word]) => word)).toEqual(['lit', 'water on', 'tank empty', 'burnt out'])
    expect(secondOf(lost, 'tank empty') / MINUTE).toBeCloseTo(22.5, 1)
    expect(secondOf(lost, 'burnt out') / MINUTE).toBeGreaterThan(120)
    expect((last(lost, 'energy-burnt')[1] as number) / FIRE_CLASSES.house.energyMJ).toBeGreaterThan(0.99)
    expect(Math.max(...lost.recorded('c1', 'heat-release').map(([, value]) => value as number))).toBeGreaterThan(39_000)
    expect(lost.reportOf('c1')).toMatchObject({ smoke: 'light', flames: 'none', stage: 'burnt', by: 'E1' })
    expect(new Set(lost.told.map(o => (o.pluginData as { report: { flames: string } }).report.flames))).toEqual(new Set(['one opening', 'several', 'through the roof', 'whole', 'none']))
    await lost.runtime.close()

    const saved = await openSession({ world: [call('c1')] })
    expect(await saved.ignite(ignition('house', { hydrantLPerMin: 1_200 }))).toBeUndefined()
    await saved.advance(60 * MINUTE, at({ [arrives]: [engineAt('e1', arrives), engineAt('e2', arrives)] })); await settled(saved)
    expect(events(saved).map(([, word]) => word)).toEqual(['lit', 'water on', 'held', 'out'])
    expect(secondOf(saved, 'held') / MINUTE).toBeCloseTo(20.2, 1)
    expect(secondOf(saved, 'out') / MINUTE).toBeCloseTo(32.8, 1)
    expect((last(saved, 'energy-burnt')[1] as number) / FIRE_CLASSES.house.energyMJ).toBeCloseTo(0.041, 3)
    // Both tanks are at the fire, and the hydrant never fills them above what they hold.
    expect(Math.max(...saved.recorded('c1', 'water-left').map(([, left]) => left as number))).toBeLessThanOrEqual(2 * ENGINE.tankL)
    expect(Math.max(...saved.recorded('c1', 'water-flowing').map(([, flow]) => flow as number))).toBe(2 * ENGINE.hoses * ENGINE.lPerMinPerHose)
    // The first to come reports; of two that came together, the first by name.
    expect(saved.reportOf('c1')!.by).toBe('E1')
    await saved.runtime.close()
  })

  test('brings water by the name of its unit type, and none when the table has no such kind', async () => {
    expect(unitKindOf('fire-engine:2')).toBe(ENGINE)
    expect(unitKindOf('north-fire-engine')).toBe(ENGINE)
    expect(unitKindOf('north-fire-engine:14')).toBe(ENGINE)
    expect(unitKindOf('water-tanker')).toBe(UNIT_KINDS['water-tanker']!)
    for (const name of ['patrol-car', 'fire-engineer', 'engine', 'fire-engine:two', 'water-tanker-crew']) expect(unitKindOf(name)).toBeUndefined()

    const r = await openSession({ world: [call('c1')] })
    expect(await r.ignite(ignition('car'))).toBeUndefined()
    await r.advance(40 * MINUTE, at({ 300: [unit('p1', 'patrol-car', 'on-task', 300, 'c1')], 600: [unit('t1', 'water-tanker', 'on-task', 600, 'c1')] })); await settled(r)
    // The patrol car reports from the second it came; the tanker's water joins after its set-up, and with no hose at the fire none of it flows.
    expect(r.told[0]!.pluginData).toMatchObject({ report: { by: 'P1', at: timeOf(300) } })
    expect(events(r).map(([, word]) => word)).toEqual(['lit'])
    expect(r.recorded('c1', 'water-left').find(([, left]) => left !== 0)).toEqual([600 + UNIT_KINDS['water-tanker']!.setUpS + 1, 10_000])
    expect(new Set(r.recorded('c1', 'water-flowing').map(([, flow]) => flow))).toEqual(new Set([0]))
    await r.runtime.close()
  })

  test('takes its hoses along when it leaves: a fire that is held flares, and is held again when the unit is back', async () => {
    const arrives = 12 * MINUTE - ENGINE.setUpS
    const stays = await openSession({ world: [call('c1')] })
    expect(await stays.ignite(ignition('car'))).toBeUndefined()
    await stays.advance(60 * MINUTE, at({ [arrives]: [engineAt('e1', arrives)] })); await settled(stays)
    expect(events(stays).map(([, word]) => word)).toEqual(['lit', 'water on', 'held', 'out'])
    const held = secondOf(stays, 'held'), leaves = held + 30, back = leaves + 200

    const r = await openSession({ world: [call('c1')] })
    expect(await r.ignite(ignition('car'))).toBeUndefined()
    await r.advance(90 * MINUTE, at({ [arrives]: [engineAt('e1', arrives)], [leaves]: [engineGone('e1', leaves)], [back]: [engineAt('e1', back)] })); await settled(r)
    // Until it leaves the two runs are the same; the second after, the water has stopped and the fire is back.
    const upTo = (session: Session, s: number) => session.samples.filter(sample => sample.elapsedMs! <= s * 1_000).map(sample => [sample.seriesId, sample.elapsedMs, sample.value])
    expect(upTo(r, leaves)).toEqual(upTo(stays, leaves))
    expect(events(r).map(([s, word]) => [s, word]).slice(0, 5)).toEqual([[0, 'lit'], [12 * MINUTE + 1, 'water on'], [held, 'held'], [leaves + 1, 'flared'], [back + ENGINE.setUpS + 1, 'water on']])
    expect(events(r).map(([, word]) => word).slice(5)).toEqual(['held', 'out'])
    // Its tank is counted once, however often it comes.
    expect(Math.max(...r.recorded('c1', 'water-left').map(([, left]) => left as number))).toBeLessThanOrEqual(ENGINE.tankL)
    expect(last(r, 'energy-burnt')[1] as number).toBeGreaterThan(last(stays, 'energy-burnt')[1] as number)
    // While nobody stood there nothing was reported; the first report after says what is seen then.
    const reportedAt = r.told.map(o => Date.parse((o.pluginData as { report: { at: string } }).report.at) / 1_000 - Date.parse(timeOf(0)) / 1_000)
    expect(reportedAt.filter(s => s > leaves && s < back)).toEqual([])
    expect(reportedAt).toContain(back)
    await r.runtime.close(); await stays.runtime.close()
  })

  test('that is taken out of the scene is gone from the fire, and a fire is not taken off the map', async () => {
    const r = await openSession({ world: [call('c1')] })
    expect(await r.ignite(ignition('car'))).toBeUndefined()
    await r.advance(15 * MINUTE, at({ 100: [engineAt('e1', 100)] }))
    expect(secondOf(r, 'water on')).toBe(100 + ENGINE.setUpS + 1)
    await r.gone('e1')
    await r.advance(5 * MINUTE); await settled(r)
    const flows = r.recorded('c1', 'water-flowing') as ReadonlyArray<readonly [number, number]>
    expect(flows.find(([s]) => s === 15 * MINUTE)![1]).toBeGreaterThan(0)
    expect(flows.filter(([s]) => s > 15 * MINUTE).every(([, flow]) => flow === 0)).toBe(true)
    expect(() => r.runtime.validateObjectDeletion!(fireObjectId('c1') as never, [])).toThrow('A fire is not taken off the map while its scene plays')
    expect(() => r.runtime.validateObjectDeletion!('e1' as never, [])).not.toThrow()
    await r.runtime.close()
  })

  test('that stood there before it burnt begins to set up when the fire is lit', async () => {
    const r = await openSession({ world: [call('c1'), engineAt('e1', 0)] })
    await r.advance(10 * MINUTE)
    expect(await r.ignite(ignition('car'))).toBeUndefined()
    // It reports the fire the second it is lit.
    expect(r.told.map(o => o.pluginData)).toMatchObject([{ report: { by: 'E1', at: timeOf(10 * MINUTE), stage: 'growing', flames: 'none' } }])
    await r.advance(5 * MINUTE); await settled(r)
    expect(secondOf(r, 'water on')).toBe(10 * MINUTE + ENGINE.setUpS + 1)
    await r.runtime.close()
  })
})

describe('a scene that stops and goes on', () => {
  test('finds its fires as they were: the recording goes on as if it had never stopped', async () => {
    const arrives = 16 * MINUTE - ENGINE.setUpS, stop = 20 * MINUTE, end = 45 * MINUTE
    const play = async (r: Session, seconds: number) => { await r.advance(seconds, at({ [arrives]: [engineAt('e1', arrives), engineAt('e2', arrives)] })); await settled(r) }
    const whole = await openSession({ world: [call('c1')] })
    expect(await whole.ignite(ignition('house', { hydrantLPerMin: 1_200 }))).toBeUndefined()
    await play(whole, end)

    const before = await openSession({ world: [call('c1')] })
    expect(await before.ignite(ignition('house', { hydrantLPerMin: 1_200 }))).toBeUndefined()
    await play(before, stop)
    await before.runtime.close()
    const kept = before.state(), shown = [...before.shown.values()]
    expect(JSON.parse(JSON.stringify(kept))).toEqual(kept)

    const after = await openSession({ saved: kept, restored: shown, atS: stop, world: [call('c1'), engineAt('e1', arrives), engineAt('e2', arrives)] })
    expect((await after.runtime.getSnapshot()).objects).toEqual(shown)
    await play(after, end - stop)
    const values = (r: Session, from: number) => r.samples.filter(sample => sample.elapsedMs! > from * 1_000).map(sample => [sample.seriesId, sample.elapsedMs, sample.value])
    expect(values(after, stop).length).toBeGreaterThan(0)
    expect(values(after, stop)).toEqual(values(whole, stop))
    expect(events(after).map(([, word]) => word)).toEqual(['held', 'out'])
    // The reports go on in their rhythm, each the next revision of the object the scene kept; the series are described again.
    const reports = (r: Session) => r.told.map(o => [o.revision, o.pluginData])
    expect(reports(after)).toEqual(reports(whole).slice(before.told.length))
    expect(after.told.length).toBeGreaterThan(0)
    expect(new Set(after.descriptors.map(d => d.id))).toEqual(new Set(whole.descriptors.map(d => d.id)))
    expect(await after.ignite(ignition('car'))).toBe('the call c1 has a fire already: one fire a call')
    await after.runtime.close(); await whole.runtime.close()
  })

  test('is refused whole when it shows a fire its saved state does not know, or when that state is not Fire\'s', async () => {
    const r = await openSession({ world: [call('c1'), engineAt('e1', 0)] })
    expect(await r.ignite(ignition('car'))).toBeUndefined()
    await r.runtime.close()
    const [shown] = [...r.shown.values()], adapter = createFireRuntimeAdapter()
    expect(() => adapter.refuseRestore!({ objects: [shown!], runtimeState: r.state() })).not.toThrow()
    expect(() => adapter.refuseRestore!({ objects: [], runtimeState: null })).not.toThrow()
    expect(() => adapter.refuseRestore!({ objects: [shown!], runtimeState: null })).toThrow('The saved scene shows the fire fire:c1, of which what Fire saved knows no report')
    expect(() => adapter.refuseRestore!({ objects: [], runtimeState: { fires: [] } })).toThrow()
  })
})

describe('while the clock runs', () => {
  test('Fire stays behind it, so that a unit\'s word that comes a moment late still counts from the second it carries', async () => {
    // The same fire boundary by boundary: an engine at the call from second 600. The car is out at second 1486, after the end of this.
    const END = 22 * MINUTE
    const paced = await openSession({ world: [call('c1')] })
    expect(await paced.ignite(ignition('car'))).toBeUndefined()
    await paced.advance(END, at({ 600: [engineAt('e1', 600)] })); await settled(paced)

    let ranMs = 0
    const r = await openSession({ world: [call('c1')], runs: () => ranMs })
    expect(await r.ignite(ignition('car'))).toBeUndefined()
    const steppedTo = (): number => r.recorded('c1', 'stage').at(-1)?.[0] ?? 0
    ranMs = 601_400
    await until(() => steppedTo() === 601 - BEHIND_S)
    // The engine's plugin follows the clock on its own timer: its word of second 600 comes when the clock reads 601.4.
    await r.commit(engineAt('e1', 600))
    ranMs = END * 1_000
    await until(() => steppedTo() === END - BEHIND_S)
    await Bun.sleep(150)
    expect(steppedTo()).toBe(END - BEHIND_S)
    const values = (session: Session) => session.samples.filter(sample => sample.elapsedMs! <= (END - BEHIND_S) * 1_000).map(sample => [sample.seriesId, sample.elapsedMs, sample.value])
    expect(values(r)).toEqual(values(paced))
    // After a jump of the clock the map gets the newest report and none of those between: each is one the other has too, the last the same.
    const reports = (session: Session) => session.told.map(o => fireDataOf(o)!.report).filter(report => report.at <= timeOf(END - BEHIND_S))
    for (const report of reports(r)) expect(reports(paced)).toContainEqual(report)
    expect(reports(r).at(-1)).toEqual(reports(paced).at(-1)!)
    expect(r.runtime.health!()[0]!.state).toBe('ready')

    // A word that comes after the seconds it changes had been stepped is not hidden: the runtime says how much water is wrong.
    await r.commit(engineGone('e1', END - BEHIND_S - 10))
    expect(r.runtime.health!()[0]).toMatchObject({ state: 'degraded', lastFailure: { message: 'a unit\'s word came after the seconds it changes had been stepped, 1 time: 10 s of water at the fires differ from the same scene advanced boundary by boundary' } })
    await r.runtime.close(); await paced.runtime.close()
  })
})

describe('what the units\' plugin must say', () => {
  test('a unit that does not say its type stops Fire, in words', async () => {
    const r = await openSession({ world: [call('c1')] })
    const broken = { ...engineAt('e1', 10), pluginData: { type: 'unit', phaseSinceMs: Date.parse(timeOf(10)) } }
    await r.commit(broken)
    expect(r.runtime.health!()[0]).toMatchObject({ state: 'failed', lastFailure: { message: 'the unit e1 does not say its type and since when it stands as it does' } })
    expect(await r.ignite(ignition('car'))).toBe('Fire has stopped after a fault: the unit e1 does not say its type and since when it stands as it does')
    await r.runtime.close()
  })
})

describe('the plugin', () => {
  test('is told to ignite by a scene\'s events, has no query and no roles, and takes no scene with sides', () => {
    expect(firePlugin.answers?.pluginTells).toEqual(['ignite'])
    expect(createFireRuntimeAdapter().capabilities.map(c => [c.id, c.kind, c.schedulable])).toEqual([['world.fire.ignite', 'command', true]])
    expect(firePlugin.roles).toBeUndefined()
    expect(firePlugin.plays).toBeUndefined()
    expect(firePlugin.recording!.profiles.map(profile => profile.id)).toEqual(['truth'])
    expect(() => firePlugin.scene!.validateInitialObjects!([], {}, timeOf(0), [])).not.toThrow()
    expect(() => firePlugin.scene!.validateInitialObjects!([], {}, timeOf(0), [{ id: 'blue' } as never])).toThrow('a scene with sides has no fire')
  })

  test('shows a fire by its report alone', async () => {
    const r = await openSession({ world: [call('c1'), engineAt('e1', 0)] })
    expect(await r.ignite(ignition('car'))).toBeUndefined()
    const shown = firePlugin.presentation.presentObject(r.told[0]!, {} as never)
    expect(shown).toMatchObject({ categoryId: 'fires', icon: 'flame', summary: 'growing: smoke light, flames none', status: { tone: 'error', label: 'growing' } })
    expect(shown.fields.map(field => [field.label, field.value])).toEqual([['Stage', 'growing'], ['Smoke', 'light'], ['Flames', 'none'], ['Reported by', 'E1'], ['Reported at', timeOf(0)]])
    expect(firePlugin.presentation.categories.map(category => category.matches(r.told[0]!))).toEqual([true])
    await r.runtime.close()
  })
})
