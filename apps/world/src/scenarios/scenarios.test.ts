import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Definition, type Definitions, type Named, type Use, startSession } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { definitionsOnDisk, writtenByPeople } from './store.ts'
import { AWAITED } from './test/awaited-definitions.ts'
import { unitFaults } from './tools/units.ts'

const data = await mkdtemp(join(tmpdir(), 'scenarios-'))
afterAll(() => rm(data, { recursive: true, force: true }))
const people = await writtenByPeople([import.meta.dir]), held = await definitionsOnDisk(data, [import.meta.dir])
const awaited = new Map(AWAITED.map(one => [one.name, one])), definitions: Definitions = {
  ...held,
  read: async name => (await held.read(name)) ?? (one => one && { ...one, name: `${one.name}#1` })(awaited.get(name.split('#')[0]!)),
}
const SCENARIOS = [...new Bun.Glob('*.json').scanSync(import.meta.dir)].map(file => file.replace('.json', '')).sort()

test('there are seventeen scenarios, and every number in a definition is in a unit of the table', () => {
  expect(SCENARIOS).toHaveLength(17)
  const units = read([COMMON]).words.units
  expect([...people.values()].flatMap(one => unitFaults(units, one).map(fault => `${one.name}: ${fault.in}: ${fault.why}`))).toEqual([])
})

// The definitions of an engine that has not moved yet lie in awaiting/<engine>/definitions. Whoever moves it takes them to engines/<engine>/definitions.

/** Every use of a definition, also of those it contains. */
const usesOf = (one: { readonly contains?: Named<Use | null> }, at = ''): [string, Use][] =>
  Object.entries(one.contains ?? {}).flatMap(([name, use]) => (use === null ? [] : [[`${at}/${name}`, use] as [string, Use], ...usesOf(use, `${at}/${name}`)]))

for (const name of SCENARIOS) test(`${name} is read and starts, and each engine that has no code yet stands and says so`, async () => {
  const scenario = await definitions.read(name) as Definition
  const { answer, session } = await startSession({ definitions, name: 'one', by: 'person one', scenario: name })
  expect(answer).toMatchObject({ done: true, seen: { of: `${name}#1`, session: { speed: scenario.session!.speed! } } })
  const engines: string[] = [], from = scenario.contains!.desk ? '/desk' : '/controller'
  for (const [at, use] of usesOf(scenario)) if (use.of && (await definitions.read(use.of))?.engine) engines.push(at)
  expect(engines.length).toBeGreaterThan(0)
  expect(await session!.request('person one', { do: 'request', session: 'one', component: from, action: 'take' })).toMatchObject({ done: true })
  const { faults = [] } = await session!.look('person one', { do: 'look', session: 'one', from, component: '/' }) as { faults?: { component: string }[] }
  expect([...new Set(faults.map(fault => fault.component))].sort()).toEqual(engines.sort())

  // What a moment requests is there to be requested: a scenario to take in, or an action that is offered.
  const inside = new Map(usesOf(scenario)), actionsOf = async (of: string): Promise<string[]> => { const one = await definitions.read(of); return one === undefined ? [] : [...Object.keys(one.actions ?? {}), ...(one.of === undefined ? [] : await actionsOf(one.of))] }
  const later = new Set<string>()
  for (const [at, use] of [...inside].filter(([, use]) => use.of === 'tools/moment').sort(([, a], [, b]) => (a.parameters!.time as number) - (b.parameters!.time as number))) {
    const { component, action, with: sent } = use.parameters as { component?: string; action?: string; with?: { name?: string; of?: string } }
    if (component === undefined) continue
    const to = component.replace(/^\.\./, ''), into = inside.get(to)
    expect({ at, to: to === '' || into?.of !== undefined || later.has(to) }).toEqual({ at, to: true })
    if (action === 'take in') { expect({ at, of: await definitions.read(sent!.of!) !== undefined }).toEqual({ at, of: true }); later.add(`${to}/${sent!.name}`) }
    else if (action !== 'set') expect(await actionsOf(into!.of!)).toContain(action!)
  }
}, 30_000)
