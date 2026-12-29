// What the panel of a schedule shows, from what a desk sees in a session in memory: tasks over time, the options and what is late.
import { expect, test } from 'bun:test'
import { type Definition, type Seen, definitionOver } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { PanelGiven } from '../../../views/panel.ts'
import { axisOf, onLines } from '../chart.ts'
import { hourIn } from '../hours.ts'
import { becomesOf, beginsBy, chartOf, goalsIn, optionsOf, partsOf, pickedIn, toTryIn } from '../seen.ts'
import { begin, definitions as written } from './tried.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const whole = async (name: string): Promise<Definition> => { const own = (await written.read(name))!; return own.of === undefined ? own : definitionOver(await whole(own.of), own) }
const START = Date.parse('2026-11-18T06:00:00Z')

type Session = Awaited<ReturnType<typeof begin>>['session']
/** What the desk sees of the schedule and all in it. */
const seeing = async (session: Session) => {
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
/** The words the panel shows with these. */
const wordsOf = async ({ seen: { all, definitions }, schedule }: Awaited<ReturnType<typeof seeing>>, more: Partial<PanelGiven> = {}): Promise<string> => {
  const definition = definitions.get(schedule.of!)!, { default: Drawn } = await import('../panels/work-schedule.svelte') as { default: Parameters<typeof render>[0] }
  const given: PanelGiven = { all, definitions, lines: [], time: 0, date: new Date(START).toISOString(), broken: undefined, may: () => true, request: async () => ({ done: true }), ask: async () => ({ done: true }), hold: () => ({ change: () => undefined, close: () => undefined }), choose: () => undefined,
    isOpened: () => false, opens: () => undefined, held: schedule, definition, visual: definition.visuals!.panel!, follows: {}, ...more }
  return render(Drawn, { props: given as never }).body.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
}

test('the option that is shown stands over time by crew and by item, with the shifts, the hours that are bought and what is late', async () => {
  const { session, act } = await begin()
  const see = () => seeing(session)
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
  const pump = byItem.lanes.findIndex(lane => lane.label === 'Component Cooling Water Pump A')
  expect(byItem.lanes[pump]).toMatchObject({ sort: 'item', component: '/maintenance/plant/component-cooling-water-pump-a', bars: [], out: [{ told: 'Component Cooling Water Pump A is out of service' }] })
  // Each task has a row of its own under its item, in the order in which they start, and stands once.
  expect(byItem.lanes.slice(pump + 1, pump + 5).map(lane => [lane.sort, lane.name])).toEqual(['motor-disconnect', 'pump-work', 'inspect', 'motor-reconnect'].map(name => ['task', `/schedule/tasks/${name}`]))
  expect(byItem.lanes.flatMap(lane => lane.bars.map(bar => bar.task)).sort()).toEqual([...new Set(byCrew.lanes.flatMap(lane => lane.bars.map(bar => bar.task)))].sort())
  expect(byItem.lanes.filter(lane => lane.sort === 'item').map(lane => lane.label).slice(-2)).toEqual(['On several items', 'On no item'])
  expect(byCrew).toMatchObject({ now: 0, late: [], marks: [{ must: false, label: expect.stringContaining('aims at Wed 18 Nov 21:00') }, { must: true, label: expect.stringContaining('must be finished by Thu 19 Nov 15:00') }] })
  expect(byCrew.axis.days.map(day => day.label)).toEqual(['Wed 18 Nov', 'Thu 19 Nov'])
  expect(goalsIn(seen, schedule)).toEqual(['least late', 'least cost', 'finished first'])
  expect(optionsOf(seen, schedule)).toMatchObject([{ recommended: true, shown: true, is: 'fits', cost: '24,000 NOK', finishes: 'Wed 18 Nov 20:00' }, { label: 'With nobody more', recommended: false, shown: false, is: 'fits', cost: '0 NOK' }])
  expect(optionsOf(seen, schedule).map(one => one.best)).toEqual(['The best that was found in the time allowed.', 'The best that was found in the time allowed.'])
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

test('the panel shows two options beside each other after one working out, and what can be tried; an answer names tasks that can be pressed', async () => {
  const { session, act } = await begin()
  // Where there is none yet, the button that brings some stands there, once; and who may only look is offered none.
  expect(await wordsOf(await seeing(session))).toMatch(/^(?!.*Work out.*Work out).*No option yet\. Work out/)
  expect(await wordsOf(await seeing(session), { may: () => false })).not.toContain('Work out')
  // The scenario says that it is worked out when it is opened: once, by whoever may, and never again after that.
  const bare = (await seeing(session)).schedule, begins = bare.parameters!['worked out on opening'], anybody = () => true
  expect([begins, beginsBy(bare, begins, anybody), beginsBy(bare, begins, () => false), beginsBy(bare, false, anybody), beginsBy({ ...bare, variables: { ...bare.variables, ready: false } }, begins, anybody)]).toEqual([true, true, false, false, false])
  await act('/schedule', 'work out')
  expect(beginsBy((await seeing(session)).schedule, begins, anybody)).toBe(false)
  const now = await seeing(session), { seen, schedule } = now, words = await wordsOf(now)
  for (const says of ['As the schedule stands', 'With nobody more', '24,000 NOK', 'The best that was found in the time allowed.', 'What if …', 'Can it be done?', 'What becomes of it?']) expect(words).toContain(says)
  // The comparison comes before the picture.
  expect(words.indexOf('With nobody more')).toBeLessThan(words.indexOf('By item'))
  // Whoever may only look is offered nothing to try.
  expect(await wordsOf(now, { may: () => false })).not.toContain('What if …')
  const tasks = toTryIn(seen, schedule)
  expect(tasks).toHaveLength(16)
  expect(tasks.find(one => one.aims)).toEqual({ name: '/schedule/tasks/restore', label: 'Restore, test and accept the A cooling train', lasts: 1.5, by: '2026-11-18T21:00', aims: true })
  const { tells } = await act('/schedule/option 1', 'try', { task: 'tasks/hx-work', lasts: 4 }) as unknown as { tells: unknown }, becomes = becomesOf(seen, schedule, tells)
  expect(becomes[0]).toBe('Finished Thu 19 Nov 16:00, 20 h later.')
  expect(becomes).toContainEqual(expect.stringContaining('1 h after it is due'))
  expect(partsOf(seen, schedule, becomes.find(one => one.startsWith('Clean HX A tubes'))!)[0]).toEqual({ says: 'Clean HX A tubes', task: '/schedule/tasks/hx-work' })
}, 30_000)

test('a task is found in a sentence by its whole name, the longer name first', () => {
  const definitions = new Map([['planning/task', { form: 'definition/1', name: 'planning/task', means: 'A task.', variables: { spare: { means: 'Spare.', sort: 'number' } } }]]) as unknown as ReadonlyMap<string, Definition>
  const task = (name: string, label: string) => [`/s/${name}`, { name: `/s/${name}`, of: 'planning/task', parameters: { label }, contains: [] }] as const, schedule = { name: '/s', contains: [] } as unknown as Held
  const seen = { all: new Map<string, unknown>([['/s', schedule], task('a', 'Open'), task('b', 'Open valve (A+)')]) as unknown as ReadonlyMap<string, Held>, definitions }
  expect(partsOf(seen, schedule, 'Reopen: Open valve (A+) waits for Open.')).toEqual([{ says: 'Reopen: ' }, { says: 'Open valve (A+)', task: '/s/b' }, { says: ' waits for ' }, { says: 'Open', task: '/s/a' }, { says: '.' }])
  expect(partsOf(seen, schedule, 'Nothing is named.')).toEqual([{ says: 'Nothing is named.' }])
})

test('an hour that a clock shows is said with its offset, summer and winter', () => {
  expect(['2026-11-18T21:00', '2026-07-01T06:30', '2026-03-29T01:30', '2026-03-29T03:30'].map(clock => hourIn('Europe/Oslo', clock))).toEqual(['2026-11-18T21:00+01:00', '2026-07-01T06:30+02:00', '2026-03-29T01:30+01:00', '2026-03-29T03:30+02:00'])
})

test('bars that lie at the same hour stand under each other, and the hours of a day are those of the time zone', () => {
  expect(onLines([{ start: 0, end: 3 }, { start: 3, end: 5 }, { start: 2, end: 4 }])).toEqual({ bars: [{ start: 0, end: 3, line: 0 }, { start: 2, end: 4, line: 1 }, { start: 3, end: 5, line: 0 }], lines: 2 })
  // The night in which the hour is put forward: from 01:00 it goes on at 03:00.
  const axis = axisOf({ from: Date.parse('2026-03-28T23:00:00Z'), to: Date.parse('2026-03-29T04:00:00Z') }, 'Europe/Oslo')
  expect(axis.hours.map(hour => hour.label)).toEqual(['00:00', '00:30', '01:00', '01:30', '03:00', '03:30', '04:00', '04:30', '05:00', '05:30'])
  const weeks = axisOf({ from: Date.parse('2026-01-01T00:00:00Z'), to: Date.parse('2026-01-31T00:00:00Z') }, 'UTC')
  expect(weeks.hours).toEqual([])
  expect(weeks.days.filter(day => day.label !== '')).toHaveLength(10)
})
