// The exercise "the third day": the power goes, comes back, and its guide is led to its end.
import { afterAll, expect, test } from 'bun:test'
import { begin, clear, happened, hoursOf, sooner } from './five.ts'

afterAll(clear)

test('lfr-01-third-day: all power goes at 60 s, and the guide leads on to the four hours of the batteries', async () => {
  const { desk, to, came, card, goOn, nothingOfEvents } = await begin('lfr-01-third-day'), has = async (part: string) => (await desk.variables(`/unit/plant/${part}`)).energized
  expect(await desk.variables('/unit')).toMatchObject({ tripped: true, 'tripped by': 'Manual reactor trip', 'shut down': true })
  await card('display'); await goOn(); await card('between'); await goOn(); await card('power')
  await to(59); expect(await came()).toEqual([]); expect([await has('grid'), await has('busa'), await has('busb')]).toEqual([true, true, true])
  await to(62); expect(await came()).toEqual([['power-goes', 60, true]]); expect([await has('grid'), await has('busa'), await has('busb')]).toEqual([false, false, false])
  await card('batteries')
  expect(await desk.variables('/unit/plant/dmp')).toMatchObject({ 'by-hand': false, 'hours-to-springs': 4, position: 100 })
  expect(await desk.variables('/unit')).toMatchObject({ procedure: 'LFR01-NOPOWER No power, hold the lead with the dampers' })
  await nothingOfEvents()
}, 60_000)

// 48 hours of the plant are about eight minutes of computing. So the two that end them are asked for at 180 s in a copy of the scenario: that
// they are written for 172,860 s is read above.
test('lfr-01-third-day: when the power comes back, the grid is first and the diesels second, in the same second', async () => {
  const later = await begin('lfr-01-third-day', sooner('lfr-01-third-day', 180)), { desk, to, came } = later, has = async (part: string) => (await desk.variables(`/unit/plant/${part}`)).energized
  await to(179); expect(await came()).toEqual([['power-goes', 60, true]]); expect([await has('grid'), await has('busa')]).toEqual([false, false])
  await to(182); expect(await came()).toEqual([['power-goes', 60, true], ['power-comes-1-grid', 180, true], ['power-comes-2-diesels', 180, true]])
  expect(await happened(later)).toEqual([[60, 'all-power-lost', true], [180, 'grid-back', true], [180, 'diesels-back', true]])
  expect([await has('grid'), await has('busa'), await has('busb')]).toEqual([true, true, true])
  await later.nothingOfEvents()
}, 60_000)

// The same guide to its end. The power comes back after five hours in a copy of the scenario, an hour after the batteries are empty: that one
// change of the dampers at most every eight hours holds the lead for all 48 is held by the plant's own test (apps/world/tests/lfr-1.long.ts).
test('lfr-01-third-day: the springs open the dampers when the batteries are empty, a person winds them to 74 %, and with the power back the guide comes to its end', async () => {
  const back = 18_060, { desk, to, card, goOn, nothingOfEvents } = await begin('lfr-01-third-day', sooner('lfr-01-third-day', back), 8), dampers = () => desk.variables('/unit/plant/dmp')
  await card('display'); await goOn(); await card('between'); await goOn(); await to(62); await card('batteries')
  // Four hours from the minute the power went.
  await to(14_400); await card('batteries'); expect(await dampers()).toMatchObject({ 'by-hand': false })
  await to(14_520); await card('dampers'); expect(await dampers()).toMatchObject({ 'by-hand': true, position: 100, 'hours-to-springs': 0 })
  expect(await desk.act('/unit/plant/dmp', 'set position demand', { to: 74 })).toMatchObject({ done: true })
  await to(14_522); await card('hold')
  // Wound on the spot, in up to ten minutes.
  expect((await dampers()).position as number).toBeGreaterThan(80)
  await to(15_122); expect((await dampers()).position as number).toBeCloseTo(74, 0)
  // Then as much heat goes out as the lead gets: the line of the next hour says so.
  await to(18_002)
  const line = hoursOf(await desk.variables('/unit')).at(-1)!
  expect(line.damperPercent as number).toBeCloseTo(74, 0); expect(Math.abs((line.airKw as number) / (line.decayKw as number) - 1)).toBeLessThan(0.05)
  expect((await desk.variables('/unit')).lead).toContain('All lead together now gets about as much heat as it loses.')
  await to(back - 1); await card('hold'); await to(back + 2); await card('back')
  expect([(await desk.variables('/unit/plant/busa')).energized, (await desk.variables('/unit/plant/busb')).energized]).toEqual([true, true])
  // The dampers stay where they were left until somebody asks for another position.
  await to(back + 120); expect((await dampers()).position as number).toBeCloseTo(74, 0); expect(await desk.variables('/unit/plant/lp1')).toMatchObject({ driven: true })
  expect(await desk.act('/unit/plant/dmp', 'set position demand', { to: 0 })).toMatchObject({ done: true })
  await to(back + 1_000); expect((await dampers()).position as number).toBeCloseTo(0, 0)
  await goOn(); await card('look-back'); await goOn()
  expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
}, 120_000)
