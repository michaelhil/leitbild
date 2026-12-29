// The prepared scenarios, each with the code of every engine.

import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Definition } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { ENGINES } from './test/engines.ts'
import { hasLeadUnit, hasPlant, hasUnits, people, runsThrough, SCENARIOS, start } from './test/run-through.ts'
import { unitFaults } from './tools/units.ts'
import { maySetSpeed } from '../views/scenario/who.ts'

test('there are twenty-three scenarios, and every number in a definition is in a unit of the table', () => {
  expect(SCENARIOS).toHaveLength(23)
  const units = read([COMMON]).words.units
  expect([...people.values()].flatMap(one => unitFaults(units, one).map(fault => `${one.name}: ${fault.in}: ${fault.why}`))).toEqual([])
})

test('every scenario says what it is about, in tags that others have too or that are its own subject', () => {
  const tags = SCENARIOS.map(name => [name, people.get(name)!.parameters?.tags?.is] as const)
  expect(tags.filter(([, is]) => !Array.isArray(is) || is.length === 0 || new Set(is).size !== is.length || is.some(tag => typeof tag !== 'string' || tag.length > 20))).toEqual([])
  // So few that all of them stand over the list.
  expect(new Set(tags.flatMap(([, is]) => is as readonly string[])).size).toBeLessThan(15)
})

const DESKS = ['people/desk', 'dispatch/desk', 'sea/desk']
test.each(SCENARIOS.filter(name => !hasLeadUnit(name)))('every desk of %s that a person sits at sets the speed, and where time stands at the start its guide says how to let it pass', name => {
  const scenario = people.get(name)!, desks = Object.entries(scenario.contains!).flatMap(([desk, use]) =>
    (DESKS.includes(use?.of ?? '') && (use!.role?.for ?? ['person']).includes('person') ? [{ name: `/${desk}`, of: use!.of!, for: 'person' }] : []))
  expect(desks.length).toBeGreaterThan(0)
  expect(maySetSpeed(scenario, desks, people).map(one => one.name)).toEqual(desks.map(one => one.name))
  const guides = Object.values(scenario.contains!).filter(use => use?.of === 'tools/guide'), says = guides.map(guide => Object.values(guide!.contains!).find(step => step!.parameters!.number === 1)!.parameters!.say)
  if (scenario.session!.speed === 0) expect(says.filter(say => !(say as string).includes('Speed at the top to × 1'))).toEqual([])
})

test('whoever takes a role that has a panel of its own sees it: the role sees itself', () => {
  const chain = (of: string | undefined): readonly Definition[] => { const one = of === undefined ? undefined : people.get(of); return one === undefined ? [] : [one, ...chain(one.of)] }
  const blind: string[] = []
  const walk = (inside: Definition['contains'], from: string): void => {
    for (const [name, use] of Object.entries(inside ?? {})) {
      const all = chain(use?.of), sees = use?.role?.sees ?? all.find(one => one.role?.sees)?.role?.sees, panel = all.find(one => one.visuals?.panel !== undefined)
      if (sees && panel !== undefined && !sees.some(place => ['.', '..', '/', name].includes(place))) blind.push(`${from}: ${name}`)
      walk(use?.contains, `${from}: ${name}`)
    }
  }
  for (const one of people.values()) walk(one.contains, one.name)
  expect(blind).toEqual([])
})

test('no prepared scenario requests that its session starts again: not in a definition, not in a file of an engine, and not in the code of one', async () => {
  const again: string[] = []
  let requests = 0
  /** Whatever says an action and what is sent with it, wherever it stands. */
  const walk = (x: unknown, file: string): void => {
    if (typeof x !== 'object' || x === null) return
    const { action, component, with: sent } = x as { readonly action?: unknown; readonly component?: unknown; readonly with?: { readonly of?: unknown } }
    if (typeof action === 'string') requests += 1
    if (action === 'set' && sent?.of !== undefined) again.push(`${file}: ${String(component)}`)
    for (const inner of Object.values(x)) walk(inner, file)
  }
  const source = join(import.meta.dir, '..')
  for (const place of ['engines', 'scenarios']) for await (const file of new Bun.Glob(`${place}/**/*.json`).scan({ cwd: source })) walk(await Bun.file(join(source, file)).json(), file)
  expect(requests).toBeGreaterThan(50)
  // An engine's code writes what it requests: a set of a component names what it is to be, or only what is other in it.
  for await (const file of new Bun.Glob('engines/**/*.ts').scan({ cwd: source })) if (!/test/.test(file))
    for (const [said] of (await Bun.file(join(source, file)).text()).matchAll(/action: 'set'.*/g)) if (/with: \{ of\b/.test(said)) again.push(`${file}: ${said}`)
  expect(again).toEqual([])
})

// Every other one starts where it is run to its end, here or in the two files named below.
test.each(SCENARIOS.filter(hasLeadUnit))('%s starts, and no engine in it stands', async name => {
  const { answer, look, said } = await start(name, ENGINES)
  expect(answer).toMatchObject({ done: true, seen: { of: `${name}#1`, session: { speed: said.session!.speed! } } })
  expect((await look('/')).faults).toBeUndefined()
})

// Those with units are run to their end once, in engines/dispatch/test/scenarios.test.ts, and those with a plant in plants.test.ts.
test.each(SCENARIOS.filter(name => !hasUnits(name) && !hasLeadUnit(name) && !hasPlant(name)))('%s starts and runs: every moment comes, and each guide leads from its first step to its end', runsThrough, 30_000)

test('the ferry of horten-moss-ferry leaves Horten, crosses and comes to Moss', async () => {
  const { session, act, at } = await start('horten-moss-ferry', ENGINES), seen = new Set<string>()
  await act('/', 'set', { session: { speed: 1 } })
  for (let time = 0; time < 2_400; time += 20) { await session.pass(20); const { does, berth } = await at('/ferry'); seen.add(`${does} ${berth}`) }
  expect([...seen].filter(one => /^(lies|sails)/.test(one)).slice(0, 3)).toEqual(['lies Horten', 'sails Moss', 'lies Moss'])
}, 30_000)
