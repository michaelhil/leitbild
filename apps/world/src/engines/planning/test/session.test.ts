// Planning in a session in memory with its solver, which works in programs of its own as it does in service: its prepared scenario as it
// lies on disk, and a plant that is made up, of which only the two pumps the schedule names are read.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MARGIN, solverForEngine } from '@leitbild/schedule'
import { type Answer, type Data, type EngineCode, type Named, checkEngine, startSession } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { engine as guide } from '../../guide/engine.ts'
import { engine, planningOver } from '../engine.ts'
import type { Asked, Solver } from '../solver.ts'

const WORLD = join(import.meta.dir, '../../..'), data = await mkdtemp(join(tmpdir(), 'planning-'))
afterAll(() => rm(data, { recursive: true, force: true }))
const definitions = await definitionsOnDisk(data, [join(WORLD, 'scenarios'), ...['guide', 'log', 'moment', 'plant', 'grid', 'planning'].map(name => join(WORLD, 'engines', name, 'definitions'))])
const still: EngineCode = () => ({ compute: () => ({}) })

let sessions = 0
const begin = async (scenario = 'nuclear-maintenance-planning') => {
  const pumps = { runs: true }, asked: Asked[] = [], solver = { ended: false }
  const plant: EngineCode = () => ({ compute: (_to, read) => ({ variables: Object.fromEntries(read.moves.filter(name => /\/(service-water|component-cooling-water)-pump-b$/.test(name)).map(name => [name, { running: pumps.runs }])) }) })
  /** The solver itself, and what was asked of it. */
  const planning = planningOver((): Solver => {
    const real = solverForEngine()
    return { ...real, workOut: sent => { asked.push(sent); return real.workOut(sent) }, end: async () => { await real.end(); solver.ended = true } }
  })
  const { session, answer } = await startSession({ definitions, code: { guide, log: still, plant, planning }, name: `planning-${++sessions}`, by: 'person one', scenario })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const act = (component: string, action: string, sent?: Named<Data>, more: object = {}): Promise<Answer> => session.request('person one', { from: '/desk', component, action, ...(sent && { with: sent }), ...more })
  const seen = async (component: string): Promise<Named<Data>> => (await session.look('person one', { from: '/desk', component }) as unknown as { seen: { variables: Named<Data> } }).seen.variables
  await session.request('person one', { component: '/desk', action: 'take' })
  return { session, answer, act, seen, pumps, asked, solver, options: async () => Object.keys((await session.look('person one', { from: '/desk', component: '/schedule' }) as unknown as { seen: { contains: object } }).seen.contains).filter(name => name.startsWith('option')).sort(),
    ai: async (component: string, action: string, sent?: Named<Data>) => session.request({ agent: 'ai ada', for: 'one' }, { from: '/ai-desk', component, action, ...(sent && { with: sent }) }) }
}
type Row = { readonly task: string; readonly starts: string; readonly finishes: string; readonly by: readonly string[] }
const rowsOf = (option: Named<Data>): ReadonlyMap<string, Row> => new Map((option.tasks as unknown as { list: readonly Row[] }).list.map(row => [row.task.split('/').at(-1)!, row]))
const done = async (answer: Promise<Answer>): Promise<Answer> => { const one = await answer; expect(one).toMatchObject({ done: true }); return one }

test('the schedule is worked out, and the option that is recommended stands in its tasks', async () => {
  const { answer, act, seen, options, asked } = await begin()
  expect(answer).not.toHaveProperty('faults')
  // The plant has not computed yet when the schedule is read for the first time.
  expect(((await seen('/schedule')).problems as string[])[0]).toContain('it is not known yet whether "Component cooling water pump B runs."')
  await done(act('/schedule', 'work out'))
  expect(await seen('/schedule')).toMatchObject({ ready: true, best: '/schedule/option 1', shown: '/schedule/option 1', 'worked out at': '2026-11-18T07:00+01:00', problems: [expect.stringContaining('are assumptions')] })
  expect(await seen('/schedule/tasks/isolate/service-water-b-runs')).toEqual({ holds: true })
  expect(await options()).toEqual(['option 1'])
  const option = await seen('/schedule/option 1'), rows = rowsOf(option)
  expect(option).toMatchObject({ is: 'fits', cost: 24_000, buys: ['/schedule/purchases/extra-maintenance-crew'], recommended: true, 'still holds': true, finishes: '2026-11-18T20:00+01:00', notes: [expect.stringContaining('If every task takes its longest')] })
  expect(option).not.toHaveProperty('whole')
  // Every task has its crews, starts after those it waits for, and what is in the option stands in the task.
  expect(rows.size).toBe(16)
  const { links } = asked[0]!.inputs
  for (const { from, to } of links) expect({ from, to, waits: Date.parse(rows.get(from.slice(6))!.finishes) <= Date.parse(rows.get(to.slice(6))!.starts) }).toEqual({ from, to, waits: true })
  for (const row of rows.values()) expect(await seen(row.task)).toMatchObject({ starts: row.starts, finishes: row.finishes, by: row.by, spare: expect.any(Number) })
  expect(await seen('/schedule/items/component-cooling-pump-a')).toEqual({ 'out from': rows.get('isolate')!.starts, 'back at': rows.get('restore')!.finishes })
  expect(asked[0]!.inputs).toMatchObject({ settings: { dataDate: '2026-11-18T06:00:00.000Z' }, rules: [{ kind: 'protected' }, { kind: 'due', job: 'tasks.restore', finishBy: '2026-11-19T14:00:00.000Z' }] })
})

test('one thing is tried beside the others, an option tells why, how it differs and what an estimate does to it', async () => {
  const { act, seen, options } = await begin()
  await act('/schedule', 'work out')
  await done(act('/schedule', 'work out', { label: 'By 14:00', task: 'schedule/tasks/restore', by: '2026-11-18T14:00+01:00' }))
  expect(await options()).toEqual(['option 1', 'option 2'])
  expect(await seen('/schedule/option 2')).toMatchObject({ label: 'By 14:00', is: 'cannot be done', recommended: false })
  expect(await seen('/schedule')).toMatchObject({ shown: '/schedule/option 1' })
  expect(await act('/schedule/option 2', 'show')).toMatchObject({ done: false, because: 'engine' })
  expect(await act('/schedule/option 2', 'explain', { ask: 'why it cannot be done' })).toMatchObject({ done: true, tells: { list: expect.arrayContaining([expect.any(String)]) } })
  await done(act('/schedule', 'work out', { label: 'With nobody more', buys: [] }))
  const other = await seen('/schedule/option 3'); expect(other).toMatchObject({ label: 'With nobody more', is: 'fits', cost: 0, buys: [], 'still holds': true })
  expect(await act('/schedule/option 3', 'compare', { to: 'option 1' })).toMatchObject({ tells: { 'costs more by': -24_000, finishes: other.finishes } })
  await done(act('/schedule/option 3', 'show'))
  expect(await seen('/schedule/tasks/restore')).toMatchObject({ finishes: other.finishes })
  expect(await act('/schedule/option 1', 'explain', { ask: 'why it starts then', task: 'tasks/hx-open' })).toMatchObject({ tells: { list: [expect.stringContaining('Open HX A channel heads starts Wed')] } })
  const tried = await done(act('/schedule/option 1', 'try', { task: 'tasks/hx-work', lasts: 4 })) as unknown as { tells: { 'hours later': number; breaks: readonly string[]; tasks: readonly Named<Data>[] } }
  // The inspection of Wednesday is missed, and the next is on Thursday.
  expect(tried.tells).toMatchObject({ 'hours later': 20, breaks: [expect.stringContaining('1 h after it is due')] })
  expect(tried.tells.tasks.map(row => row.task)).toEqual(['hx-work', 'hx-nde', 'hx-close', 'sw-restore', 'ready-to-test', 'restore'].map(name => `/schedule/tasks/${name}`))
  expect(await act('/schedule/option 1', 'try', { task: 'tasks/restore', lasts: 1 })).toMatchObject({ done: false })
}, 30_000)

test('a change of the schedule lets its options hold no longer; one that is held stays when it is worked out anew', async () => {
  const { act, seen, options } = await begin()
  await act('/schedule', 'work out')
  await done(act('/schedule/option 1', 'hold', { as: 'Agreed on Tuesday', note: 'By the outage manager' }))
  await done(act('/schedule/tasks/sw-strainer', 'set', { parameters: { lasts: 1.5 } }))
  expect(await seen('/schedule/option 1')).toMatchObject({ 'still holds': false, 'held as': 'Agreed on Tuesday' })
  await done(act('/schedule', 'work out'))
  expect(await options()).toEqual(['option 1', 'option 2'])
  expect(await seen('/schedule/option 1')).toMatchObject({ 'still holds': false, 'held as': 'Agreed on Tuesday' })
  expect(await seen('/schedule/option 2')).toMatchObject({ 'still holds': true, recommended: true })
  await done(act('/schedule/option 1', 'let go')); await done(act('/schedule', 'work out'))
  expect(await options()).toEqual(['option 2'])
  await done(act('/schedule/option 2', 'take out'))
  expect(await seen('/schedule')).toMatchObject({ best: null, shown: null })
  expect(await seen('/schedule/tasks/isolate')).toMatchObject({ starts: null, by: [] })
}, 30_000)

test('the seconds it may look and the margin of the solver leave room in the 10 seconds an engine has for one action', async () => {
  const { seconds } = (await definitions.read('planning/schedule'))!.parameters!, most = seconds!.limits![1]
  expect(most + MARGIN).toBeLessThanOrEqual(8)
})

test('what is refused leaves everything as it was', async () => {
  const { act, seen, asked, pumps, session } = await begin()
  await act('/schedule', 'work out')
  const all = async (): Promise<string> => JSON.stringify(await Promise.all(['/schedule', '/schedule/option 1', '/schedule/tasks/restore', '/schedule/items/component-cooling-pump-a'].map(seen))), before = await all()
  for (const [component, action, sent] of [
    ['/schedule/crews/inspector', 'take out'], ['/schedule/tasks/restore', 'set', { parameters: { on: ['../crews/inspector'] } }], ['/schedule/tasks/restore', 'set', { parameters: { 'aims at': 'on Wednesday' } }],
    ['/schedule', 'work out', { task: 'schedule/tasks/restore' }], ['/schedule', 'work out', { buys: ['schedule/crews/inspector'] }], ['/schedule/option 1', 'hold'], ['/schedule/option 1', 'let go'], ['/schedule/option 1', 'explain', { ask: 'why it cannot be done' }],
  ] as const) expect({ component, action, sent, answer: await act(component, action, sent) }).toMatchObject({ answer: { done: false, because: 'engine' } })
  await done(act('/schedule', 'work out', undefined, { tried: true }))
  expect(await all()).toBe(before); expect(asked).toHaveLength(1)
  // What stops it is said, and a test is never shorter than its rule allows.
  await done(act('/schedule/tasks/restore', 'set', { parameters: { lasts: 1 } }))
  expect(await seen('/schedule')).toMatchObject({ ready: false, problems: expect.arrayContaining(['Restore, test and accept the A cooling train is shorter than the 1.5 h it must be given at least.']) })
  expect(await act('/schedule', 'work out')).toMatchObject({ done: false })
  await done(act('/schedule/tasks/restore', 'set', { parameters: { lasts: 1.5 } }))
  // The plant is read as it is now.
  await act('/', 'set', { session: { speed: 1 } }); pumps.runs = false; await session.pass(3)
  expect(((await seen('/schedule')).problems as string[]).filter(one => one.includes('it is not so now that'))).toHaveLength(2)
  expect(await seen('/schedule/tasks/isolate/service-water-b-runs')).toEqual({ holds: false })
})

test('an AI at its desk plans, and changes no rule, no goal and no item', async () => {
  const { session, ai, seen } = await begin()
  expect(await session.request({ agent: 'ai ada', for: 'one' }, { component: '/ai-desk', action: 'take' })).toMatchObject({ done: true })
  expect(await ai('/schedule/tasks/sw-strainer', 'set', { parameters: { lasts: 1.5 } })).toMatchObject({ done: true })
  expect(await ai('/schedule', 'work out')).toMatchObject({ done: true })
  expect(await seen('/schedule')).toMatchObject({ shown: '/schedule/option 1' })
  for (const [component, action] of [['/schedule/rules/both-b-pumps', 'take out'], ['/schedule/goals/cost', 'take out'], ['/schedule/items/service-water-pump-a', 'take out']] as const)
    expect(await ai(component, action)).toMatchObject({ done: false, because: 'role' })
})

test('kept and gone on with, the schedule has its options and works out as before', async () => {
  const { act, seen, solver } = await begin()
  await act('/schedule', 'work out'); await act('/schedule/option 1', 'hold', { as: 'Agreed' })
  const names = ['/schedule', '/schedule/option 1', '/schedule/tasks/restore'], before = await Promise.all(names.map(seen))
  await done(act('/', 'keep', { as: 'agent/one/planned', means: 'A schedule that was worked out.' }))
  await done(act('/', 'end'))
  expect(solver.ended).toBe(true)
  const again = await begin('agent/one/planned')
  expect(await Promise.all(names.map(again.seen))).toEqual(before)
  expect(await again.act('/schedule/option 1', 'explain')).toMatchObject({ tells: { list: expect.arrayContaining([expect.stringContaining('Restore, test and accept the A cooling train starts Wed')]) } })
  await done(again.act('/schedule', 'work out'))
  expect(await again.options()).toEqual(['option 1', 'option 2'])
}, 30_000)

test('every sort of component is said as the solver reads it', async () => {
  const { act, asked } = await begin(), takeIn = (into: string, name: string, of: string, parameters: Named<Data>, more: object = {}): Promise<Answer> => done(act(`/schedule${into}`, 'take in', { name, of: `planning/${of}`, parameters, ...more }))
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
  // The solver may find that it cannot be done: here only what it is asked is looked at.
  await done(act('/schedule', 'work out', { ways: ['schedule/cleaning/steam'], buys: [], group: 'schedule/train-a', hours: 30, first: 'schedule/train-a' }))
  const { inputs, variants } = asked[0]!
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
  expect(await checkEngine({ definitions, code: { guide, log: still, plant: still, planning: engine }, scenario: 'nuclear-maintenance-planning', 'kept at': 5, further: 30 })).toEqual([])
})
