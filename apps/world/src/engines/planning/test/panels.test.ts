// What the panel of a schedule shows, from what a desk sees in a session in memory: tasks over time, the options and what is late.
import { expect, test } from 'bun:test'
import { type Definition, type Seen, definitionOver } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { axisOf, onLines } from '../chart.ts'
import { chartOf, goalsIn, optionsOf, pickedIn } from '../seen.ts'
import { begin, definitions as written } from './tried.ts'

const whole = async (name: string): Promise<Definition> => { const own = (await written.read(name))!; return own.of === undefined ? own : definitionOver(await whole(own.of), own) }
const START = Date.parse('2026-11-18T06:00:00Z')

test('the option that is shown stands over time by crew and by item, with the shifts, the hours that are bought and what is late', async () => {
  const { session, act } = await begin()
  const see = async () => {
    const all = new Map<string, Held>(), definitions = new Map<string, Definition>()
    const collect = async (name: string): Promise<void> => {
      const { contains = {}, ...own } = (await session.look('person one', { from: '/desk', component: name }) as unknown as { seen: Seen }).seen, inner = Object.keys(contains).map(one => `${name}/${one}`)
      all.set(name, { ...own, name, contains: inner } as Held)
      if (own.of !== undefined && !definitions.has(own.of)) definitions.set(own.of, await whole(own.of))
      for (const one of inner) await collect(one)
    }
    await collect('/schedule')
    return { seen: { all, definitions }, schedule: all.get('/schedule')! }
  }
  const before = await see()
  expect(chartOf(before.seen, before.schedule, 'crew', START)).toBeUndefined()
  await act('/schedule', 'work out')
  const { seen, schedule } = await see(), byCrew = chartOf(seen, schedule, 'crew', START)!, byItem = chartOf(seen, schedule, 'item', START)!
  // Every task stands in it, in the line of each crew it is done with; one crew does one task at a time.
  expect(new Set(byCrew.lanes.flatMap(lane => lane.bars.map(bar => bar.task))).size).toBe(16)
  expect(byCrew.lanes.filter(lane => lane.lines > 1)).toEqual([])
  const contractor = byCrew.lanes.find(lane => lane.label === 'Qualified HX contractor')!
  expect(contractor.away).toEqual([{ left: 0, width: 100 }])
  expect(contractor.bars.length).toBeGreaterThan(0)
  expect(contractor.bars.every(bar => bar.bought)).toBe(true)
  // What is not bought lies where that crew is at work.
  for (const lane of byCrew.lanes) for (const bar of lane.bars) if (!bar.bought) expect(lane.away.filter(away => away.left < bar.left + bar.width - 1e-6 && bar.left < away.left + away.width - 1e-6)).toEqual([])
  expect(byItem.lanes.find(lane => lane.label === 'Service Water Pump B')).toMatchObject({ note: 'left in service', bars: [], out: [] })
  expect(byItem.lanes.find(lane => lane.label === 'Component Cooling Water Pump A')!.out).toHaveLength(1)
  expect(byCrew).toMatchObject({ now: 0, late: [], marks: [{ must: false, label: expect.stringContaining('aims at Wed 18 Nov 21:00') }, { must: true, label: expect.stringContaining('must be finished by Thu 19 Nov 15:00') }] })
  expect(byCrew.axis.days.map(day => day.label)).toEqual(['Wed 18 Nov', 'Thu 19 Nov'])
  expect(goalsIn(seen, schedule)).toEqual(['least late', 'least cost', 'finished first'])
  expect(optionsOf(seen, schedule)).toMatchObject([{ recommended: true, shown: true, is: 'fits', cost: '24,000 NOK', finishes: 'Wed 18 Nov 20:00' }, { label: 'With nobody more', recommended: false, shown: false, is: 'fits', cost: '0 NOK' }])
  const picked = pickedIn(seen, schedule, '/schedule/tasks/restore')!
  expect(picked.late).toBeUndefined()
  expect(picked.after.map(one => one.name)).toContain('/schedule/tasks/ready-to-test')

  await act('/schedule/tasks/restore', 'set', { parameters: { 'aims at': '2026-11-18T12:00+01:00' } })
  expect(optionsOf((await see()).seen, (await see()).schedule)[0]).toMatchObject({ old: true })
  await act('/schedule', 'work out')
  const late = await see()
  expect(chartOf(late.seen, late.schedule, 'crew', undefined)).toMatchObject({ now: undefined, late: ['Restore, test and accept the A cooling train is 8 h late.'] })
  expect(pickedIn(late.seen, late.schedule, '/schedule/tasks/restore')!.late).toBe('8 h')
}, 30_000)

test('bars that lie at the same hour stand under each other, and the hours of a day are those of the time zone', () => {
  expect(onLines([{ start: 0, end: 3 }, { start: 3, end: 5 }, { start: 2, end: 4 }])).toEqual({ bars: [{ start: 0, end: 3, line: 0 }, { start: 2, end: 4, line: 1 }, { start: 3, end: 5, line: 0 }], lines: 2 })
  // The night in which the hour is put forward: from 01:00 it goes on at 03:00.
  const axis = axisOf({ from: Date.parse('2026-03-28T23:00:00Z'), to: Date.parse('2026-03-29T04:00:00Z') }, 'Europe/Oslo')
  expect(axis.hours.map(hour => hour.label)).toEqual(['00:00', '00:30', '01:00', '01:30', '03:00', '03:30', '04:00', '04:30', '05:00', '05:30'])
  const weeks = axisOf({ from: Date.parse('2026-01-01T00:00:00Z'), to: Date.parse('2026-01-31T00:00:00Z') }, 'UTC')
  expect(weeks.hours).toEqual([])
  expect(weeks.days.filter(day => day.label !== '')).toHaveLength(10)
})
