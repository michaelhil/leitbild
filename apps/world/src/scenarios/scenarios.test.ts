// The prepared scenarios. The definitions of an engine that has not moved yet lie in awaiting/<engine>/definitions; whoever moves
// it takes them to engines/<engine>/definitions.

import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { type Data, type Definition, type EngineCode, type Named, type Use, startSession } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { filesIn } from '../session-server/engine-code.ts'
import { definitionsOnDisk, writtenByPeople } from './store.ts'
import { MOVED, pretended } from './test/pretended.ts'
import { unitFaults } from './tools/units.ts'

const ENGINES = join(import.meta.dir, '../engines'), folders = [import.meta.dir, ...new Set([...new Bun.Glob('*/definitions/**/*.json').scanSync(ENGINES)].map(file => join(ENGINES, file.split(/[\\/]/)[0]!, 'definitions')))]
const data = await mkdtemp(join(tmpdir(), 'scenarios-'))
afterAll(() => rm(data, { recursive: true, force: true }))
const people = await writtenByPeople(folders), definitions = await definitionsOnDisk(data, folders)
const SCENARIOS = [...new Bun.Glob('*.json').scanSync(import.meta.dir)].map(file => file.replace('.json', '')).sort()

/** Every use of a definition by its full name, with what its definition contains. */
const usesOf = (one: Pick<Definition, 'of' | 'contains'>, at = ''): [string, Use][] => {
  const base = one.of === undefined ? undefined : people.get(one.of), under = base === undefined ? [] : usesOf(base, at)
  const own = Object.entries(one.contains ?? {}).flatMap(([name, use]): [string, Use][] => (use === null ? [] : [[`${at}/${name}`, use], ...usesOf(use, `${at}/${name}`)]))
  return [...[...under, ...own].reduce((all, [name, use]) => all.set(name, { ...all.get(name), ...use }), new Map<string, Use>())]
}
const codeOf = (of: string | undefined): string | undefined => { const one = of === undefined ? undefined : people.get(of); return one?.engine?.code ?? (one?.of === undefined ? undefined : codeOf(one.of)) }
/** A session of a scenario with a person in the role that sees all of it. */
const start = async (name: string, code: Named<EngineCode>) => {
  const { answer, session } = await startSession({ definitions, code, files: filesIn([ENGINES]), name: 'one', by: 'person one', scenario: name })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const said = people.get(name)!, from = said.contains!.instructor ? '/instructor' : said.contains!.controller ? '/controller' : '/desk'
  expect(await session.request('person one', { component: from, action: 'take' })).toMatchObject({ done: true })
  const act = (component: string, action: string, sent?: Named<Data>, role = from) => session.request('person one', { from: role, component, action, ...(sent && { with: sent }) })
  const look = (component: string, role = from) => session.look('person one', { from: role, component }) as Promise<{ done: boolean; seen?: { variables?: Named<Data> }; faults?: readonly { component: string; why: string }[] }>
  return { answer, session, said, uses: new Map(usesOf(said)), from, act, look, at: async (component: string) => (await look(component)).seen?.variables ?? {} }
}

test('there are seventeen scenarios, and every number in a definition is in a unit of the table', () => {
  expect(SCENARIOS).toHaveLength(17)
  const units = read([COMMON]).words.units
  expect([...people.values()].flatMap(one => unitFaults(units, one).map(fault => `${one.name}: ${fault.in}: ${fault.why}`))).toEqual([])
})

test.each(SCENARIOS)('%s starts, and the engines whose code has not moved stand and say so, and no other', async name => {
  const { answer, look, uses, said } = await start(name, MOVED)
  expect(answer).toMatchObject({ done: true, seen: { of: `${name}#1`, session: { speed: said.session!.speed! } } })
  const engines = [...uses].filter(([, use]) => codeOf(use.of) !== undefined)
  const { faults = [] } = await look('/')
  expect([...new Set(faults.map(fault => fault.component))].sort()).toEqual(engines.filter(([, use]) => !(codeOf(use.of)! in MOVED)).map(([at]) => at).sort())
})

/** A plant and a grid compute long: with them a scenario runs until its guides have ended, and for so many seconds at least. The moments
 *  that come later are run in the tests of the engines they act on. */
const LONG = ['grid', 'plant'], SECONDS = 10
/** What a person does where a step of a guide waits for something in the scenario. */
const DOES: Named<readonly [component: string, action: string, sent?: Named<Data>]> = {
  '/guide/restore': ['/exercise/halden-four-unit/lines/curated-halden-pwr-hasle-1', 'close'], '/guide/arrival': ['/exercise/calls/field-kitchen', 'send', { units: ['/exercise/truck-3'] }],
}

test.each(SCENARIOS)('%s runs: every moment comes, and each guide leads from its first step to its end', async name => {
  const { code, wish } = pretended(), { session, act, look, at, uses, from } = await start(name, code)
  expect((await look('/')).faults).toBeUndefined()
  const inside = (scenario: string) => [...uses].filter(([one]) => dirname(one) === scenario), full = (scenario: string, x: string): string => x.replace(/^\.\./, dirname(scenario) === '/' ? '' : dirname(scenario))
  const moments = [...uses].filter(([, use]) => use.of === 'tools/moment'), guides = [...uses].filter(([, use]) => use.of === 'tools/guide').map(([one]) => one)
  const isLong = [...uses].some(([, use]) => LONG.includes(codeOf(use.of) ?? '')), last = isLong ? SECONDS : Math.max(0, ...moments.map(([, use]) => use.parameters!.time as number)), went = new Map(guides.map(one => [one, [] as string[]]))
  expect(guides.length).toBeGreaterThan(0)
  expect(await act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: true })
  let time = 0, waits = true
  while (waits ? time < 1_000 : time < last + 2) {
    waits = false
    for (const guide of guides) for (;;) {
      const card = await at(`${guide}/card`), steps = went.get(guide)!
      if (card.ended === true) break
      const said = uses.get(`${guide}/${card.step}`)?.parameters ?? {}
      if (card.step !== '' && card.step !== steps.at(-1)) {
        steps.push(card.step as string)
        expect(card).toMatchObject({ label: said.label!, say: said.say! })
        const does = DOES[`${guide}/${card.step}`]
        if (does !== undefined) expect(await act(...does)).toMatchObject({ done: true })
        else if (said.until !== undefined) wish(full(guide, said.until as string), said['is true'] ?? said['is text'] ?? said['at least']!)
      }
      if (card['left by go on'] !== true) { waits = true; break }
      expect(await act(`${guide}/card`, 'go on')).toMatchObject({ done: true })
    }
    const step = waits ? 1 : 20
    await session.pass(step)
    time += step
  }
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
  // Whoever takes part sees what is acted in and the cards, and nothing of what is to come.
  if (from !== '/instructor') return
  await act('/desk', 'take', undefined, from)
  // How a fire burns is not for the desk: it sees what the units report.
  const fires = uses.has('/exercise/fires')
  for (const seen of fires ? ['/exercise/calls', '/exercise/fires/reports'] : ['/exercise']) expect((await look(seen, '/desk')).done).toBe(true)
  for (const [faults] of [...uses].filter(([, use]) => use.of === 'plant/faults')) expect(await act(faults, 'turbine-trip', undefined, '/desk')).toMatchObject({ done: false, because: 'role' })
  for (const card of ['/guide/card', '/moments/card']) expect((await look(card, '/desk')).done).toBe(true)
  for (const hidden of ['/guide', '/moments', ...(fires ? ['/exercise/fires'] : []), ...moments.map(([one]) => one)]) expect({ hidden, done: (await look(hidden, '/desk')).done }).toEqual({ hidden, done: false })
}, 30_000)

test('the ferry of horten-moss-ferry leaves Horten, crosses and comes to Moss', async () => {
  const { session, act, at } = await start('horten-moss-ferry', MOVED), seen = new Set<string>()
  await act('/', 'set', { session: { speed: 1 } })
  for (let time = 0; time < 2_400; time += 20) { await session.pass(20); const { does, berth } = await at('/ferry'); seen.add(`${does} ${berth}`) }
  expect([...seen].filter(one => /^(lies|sails)/.test(one)).slice(0, 3)).toEqual(['lies Horten', 'sails Moss', 'lies Moss'])
}, 30_000)
