import { describe, expect, test } from 'bun:test'
import type { SceneId } from '../src/core/model/ids.ts'
import type { VignetteSample, VignetteView } from '../src/features/displays/compose/model.ts'
import type { WireSample } from '../src/features/displays/compose/wire.ts'
import { stripDrawing } from '../src/ui/embed/vignette/trend.ts'
import { createVignetteSession, GAP_MS, INACTIVE_RETRY_MS, SAMPLE_BACKOFF_MS, SAMPLE_INTERVAL_MS, sampleStale, STALE_AFTER_MS, type ScenePresence, type VignetteSnapshot } from '../src/ui/embed/vignette/vignette-client.ts'

// The vignette's link to its scene (architecture B1): presence before anything,
// never loading a scene; the view once; the values first, then the history with
// the sample asked straight after them, on open and again after a gap; one
// sample a second while shown, none while hidden.

type Pen = Extract<VignetteView['sections'][number], { kind: 'trend' }>['strips'][number][number]
const levelPen: Pen = { ref: 'unit-1#level', label: 'Unit 1 · Level', quantity: 'level', unit: '%', valueType: 'number', thresholds: [], series: { seriesId: 'unit-1.level', intervalMs: 1_000 } }
const trendOf = (pens: ReadonlyArray<Pen>): VignetteView => ({ title: 'Level', sections: [{ kind: 'trend', rows: 4, horizonMs: 600_000, strips: [pens] }] })
const view = trendOf([levelPen])

const harness = (presence: (at: string) => ScenePresence | null, readHistory = true) => {
  let wall = 0
  let runMs = Date.parse('2026-10-21T10:00:00.000Z')
  const timers: Array<{ at: number; run: () => void; cancelled: boolean }> = []
  const calls: string[] = []
  /** How long the scene takes to answer a sample, on the fake clock. */
  let latencyMs = 0
  /** The quality the level reads with. */
  let quality: VignetteSample['observations'][number]['quality'] = 'good'
  /** How long the scene takes to answer a sample asked at this wall time: `latencyMs`, unless a test says otherwise. */
  let answering = (_wall: number): number => latencyMs
  const later = <T>(value: () => T): Promise<T> => {
    const ms = answering(wall)
    return ms === 0 ? Promise.resolve(value()) : new Promise(resolve => { timers.push({ at: wall + ms, run: () => resolve(value()), cancelled: false }) })
  }
  const snapshots: VignetteSnapshot[] = []
  const sample = (history?: { readonly fromMs: number }): WireSample => ({
    at: { at: new Date(runMs).toISOString(), clock: 'simulation', paused: false },
    observations: [{ ref: 'unit-1#level', at: new Date(runMs).toISOString(), clock: 'simulation', value: 40 + (runMs % 10_000) / 1_000, quality, priority: 'none' }],
    alerts: [], entities: {}, slots: {}, maps: {},
    ...(history === undefined ? {} : { series: { 'unit-1.level': { holdMs: 90_000, points: [{ t: history.fromMs + 1_000, v: 30 }] } } }),
  })
  const session = createVignetteSession({
    sceneId: 'scene-1' as SceneId,
    state: '{"title":"Level"}',
    readHistory,
    routes: {
      presence: async () => { calls.push('presence'); return presence(new Date(runMs).toISOString()) },
      view: async () => { calls.push('view'); return view },
      sample: async (_runId, _state, history) => { calls.push(history === undefined ? 'sample' : `history ${runMs - history.fromMs}`); return later(() => sample(history)) },
    },
    onChange: snapshot => { snapshots.push(snapshot) },
    wallNow: () => wall,
    schedule: (run, delayMs) => {
      const timer = { at: wall + delayMs, run, cancelled: false }
      timers.push(timer)
      return () => { timer.cancelled = true }
    },
  })
  const settle = async (): Promise<void> => { for (let turn = 0; turn < 20; turn += 1) await Promise.resolve() }
  /** Moves both clocks on and runs every timer that falls due. */
  const advance = async (ms: number): Promise<void> => {
    const end = wall + ms
    for (;;) {
      const due = timers.filter(timer => !timer.cancelled && timer.at <= end).sort((left, right) => left.at - right.at)[0]
      if (due === undefined) break
      due.cancelled = true
      runMs += due.at - wall
      wall = due.at
      due.run()
      await settle()
    }
    runMs += end - wall
    wall = end
  }
  return {
    session, calls, snapshots, settle, advance, pending: () => timers.filter(timer => !timer.cancelled).length, last: () => snapshots.at(-1)!,
    wall: () => wall, answerIn: (ms: number) => { latencyMs = ms }, answerBy: (answer: (wall: number) => number) => { answering = answer }, readsAs: (next: typeof quality) => { quality = next },
    /** The scene is reset: its time goes back by this much, and runs on from there. */
    goBack: (ms: number) => { runMs -= ms },
    /** The scene is moved forward by this much at once. */
    goOn: (ms: number) => { runMs += ms },
  }
}

const loaded = (at: string): ScenePresence => ({ loaded: true, at })

describe('vignette session', () => {
  test('a current-value-only inspection never acquires records, including after a hidden gap', async () => {
    const run = harness(loaded, false)
    run.session.start(); await run.settle()
    expect(run.calls).toEqual(['presence', 'view', 'sample'])
    expect(run.last().recordsDue).toBeUndefined()
    await run.advance(2 * SAMPLE_INTERVAL_MS)
    run.session.setVisible(false); await run.advance(GAP_MS + SAMPLE_INTERVAL_MS)
    const hidden = run.calls.length
    await run.advance(SAMPLE_INTERVAL_MS)
    expect(run.calls).toHaveLength(hidden)
    run.session.setVisible(true); await run.settle(); await run.advance(SAMPLE_INTERVAL_MS)
    expect(run.calls.some(call => call.startsWith('history'))).toBe(false)
    expect(run.snapshots.some(snapshot => snapshot.recordsDue)).toBe(false)
    expect(run.last().series.size).toBe(0)
    expect(run.last().phase).toBe('live')
    run.session.close(); expect(run.pending()).toBe(0)
  })
  test('presence first, the view once, the values, the history with the sample straight after, then a sample a second', async () => {
    const run = harness(loaded)
    run.session.start()
    await run.settle()
    // The values are drawn from a sample without the records (perf, §5.8): the records are due, none drawn yet.
    expect(run.calls).toEqual(['presence', 'view', 'sample'])
    expect([run.last().phase, run.last().recordsDue, run.last().series.size]).toEqual(['live', true, 0])
    // Asked at once, not a second later.
    await run.advance(0)
    expect(run.calls).toEqual(['presence', 'view', 'sample', 'history 600000'])
    expect(run.last().recordsDue).toBeUndefined()
    // The record keeps the hold the scene served it with.
    expect(run.last().series.get('unit-1#level')).toMatchObject({ holdMs: 90_000 })
    expect(run.last().series.get('unit-1#level')?.points.length).toBe(2)
    await run.advance(3 * SAMPLE_INTERVAL_MS)
    expect(run.calls.slice(4)).toEqual(['sample', 'sample', 'sample'])
    expect(run.last().series.get('unit-1#level')?.points.length).toBe(5)
    expect(run.last().series.get('unit-1#level')?.holdMs).toBe(90_000)
    run.session.close()
  })

  test('hidden, it asks the scene nothing; shown again after a gap it reads presence, its values, then the history again', async () => {
    const run = harness(loaded)
    run.session.start()
    await run.settle()
    await run.advance(0)
    run.session.setVisible(false)
    expect(run.pending()).toBe(0)
    const before = run.calls.length
    const kept = run.last().series.get('unit-1#level')!
    await run.advance(GAP_MS * 4)
    expect(run.calls.length).toBe(before)
    run.session.setVisible(true)
    await run.settle()
    // Its values at once; its record as it was, not drawn on across the gap, until it is read again.
    expect(run.calls.slice(before)).toEqual(['presence', 'sample'])
    expect([run.last().recordsDue, run.last().series.get('unit-1#level')]).toEqual([true, kept])
    await run.advance(0)
    expect(run.calls.slice(before)).toEqual(['presence', 'sample', 'history 600000'])
    expect(run.last().recordsDue).toBeUndefined()
    run.session.close()
  })

  test('a reset scene is drawn from its first sample on, its records read anew: the display does not wait for the old time', async () => {
    for (const readHistory of [true, false]) {
      const run = harness(loaded, readHistory)
      run.session.start(); await run.settle()
      await run.advance(120 * SAMPLE_INTERVAL_MS)
      const before = Date.parse(run.last().latest!.at.at)
      const drawn = run.snapshots.length, asked = run.calls.length
      run.goBack(110 * SAMPLE_INTERVAL_MS)
      await run.advance(SAMPLE_INTERVAL_MS)
      expect(before - Date.parse(run.last().latest!.at.at)).toBeGreaterThan(100 * SAMPLE_INTERVAL_MS)
      // What was drawn before is never shown beside a value from after the reset, and the records are read once.
      if (readHistory) {
        const first = run.snapshots.slice(drawn).find(snapshot => Date.parse(snapshot.latest!.at.at) < before)!
        expect([first.series.size, first.recordsDue]).toEqual([0, true])
      }
      for (let second = 0; second < 20; second += 1) {
        await run.advance(SAMPLE_INTERVAL_MS)
        expect(sampleStale(run.last(), run.wall())).toBe(false)
      }
      expect(run.calls.slice(asked).filter(call => call.startsWith('history'))).toHaveLength(readHistory ? 1 : 0)
      expect(run.last().recordsDue).toBeUndefined()
      expect(run.last().series.size).toBe(readHistory ? 1 : 0)
      run.session.close()
    }
  })

  test('after a fast-forward the records are read anew, once, and at most every five seconds: a rate is not read across time that was skipped', async () => {
    const run = harness(loaded)
    run.session.start(); await run.settle()
    await run.advance(20 * SAMPLE_INTERVAL_MS)
    const histories = (): number => run.calls.filter(call => call.startsWith('history')).length
    expect(histories()).toBe(1)
    run.goOn(120_000)
    await run.advance(2 * SAMPLE_INTERVAL_MS)
    // The value from before the jump is not kept as if it had held through it: what stands is the record as served.
    expect(histories()).toBe(2); expect(run.last().recordsDue).toBeUndefined()
    const served = run.last().series.get('unit-1#level')!.points
    expect(served[0]!.v).toBe(30); expect(served.length).toBeLessThan(6)
    // Moved on again at once: the display goes on, and its records follow once five seconds have passed.
    run.goOn(120_000)
    await run.advance(2 * SAMPLE_INTERVAL_MS); expect(histories()).toBe(2); expect(run.last().recordsDue).toBeUndefined()
    await run.advance(4 * SAMPLE_INTERVAL_MS); expect(histories()).toBe(3)
    await run.advance(30 * SAMPLE_INTERVAL_MS); expect(histories()).toBe(3)
    run.session.close()
  })

  test('a view that draws no record reads no history: one sample, then a sample a second', async () => {
    const calls: string[] = []
    const at = '2026-10-21T10:00:00.000Z'
    const timers: Array<{ delayMs: number; run: () => void }> = []
    const plain: VignetteView = { title: 'Level', sections: [{ kind: 'values', rows: 2, values: [{ ...levelPen, series: null }] }] }
    const session = createVignetteSession({
      sceneId: 'scene-1' as SceneId, state: '{"title":"Level"}', onChange: () => {}, wallNow: () => 0, schedule: (run, delayMs) => { timers.push({ delayMs, run }); return () => {} },
      routes: {
        presence: async () => { calls.push('presence'); return loaded(at) },
        view: async () => { calls.push('view'); return plain },
        sample: async (_runId, _state, history) => {
          calls.push(history === undefined ? 'sample' : 'history')
          return { at: { at, clock: 'simulation', paused: false }, observations: [], alerts: [], entities: {}, slots: {}, maps: {} }
        },
      },
    })
    session.start()
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve()
    expect([calls, timers.map(timer => timer.delayMs)]).toEqual([['presence', 'view', 'sample'], [SAMPLE_INTERVAL_MS]])
    session.close()
  })

  test('a scene that is not loaded is never loaded: it is asked about again, and drawn once someone loads it', async () => {
    let isLoaded = false
    const run = harness(at => ({ loaded: isLoaded, at }))
    run.session.start()
    await run.settle()
    expect([run.calls, run.last().phase]).toEqual([['presence'], 'inactive'])
    await run.advance(INACTIVE_RETRY_MS)
    expect(run.calls).toEqual(['presence', 'presence'])
    isLoaded = true
    await run.advance(INACTIVE_RETRY_MS)
    expect(run.calls.slice(2)).toEqual(['presence', 'view', 'sample', 'history 600000'])
    expect(run.last().phase).toBe('live')
    run.session.close()
  })

  /** Steps the fake clock 100 ms at a time until the vignette reads stale, at most `steps` times; the wall time it did, or null. */
  const staleWithin = async (run: ReturnType<typeof harness>, steps: number): Promise<number | null> => {
    for (let step = 0; step < steps; step += 1) {
      await run.advance(100)
      if (sampleStale(run.last(), run.wall())) return run.wall()
    }
    return null
  }

  test('a scene that answers every sample in 1.9 s reads as live for a minute: the longest wait leaves room for it', async () => {
    expect(SAMPLE_BACKOFF_MS.at(-1)! + 2_000).toBeLessThanOrEqual(STALE_AFTER_MS)
    const run = harness(loaded)
    run.session.start()
    await run.settle()
    run.answerIn(1_900)
    expect(await staleWithin(run, 600)).toBeNull()
    run.session.close()
  })

  test('a scene that stops answering reads as stale once its last sample is 5 s old', async () => {
    const run = harness(loaded)
    run.session.start()
    await run.settle()
    await run.advance(3 * SAMPLE_INTERVAL_MS)
    run.answerIn(600_000)
    const staleAt = await staleWithin(run, 200)
    const answeredAt = run.last().lastSampleWallMs!
    expect(staleAt! - answeredAt).toBeGreaterThan(STALE_AFTER_MS)
    expect(staleAt! - answeredAt).toBeLessThanOrEqual(STALE_AFTER_MS + 100)
    run.session.close()
  })

  test('a reading outside its declared validity, or bad, adds no point to its trace: the trace breaks there', async () => {
    const run = harness(loaded)
    run.session.start()
    await run.settle()
    await run.advance(3_000)
    const points = () => run.last().series.get('unit-1#level')?.points.length ?? 0
    const before = points()
    run.readsAs('not-applicable')
    await run.advance(3_000)
    expect(points()).toBe(before)
    // Its last value holds no further than the first sample that read it so, not for the record's 90 s hold.
    const silent = run.last().series.get('unit-1#level')!
    const last = silent.points.at(-1)!
    expect(silent.silentFrom).toBeGreaterThan(last.t)
    expect(silent.silentFrom! - last.t).toBeLessThanOrEqual(1_000)
    // Drawn a minute later, 1 px a second: the line ends where the reading went silent, not at the strip's end.
    const now = last.t + 60_000
    const drawn = stripDrawing({ pens: [levelPen], series: run.last().series, observations: [], now, horizonMs: 600_000, width: 600, height: 60, room: 0, setPoints: false, measure: text => text.length * 7 })
    const ends = [...drawn!.pens[0]!.path.matchAll(/L(\d+\.\d)/g)].map(match => Number(match[1]))
    expect(Math.max(...ends)).toBeCloseTo(600 - (now - silent.silentFrom!) / 1_000, 0)
    run.readsAs('bad')
    await run.advance(2_000)
    expect(points()).toBe(before)
    expect(run.last().series.get('unit-1#level')!.silentFrom).toBe(silent.silentFrom)
    run.readsAs('good')
    await run.advance(2_000)
    expect(points()).toBeGreaterThan(before)
    expect(run.last().series.get('unit-1#level')!.silentFrom).toBeUndefined()
    run.session.close()
  })

  test('a pen whose record the scene did not serve draws nothing, its live readings included: its hold is never guessed', async () => {
    const withFlow = trendOf([levelPen, { ...levelPen, ref: 'unit-1#flow', label: 'Unit 1 · Flow', quantity: 'flow', unit: 'kg/s', series: { seriesId: 'unit-1.flow', intervalMs: 1_000 } }])
    const at = '2026-10-21T10:00:00.000Z'
    const snapshots: VignetteSnapshot[] = []
    const session = createVignetteSession({
      // Only the sample asked at once for the records runs: no other.
      sceneId: 'scene-1' as SceneId, state: '{"title":"Level"}', onChange: snapshot => { snapshots.push(snapshot) }, wallNow: () => 0, schedule: (run, delayMs) => { if (delayMs === 0) queueMicrotask(run); return () => {} },
      routes: {
        presence: async () => loaded(at),
        view: async () => withFlow,
        sample: async (_runId, _state, history) => ({
          at: { at, clock: 'simulation', paused: false }, alerts: [], entities: {}, slots: {}, maps: {},
          observations: ['unit-1#level', 'unit-1#flow'].map(ref => ({ ref, at, clock: 'simulation' as const, value: 50, quality: 'good' as const, priority: 'none' as const })),
          ...(history === undefined ? {} : { series: { 'unit-1.level': { holdMs: 90_000, points: [] } } }),
        }),
      },
    })
    session.start()
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve()
    expect([...snapshots.at(-1)!.series.keys()]).toEqual(['unit-1#level'])
    session.close()
  })

  test('a scene that steps once a second holds the display for one step, not one a second: after one, it asks just after the next', async () => {
    const run = harness(loaded)
    // The scene's step: every 1,002 ms (its timer runs a little late each time) it holds World for 100 ms; a request that
    // comes during a step is answered 10 ms after it ends, any other in 10 ms. Its steps start where a test puts them.
    const STEP_MS = 1_002, HOLD_MS = 100, ANSWER_MS = 10
    let stepsFrom = 500
    const waits: number[] = []
    run.answerBy(wall => {
      const into = (((wall - stepsFrom) % STEP_MS) + STEP_MS) % STEP_MS
      const wait = into < HOLD_MS ? HOLD_MS - into : 0
      waits.push(wait)
      return wait + ANSWER_MS
    })
    run.session.start()
    await run.settle()
    await run.advance(5_000)
    expect(waits.length).toBeGreaterThan(4)
    expect(waits.every(wait => wait === 0)).toBe(true)
    // The next request comes 30 ms into a step.
    const asked = waits.length
    run.answerBy(wall => {
      if (waits.length === asked) stepsFrom = wall - 30
      const into = (((wall - stepsFrom) % STEP_MS) + STEP_MS) % STEP_MS
      const wait = into < HOLD_MS ? HOLD_MS - into : 0
      waits.push(wait)
      return wait + ANSWER_MS
    })
    await run.advance(50_000)
    run.session.close()
    // It waited that step out, then asked 120 ms after the next step's end and a second after each request since. Asking
    // a second after the request that met the step, it met one every second, waiting 70 ms, then 72, 74 … (each request
    // 2 ms further from the step's end, its seconds 2 ms shorter than the scene's).
    expect(waits.length - asked).toBeGreaterThan(45)
    expect(waits.slice(asked).filter(wait => wait > 0)).toEqual([70])
  })

  test('a quick scene is asked a second after each request, whatever its answers take', async () => {
    const run = harness(loaded)
    const asked: number[] = []
    run.answerBy(wall => { asked.push(wall); return 7 + (asked.length % 3) * 4 })
    run.session.start()
    await run.settle()
    await run.advance(10_000)
    run.session.close()
    // After the values and their records (asked at once), one request a second from the one before.
    const gaps = asked.slice(1).map((at, index) => at - asked[index]!)
    expect(gaps.length).toBeGreaterThan(8)
    expect(gaps.slice(1)).toEqual(gaps.slice(1).map(() => 1_000))
  })

  test('a scene that is gone stops the vignette', async () => {
    const run = harness(() => null)
    run.session.start()
    await run.settle()
    expect([run.last().phase, run.pending()]).toEqual(['missing', 0])
  })
})
