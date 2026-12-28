// What the tests of the prepared scenarios share: every definition people wrote, a session of a scenario, and a run of it from the first step
// of its guides to their end. The scenarios with units are run by the test of the dispatch, those with a plant by plants.test.ts, all others by scenarios.test.ts.

import { afterAll, expect } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { type Data, type Definition, type EngineCode, type Named, type Use, startSession } from '@leitbild/scenario'
import { filesIn } from '../../session-server/engine-code.ts'
import { definitionsOnDisk, writtenByPeople } from '../store.ts'
import { ENGINES } from './engines.ts'
import { LAST_TASK } from './last-task.ts'

const FOLDER = join(import.meta.dir, '../../engines'), HERE = join(import.meta.dir, '..')
const folders = [HERE, ...new Set([...new Bun.Glob('*/definitions/**/*.json').scanSync(FOLDER)].map(file => join(FOLDER, file.split(/[\\/]/)[0]!, 'definitions')))]
const data = await mkdtemp(join(tmpdir(), 'scenarios-'))
afterAll(() => rm(data, { recursive: true, force: true }))
export const people = await writtenByPeople(folders), definitions = await definitionsOnDisk(data, folders)
export const SCENARIOS = [...new Bun.Glob('*.json').scanSync(HERE)].map(file => file.replace('.json', '')).sort()

/** Every use of a definition by its full name, with what its definition contains. */
export const usesOf = (one: Pick<Definition, 'of' | 'contains'>, at = ''): [string, Use][] => {
  const base = one.of === undefined ? undefined : people.get(one.of), under = base === undefined ? [] : usesOf(base, at)
  const own = Object.entries(one.contains ?? {}).flatMap(([name, use]): [string, Use][] => (use === null ? [] : [[`${at}/${name}`, use], ...usesOf(use, `${at}/${name}`)]))
  return [...[...under, ...own].reduce((all, [name, use]) => all.set(name, { ...all.get(name), ...use }), new Map<string, Use>())]
}
export const codeOf = (of: string | undefined): string | undefined => { const one = of === undefined ? undefined : people.get(of); return one?.engine?.code ?? (one?.of === undefined ? undefined : codeOf(one.of)) }
/** A session of a scenario with a person in the role that sees all of it. */
export const start = async (name: string, code: Named<EngineCode>) => {
  const { answer, session } = await startSession({ definitions, code, files: filesIn([FOLDER]), name: 'one', by: 'person one', scenario: name })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const said = people.get(name)!, from = said.contains!.instructor ? '/instructor' : said.contains!.controller ? '/controller' : '/desk'
  expect(await session.request('person one', { component: from, action: 'take' })).toMatchObject({ done: true })
  const act = (component: string, action: string, sent?: Named<Data>, role = from) => session.request('person one', { from: role, component, action, ...(sent && { with: sent }) })
  const look = (component: string, role = from) => session.look('person one', { from: role, component }) as Promise<{ done: boolean; seen?: { variables?: Named<Data> }; faults?: readonly { component: string; why: string }[] }>
  return { answer, session, said, uses: new Map(usesOf(said)), from, act, look, at: async (component: string) => (await look(component)).seen?.variables ?? {} }
}

/** Whether units are sent in it. */
export const hasUnits = (name: string): boolean => usesOf(people.get(name)!).some(([, use]) => codeOf(use.of) === 'dispatch')
/** Whether a lead-cooled unit is in it. Its guides wait for what a person does at the plant, and for up to 48 hours of the plant: they are led
 *  in the tests of that engine (engines/lead-plant/test/scenarios.test.ts). */
export const hasLeadUnit = (name: string): boolean => usesOf(people.get(name)!).some(([, use]) => codeOf(use.of) === 'lead-plant')
/** Whether a unit of the plant is in it, which is computed second by second: the long ones. */
export const hasPlant = (name: string): boolean => usesOf(people.get(name)!).some(([, use]) => codeOf(use.of) === 'plant')

/** A plant and a grid compute long: with them a scenario runs until its guides have ended, and for so many seconds at least. The moments
 *  that come later are run in the tests of the engines they act on. */
const LONG = ['grid', 'plant'], SECONDS = 10
/** What a person does where a step of a guide waits for a plant, a grid, a schedule or a truck. */
const DOES: Named<readonly [component: string, action: string, sent?: Named<Data>]> = {
  '/guide/work-out': ['/schedule', 'work out'], '/guide/pump-stops': ['/maintenance/plant/service-water-pump-b', 'stop'],
  '/guide/last-task': ['/schedule/tasks', 'take in', LAST_TASK],
  '/guide/restore': ['/exercise/halden-four-unit/lines/curated-halden-pwr-hasle-1', 'close'], '/guide/arrival': ['/exercise/calls/field-kitchen', 'send', { units: ['/exercise/truck-3'] }],
}

/** A session of a scenario on its way: `to` lets it go on up to a time, or to the end of its guides if that comes first; `ends` lets it go on
 *  to the end of its guides and looks at what came. */
export type Run = { readonly to: (until: number) => Promise<void>; readonly ends: () => Promise<void> }
/** A scenario starts with no engine that stands, every moment of it comes, and each of its guides leads from its first step to its end. */
export const runsThrough = async (name: string): Promise<void> => (await runOf(name)).ends()
export const runOf = async (name: string): Promise<Run> => {
  const { answer, session, said, act, look, at, uses, from } = await start(name, ENGINES)
  expect(answer).toMatchObject({ done: true, seen: { of: `${name}#1`, session: { speed: said.session!.speed! } } })
  expect((await look('/')).faults).toBeUndefined()
  const inside = (scenario: string) => [...uses].filter(([one]) => dirname(one) === scenario)
  const moments = [...uses].filter(([, use]) => use.of === 'tools/moment'), guides = [...uses].filter(([, use]) => use.of === 'tools/guide').map(([one]) => one)
  const isLong = [...uses].some(([, use]) => LONG.includes(codeOf(use.of) ?? '')), last = isLong ? SECONDS : Math.max(0, ...moments.map(([, use]) => use.parameters!.time as number)), went = new Map(guides.map(one => [one, [] as string[]]))
  expect(guides.length).toBeGreaterThan(0)
  expect(await act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: true })
  let time = 0, waits = true
  const to = async (until: number): Promise<void> => {
    while (time < until && (waits ? time < 1_000 : time < last + 2)) {
      waits = false
      for (const guide of guides) for (;;) {
        const card = await at(`${guide}/card`), steps = went.get(guide)!
        if (card.ended === true) break
        const step = uses.get(`${guide}/${card.step}`)?.parameters ?? {}
        if (card.step !== '' && card.step !== steps.at(-1)) {
          steps.push(card.step as string)
          expect(card).toMatchObject({ label: step.label!, say: step.say! })
          const does = DOES[`${guide}/${card.step}`]
          if (does !== undefined) expect(await act(...does)).toMatchObject({ done: true })
        }
        if (card['left by go on'] !== true) { waits = true; break }
        expect(await act(`${guide}/card`, 'go on')).toMatchObject({ done: true })
      }
      const step = waits ? 1 : 20
      await session.pass(step)
      time += step
    }
  }
  const ends = async (): Promise<void> => {
    await to(Infinity)
    for (const guide of guides) {
      const steps = inside(guide).filter(([, use]) => use.of === 'tools/guide/step').sort(([, a], [, b]) => (a.parameters!.number as number) - (b.parameters!.number as number))
      expect(went.get(guide)).toEqual(steps.map(([one]) => one.slice(guide.length + 1)))
      expect(await at(`${guide}/card`)).toMatchObject({ ended: true })
    }
    for (const [one, { parameters }] of moments) {
      if ((parameters!.time as number) > time) continue
      const { 'came at': came, done } = await at(one)
      expect({ one, came: (came as number) >= (parameters!.time as number) }).toEqual({ one, came: true })
      if (parameters!.action !== undefined) expect({ one, done }).toEqual({ one, done: true })
    }
    expect((await look('/')).faults).toBeUndefined()
    if (from === '/instructor') await deskSees({ act, look, uses, moments: moments.map(([one]) => one) })
    // The next case of the file does not carry this one's engines along.
    expect(await session.request('person one', { component: '/', action: 'end' })).toMatchObject({ done: true })
  }
  return { to, ends }
}
/** The one session of a long scenario in two cases, cut at a time. Whichever case needs the first part begins it, so each can also be run by itself. */
export const inTwoCases = (name: string, cut: number): { readonly first: () => Promise<void>; readonly rest: () => Promise<void> } => {
  let begun: Promise<Run> | undefined
  const cutAt = (): Promise<Run> => begun ??= runOf(name).then(async run => { await run.to(cut); return run })
  return { first: async () => { await cutAt() }, rest: async () => (await cutAt()).ends() }
}
/** Whoever takes part sees what is acted in and the cards, and nothing of what is to come. */
const deskSees = async ({ act, look, uses, moments }: Pick<Awaited<ReturnType<typeof start>>, 'act' | 'look' | 'uses'> & { readonly moments: readonly string[] }): Promise<void> => {
  await act('/desk', 'take', undefined, '/instructor')
  // How a fire burns is not for the desk: it sees what the units report.
  const fires = uses.has('/exercise/fires')
  for (const seen of fires ? ['/exercise/calls', '/exercise/fires/reports'] : ['/exercise']) expect((await look(seen, '/desk')).done).toBe(true)
  for (const [faults] of [...uses].filter(([, use]) => use.of === 'plant/faults')) expect(await act(faults, 'turbine-trip', undefined, '/desk')).toMatchObject({ done: false, because: 'role' })
  // Whoever has the desk alone lets the time pass.
  for (const speed of [0, 10]) {
    expect(await act('/moments/speed', 'set speed', { speed }, '/desk')).toMatchObject({ done: true })
    expect(await look('/', '/desk')).toMatchObject({ seen: { session: { speed } } })
  }
  for (const card of ['/guide/card', '/moments/card']) expect((await look(card, '/desk')).done).toBe(true)
  for (const hidden of ['/guide', '/moments', ...(fires ? ['/exercise/fires'] : []), ...moments]) expect({ hidden, done: (await look(hidden, '/desk')).done }).toEqual({ hidden, done: false })
}
