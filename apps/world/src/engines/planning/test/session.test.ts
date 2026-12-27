// Planning in a session in memory, with its prepared scenario as it lies on disk and a plant that is made up: only its pumps are read.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Answer, type Data, type EngineCode, type Named, checkEngine, startSession } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { engine as guide } from '../../guide/engine.ts'
import { engine as unsolved, planningOver } from '../engine.ts'
import { type MadeUp, solverMadeUp } from './solver.ts'

const WORLD = join(import.meta.dir, '../../..'), data = await mkdtemp(join(tmpdir(), 'planning-'))
afterAll(() => rm(data, { recursive: true, force: true }))
const definitions = await definitionsOnDisk(data, [join(WORLD, 'scenarios'), ...['guide', 'log', 'moment', 'plant', 'grid', 'planning'].map(name => join(WORLD, 'engines', name, 'definitions'))])
const still: EngineCode = () => ({ compute: () => ({}) })

let sessions = 0
const begin = async (solved = true, scenario = 'nuclear-maintenance-planning') => {
  const pumps = { runs: true }, solvers: MadeUp[] = []
  const plant: EngineCode = () => ({ compute: (_to, read) => ({ variables: Object.fromEntries(read.moves.filter(name => /pump-b$/.test(name)).map(name => [name, { running: pumps.runs }])) }) })
  const planning = solved ? planningOver(() => { const one = solverMadeUp(); solvers.push(one); return one }) : unsolved
  const { session, answer } = await startSession({ definitions, code: { guide, log: still, plant, planning }, name: `planning-${++sessions}`, by: 'person one', scenario })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const act = (component: string, action: string, sent?: Named<Data>, more: object = {}): Promise<Answer> => session.request('person one', { from: '/desk', component, action, ...(sent && { with: sent }), ...more })
  const seen = async (component: string): Promise<Named<Data>> => (await session.look('person one', { from: '/desk', component }) as unknown as { seen: { variables: Named<Data> } }).seen.variables
  await session.request('person one', { component: '/desk', action: 'take' })
  return { session, answer, act, seen, pumps, solver: () => solvers.at(-1)!, options: async () => Object.keys((await session.look('person one', { from: '/desk', component: '/schedule' }) as unknown as { seen: { contains: object } }).seen.contains).filter(name => name.startsWith('option')).sort(),
    ai: async (component: string, action: string, sent?: Named<Data>) => session.request({ agent: 'ai ada', for: 'one' }, { from: '/ai-desk', component, action, ...(sent && { with: sent }) }) }
}
const done = async (answer: Promise<Answer>): Promise<Answer> => { const one = await answer; expect(one).toMatchObject({ done: true }); return one }

test('the schedule is worked out, and the option that is recommended stands in its tasks', async () => {
  const { answer, act, seen, options, solver } = await begin()
  expect(answer).not.toHaveProperty('faults')
  // The plant has not computed yet when the schedule is read for the first time.
  expect(((await seen('/schedule')).problems as string[])[0]).toContain('it is not known yet whether "Component cooling water pump B runs."')
  await done(act('/schedule', 'work out'))
  expect(await seen('/schedule')).toMatchObject({ ready: true, problems: [] })
  expect(await seen('/schedule/tasks/isolate/service-water-b-runs')).toEqual({ holds: true })
  expect(await options()).toEqual(['option 1', 'option 2'])
  expect(await seen('/schedule')).toMatchObject({ best: '/schedule/option 1', shown: '/schedule/option 1', 'worked out at': '2026-11-18T07:00+01:00' })
  expect(await seen('/schedule/option 2')).toMatchObject({ is: 'fits', cost: 24_000, buys: ['/schedule/purchases/extra-maintenance-crew'], recommended: false, 'still holds': true })
  expect(await seen('/schedule/option 2')).not.toHaveProperty('whole')
  expect(await seen('/schedule/tasks/isolate')).toEqual({ starts: '2026-11-18T07:30+01:00', finishes: '2026-11-18T08:30+01:00', by: ['/schedule/crews/work-control'], spare: 0 })
  expect(await seen('/schedule/items/component-cooling-pump-a')).toEqual({ 'out from': '2026-11-18T07:30+01:00', 'back at': '2026-11-18T20:00+01:00' })
  expect(solver().asked[0]!.inputs).toMatchObject({ settings: { dataDate: '2026-11-18T06:00:00.000Z' }, rules: [{ kind: 'protected' }, { kind: 'due', job: 'tasks.restore', finishBy: '2026-11-19T14:00:00.000Z' }] })
})

test('one thing is tried beside the others, an option tells why, how it differs and what an estimate does to it', async () => {
  const { act, seen, options } = await begin()
  await act('/schedule', 'work out')
  await done(act('/schedule', 'work out', { label: 'By 19:00', task: 'schedule/tasks/restore', by: '2026-11-18T19:00+01:00' }))
  expect(await options()).toEqual(['option 1', 'option 2', 'option 3'])
  expect(await seen('/schedule/option 3')).toMatchObject({ label: 'By 19:00', is: 'cannot be done' })
  expect(await seen('/schedule')).toMatchObject({ shown: '/schedule/option 1' })
  expect(await act('/schedule/option 3', 'show')).toMatchObject({ done: false, because: 'engine' })
  expect(await act('/schedule/option 3', 'explain', { ask: 'why it cannot be done' })).toMatchObject({ done: true, tells: { list: ['why it cannot be done: all of it'] } })
  expect(await act('/schedule/option 1', 'explain', { ask: 'why it starts then', task: 'tasks/hx-open' })).toMatchObject({ tells: { list: ['why it starts then: Open HX A channel heads'] } })
  expect(await act('/schedule/option 1', 'compare', { to: 'option 2' })).toMatchObject({ tells: { 'hours later': 0, 'costs more by': -24_000, tasks: [] } })
  const tried = await done(act('/schedule/option 1', 'try', { task: 'tasks/hx-work', lasts: 4 })) as unknown as { tells: { 'hours later': number; tasks: readonly Named<Data>[] } }
  expect(tried.tells['hours later']).toBe(2)
  expect(tried.tells.tasks.map(row => row.task)).toEqual(['hx-work', 'hx-nde', 'hx-close', 'sw-restore', 'ready-to-test', 'restore'].map(name => `/schedule/tasks/${name}`))
  expect(await act('/schedule/option 1', 'try', { task: 'tasks/restore', lasts: 1 })).toMatchObject({ done: false })
})

test('a change of the schedule lets its options hold no longer; one that is held stays when it is worked out anew', async () => {
  const { act, seen, options } = await begin()
  await act('/schedule', 'work out')
  await done(act('/schedule/option 1', 'hold', { as: 'Agreed on Tuesday', note: 'By the outage manager' }))
  await done(act('/schedule/tasks/hx-work', 'set', { parameters: { lasts: 3 } }))
  expect(await seen('/schedule/option 1')).toMatchObject({ 'still holds': false, 'held as': 'Agreed on Tuesday' })
  await done(act('/schedule', 'work out'))
  expect(await options()).toEqual(['option 1', 'option 2', 'option 3'])
  expect(await seen('/schedule/option 1')).toMatchObject({ 'still holds': false, 'held as': 'Agreed on Tuesday' })
  expect(await seen('/schedule/option 2')).toMatchObject({ 'still holds': true, recommended: true })
  expect(await act('/schedule/option 2', 'compare', { to: 'option 1' })).toMatchObject({ tells: { 'hours later': 1 } })
  await done(act('/schedule/option 1', 'let go')); await done(act('/schedule', 'work out'))
  expect(await options()).toEqual(['option 2', 'option 3'])
  await done(act('/schedule/option 2', 'take out'))
  expect(await seen('/schedule')).toMatchObject({ best: null, shown: null })
  expect(await seen('/schedule/tasks/isolate')).toMatchObject({ starts: null, by: [] })
})

test('what is refused leaves everything as it was', async () => {
  const { act, seen, solver, pumps, session } = await begin()
  await act('/schedule', 'work out')
  const all = async (): Promise<string> => JSON.stringify(await Promise.all(['/schedule', '/schedule/option 1', '/schedule/option 2', '/schedule/tasks/restore', '/schedule/items/component-cooling-pump-a'].map(seen))), before = await all()
  for (const [component, action, sent] of [
    ['/schedule/crews/inspector', 'take out'], ['/schedule/tasks/restore', 'set', { parameters: { on: ['../crews/inspector'] } }], ['/schedule/tasks/restore', 'set', { parameters: { 'aims at': 'on Wednesday' } }],
    ['/schedule', 'work out', { task: 'schedule/tasks/restore' }], ['/schedule', 'work out', { buys: ['schedule/crews/inspector'] }], ['/schedule/option 1', 'hold'], ['/schedule/option 1', 'let go'], ['/schedule/option 1', 'explain', { ask: 'why it cannot be done' }],
  ] as const) expect({ component, action, sent, answer: await act(component, action, sent) }).toMatchObject({ answer: { done: false, because: 'engine' } })
  await done(act('/schedule', 'work out', undefined, { tried: true }))
  expect(await all()).toBe(before); expect(solver().asked).toHaveLength(1)
  // What stops it is said, and a test is never shorter than its rule allows.
  await done(act('/schedule/tasks/restore', 'set', { parameters: { lasts: 1 } }))
  expect(await seen('/schedule')).toMatchObject({ ready: false, problems: ['Restore, test and accept the A cooling train is shorter than the 1.5 h it must be given at least.'] })
  expect(await act('/schedule', 'work out')).toMatchObject({ done: false })
  await done(act('/schedule/tasks/restore', 'set', { parameters: { lasts: 1.5 } }))
  // The plant is read as it is now.
  await act('/', 'set', { session: { speed: 1 } }); pumps.runs = false; await session.pass(3)
  expect(((await seen('/schedule')).problems as string[]).length).toBe(2)
  expect(await seen('/schedule/tasks/isolate/service-water-b-runs')).toEqual({ holds: false })
})

test('an AI at its desk plans, and changes no rule, no goal and no item', async () => {
  const { session, ai, seen } = await begin()
  expect(await session.request({ agent: 'ai ada', for: 'one' }, { component: '/ai-desk', action: 'take' })).toMatchObject({ done: true })
  expect(await ai('/schedule/tasks/hx-work', 'set', { parameters: { lasts: 2.5 } })).toMatchObject({ done: true })
  expect(await ai('/schedule', 'work out')).toMatchObject({ done: true })
  expect(await seen('/schedule')).toMatchObject({ shown: '/schedule/option 1' })
  for (const [component, action] of [['/schedule/rules/both-b-pumps', 'take out'], ['/schedule/goals/cost', 'take out'], ['/schedule/items/service-water-pump-a', 'take out']] as const)
    expect(await ai(component, action)).toMatchObject({ done: false, because: 'role' })
})

test('kept and gone on with, the schedule has its options and works out as before', async () => {
  const { act, seen, solver } = await begin()
  await act('/schedule', 'work out'); await act('/schedule/option 2', 'hold', { as: 'Agreed' })
  const names = ['/schedule', '/schedule/option 1', '/schedule/option 2', '/schedule/tasks/restore'], before = await Promise.all(names.map(seen))
  await done(act('/', 'keep', { as: 'agent/one/planned', means: 'A schedule that was worked out.' }))
  await done(act('/', 'end'))
  expect(solver().ended).toBe(true)
  const again = await begin(true, 'agent/one/planned')
  expect(await Promise.all(names.map(again.seen))).toEqual(before)
  expect(await again.act('/schedule/option 1', 'explain')).toMatchObject({ tells: { list: ['what sets the finish: all of it'] } }); await done(again.act('/schedule', 'work out'))
  expect(await again.options()).toEqual(['option 1', 'option 2', 'option 3'])
})

test('with no solver the schedule is read, checked and changed, and says that it cannot be worked out', async () => {
  const { answer, act, seen } = await begin(false)
  expect(answer).not.toHaveProperty('faults')
  expect(await seen('/schedule')).toMatchObject({ ready: false, problems: expect.arrayContaining(['Nothing here can work a schedule out: this server has no solver.']) })
  expect(await act('/schedule', 'work out')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('no solver') })
  await done(act('/schedule/tasks/hx-work', 'set', { parameters: { lasts: 3 } }))
})

test('every sort of component is said as the solver reads it', async () => {
  const { act, solver } = await begin(), takeIn = (into: string, name: string, of: string, parameters: Named<Data>, more: object = {}): Promise<Answer> => done(act(`/schedule${into}`, 'take in', { name, of: `planning/${of}`, parameters, ...more }))
  await takeIn('', 'train-a', 'group', { label: 'Train A' })
  await done(act('/schedule/items/service-water-pump-a', 'set', { parameters: { group: '../train-a' } }))
  await takeIn('/shifts', 'weekdays', 'shifts', { weekly: { list: [{ days: ['mon', 'tue'], from: '07:00', to: '15:00' }] }, closed: { list: [{ from: '2026-11-18T12:00+01:00', to: '2026-11-18T13:00+01:00' }] }, known: 'planned' })
  await takeIn('/crews', 'crane', 'tool', { shifts: '../shifts/weekdays', count: 2 })
  await takeIn('/purchases', 'crane-day', 'purchase', { for: '../crews/crane', shifts: '../shifts/duty', 'per use': 500, 'ordered at': '2026-11-17T12:00Z' })
  await takeIn('', 'cleaning', 'choice', {}, { contains: { water: { of: 'planning/way', parameters: { warns: 'It is loud.' } }, steam: { of: 'planning/way', parameters: { cost: 900 } } } })
  await takeIn('/tasks', 'rig crane', 'task', { lasts: 0.5, way: '../cleaning/steam', counts: 'all hours', 'not before': '2026-11-18T09:00+01:00' }, { contains: { crane: { of: 'planning/need', parameters: { 'any of': ['../../crews/crane'], 'how many': 2, 'hands over': true } } } })
  await takeIn('', 'crane-first', 'link', { from: 'tasks/rig crane', to: 'tasks/hx-open', 'waits for': 'start before start', hours: 0.5, way: 'cleaning/steam' })
  await takeIn('/rules', 'one-train', 'rule/in service', { of: ['../items/service-water-pump-a', '../items/service-water-pump-b'] })
  await takeIn('/rules', 'train', 'rule/longest out', { group: '../train-a', hours: 72 })
  await takeIn('/goals', 'out', 'goal', { number: 4, least: 'longest out', groups: ['../train-a'], past: 24 })
  await done(act('/schedule', 'work out', { ways: ['schedule/cleaning/steam'], buys: [], group: 'schedule/train-a', hours: 30, first: 'schedule/train-a' }))
  const { inputs, variants } = solver().asked[0]!
  expect(inputs).toMatchObject({
    equipment: expect.arrayContaining([expect.objectContaining({ key: 'items.service-water-pump-a', group: 'train-a', function: 'service-water' })]), groups: [{ key: 'train-a', label: 'Train A' }],
    calendars: expect.arrayContaining([{ key: 'shifts.weekdays', label: 'weekdays', weekly: [{ days: ['mon', 'tue'], from: '07:00', to: '15:00' }], periods: [], except: [{ start: '2026-11-18T11:00:00.000Z', end: '2026-11-18T12:00:00.000Z' }], source: { by: 'planner' } }]),
    resources: expect.arrayContaining([expect.objectContaining({ key: 'crews.crane', kind: 'tool', count: 2, calendar: 'shifts.weekdays' })]),
    purchases: expect.arrayContaining([{ key: 'purchases.crane-day', label: 'crane-day', resource: 'crews.crane', adds: { calendar: 'shifts.duty' }, replaces: [], price: { perPeriodUsed: 500 }, ordered: { at: '2026-11-17T12:00:00.000Z', by: { kind: 'human' } }, allowed: true }]),
    methods: [{ key: 'cleaning', options: [{ key: 'cleaning.water', fixedCost: 0, caveats: [{ label: 'water', words: 'It is loud.' }] }, { key: 'cleaning.steam', fixedCost: 900 }] }],
    jobs: expect.arrayContaining([expect.objectContaining({ key: 'tasks.rig_crane', method: { choice: 'cleaning', option: 'cleaning.steam' }, duration: { value: 0.5, unit: 'h', calendar: 'elapsed', origin: { by: 'assumption' } }, needs: [{ anyOf: ['crews.crane'], amount: 2, handover: true }], notBefore: expect.objectContaining({ at: '2026-11-18T08:00:00.000Z' }) })]),
    links: expect.arrayContaining([{ from: 'tasks.rig_crane', to: 'tasks.hx-open', type: 'SS', lag: { value: 0.5, unit: 'h' }, method: { choice: 'cleaning', option: 'cleaning.steam' } }]),
    rules: expect.arrayContaining([expect.objectContaining({ kind: 'keep-in-service', atLeast: 1, members: [{ equipment: 'items.service-water-pump-a' }, { equipment: 'items.service-water-pump-b' }] }), expect.objectContaining({ kind: 'span-limit', group: 'train-a', limit: { value: 72, unit: 'h' }, singleEntry: false })]),
  })
  expect(inputs.goals[3]).toEqual({ metric: 'span-over', scope: { groups: ['train-a'] }, threshold: { value: 24, unit: 'h' }, tolerance: { value: 0, unit: 'h' } })
  expect(variants).toMatchObject([{ label: 'Tried', methods: [{ choice: 'cleaning', option: 'cleaning.steam' }], buy: [], also: [{ kind: 'span-limit', group: 'train-a', limit: { value: 30 } }], lead: { group: 'train-a' } }])
})

test('the standard check of an engine finds nothing', async () => {
  expect(await checkEngine({ definitions, code: { guide, log: still, plant: still, planning: planningOver(solverMadeUp) }, scenario: 'nuclear-maintenance-planning', 'kept at': 5, further: 30 })).toEqual([])
})
