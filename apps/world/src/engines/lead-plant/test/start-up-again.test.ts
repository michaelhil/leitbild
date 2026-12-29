// The exercise "start up again", led to the end of its guide.
import { afterAll, expect, test } from 'bun:test'
import type { Data, Named } from '@leitbild/scenario'
import { begin, clear, definitions, hoursOf } from './five.ts'

afterAll(clear)

// Worked as its nine steps say and with the numbers they name: about seven hours of the plant. That a start goes well by the procedure's own
// rules, and what is refused on the way, the plant's own tests hold (apps/world/tests/lfr-1.long.ts and lfr-1-start-up.test.ts).
test('lfr-01-start-up-again begins as the scene did, tripped by hand three days ago; worked as its guide says it comes to 30 MW on the grid and to its end, and nothing trips', async () => {
  const { desk, to, card, goOn, nothingOfEvents } = await begin('lfr-01-start-up-again', definitions, 8), core = () => desk.variables('/unit/plant/core')
  expect(await desk.variables('/unit')).toMatchObject({ tripped: true, 'tripped by': 'Manual reactor trip', 'shut down': true, procedure: 'LFR01-TRIP After a reactor trip' })
  await card('display'); await goOn(); await card('reset')
  const early = await desk.act('/unit/plant/rods', 'set draw', { to: 'Draw out' })
  expect(early).toMatchObject({ done: false, because: 'engine' }); expect((early as { why: string }).why).toContain('The trip still stands. Reset it first')
  expect(await desk.act('/unit/protection', 'reset')).toMatchObject({ done: true })
  await to(2); await card('banks')
  expect(await desk.variables('/unit')).toMatchObject({ tripped: false, procedure: 'LFR01-START Start up again' })
  expect(await desk.act('/unit/plant/core', 'set rods automatic', { to: 'By hand' })).toMatchObject({ done: true })
  expect(await desk.act('/unit/plant/rods', 'set draw', { to: 'Draw out' })).toMatchObject({ done: true })
  await to(1_400); await card('banks')
  const { 'bank-a-insertion': gravity, 'bank-b-insertion': spring } = await desk.variables('/unit/plant/rods')
  expect(gravity).toBe(0); expect(spring).toBeGreaterThan(0)
  await to(1_406); await card('approach')
  expect(await desk.variables('/unit')).toMatchObject({ tripped: false, 'starting up': true })
  expect(await desk.variables('/unit/plant/rods')).toMatchObject({ 'bank-b-insertion': 0 })
  expect((await core())['source-range']).toBeGreaterThan(40)

  let time = 1_406
  const more = async (seconds: number): Promise<void> => { time += seconds; await to(time) }
  const ask = async (rods: number): Promise<void> => { expect(await desk.act('/unit/plant/core', 'set rod demand', { to: rods })).toMatchObject({ done: true }) }
  /** Lets so many seconds go by at a time until a reading is there, and tells how many went by. */
  const until = async (step: number, atMost: number, there: (now: Named<Data>) => boolean, of = core): Promise<number> => {
    const from = time
    while (!there(await of())) { if (time - from >= atMost) throw new Error(`it is not there after ${atMost} s: ${JSON.stringify(await of())}`); await more(step) }
    return time - from
  }
  // Nearer in four steps: the first takes the rods six and a half minutes. The guide names the count after each.
  const counts: number[] = []
  for (const [i, rods] of [30, 40, 45, 48].entries()) {
    await card('approach'); await ask(rods)
    const took = await until(10, 420, now => Math.abs((now['rod-position'] as number) - rods) < 0.1)
    if (i === 0) expect(Math.abs(took - 390)).toBeLessThanOrEqual(20)
    await until(10, 150, now => (now['rods-still-for'] as number) >= 120)
    counts.push((await core())['source-range'] as number)
  }
  for (const [i, count] of [71, 127, 240, 480].entries()) expect({ said: count, near: Math.abs(counts[i]! / count - 1) < 0.1, read: counts[i] }).toEqual({ said: count, near: true, read: counts[i] })
  // Critical at 51 %, and with 53 % the neutrons come to 0.3 % in about 20 minutes.
  await card('critical'); await ask(51); await until(10, 300, now => (now['rods-still-for'] as number) >= 180)
  expect((await core())['startup-rate'] as number).toBeGreaterThan(0); await card('critical'); await ask(53)
  const rise = await until(60, 2_400, now => (now['wide-range'] as number) >= 0.3)
  expect(rise).toBeGreaterThan(600); expect(rise).toBeLessThan(1_800)
  await more(2); await card('automatic'); await ask(51); await until(30, 1_800, now => (now['wide-range'] as number) >= 1)
  expect(await desk.act('/unit/plant/core', 'set rods automatic', { to: 'Automatic' })).toMatchObject({ done: true })
  // The lead gets warm by about 30 °C an hour: about four and a half hours.
  await more(2); await card('warm')
  const warmed = await until(600, 6 * 3_600, now => (now['outlet-temperature'] as number) >= 813.15)
  expect(warmed / 3_600).toBeGreaterThan(3.75); expect(warmed / 3_600).toBeLessThan(5.25)
  await more(2); await card('grid')
  // The turbine runs up by itself and gives about 15 MW. The hours since the trip stand until a load is asked for.
  const turbine = () => desk.variables('/unit/plant/tg')
  await until(300, 1_800, now => (now['electric-power'] as number) > 12, turbine); expect((await turbine())['electric-power']).toBeLessThan(18)
  expect(hoursOf(await desk.variables('/unit')).length).toBeGreaterThan(5)
  expect(await desk.act('/unit/plant/tg', 'set load demand', { to: 30 })).toMatchObject({ done: true })
  await more(900); await card('look-back')
  expect((await turbine())['electric-power']).toBeGreaterThanOrEqual(28); expect(hoursOf(await desk.variables('/unit'))).toEqual([])
  expect(await desk.variables('/unit')).toMatchObject({ tripped: false, 'shut down': false })
  await goOn(); expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
}, 120_000)
