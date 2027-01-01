// The prepared scenarios, each with the code of every engine.

import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Data, Definition, Named } from '@leitbild/scenario'
import { MOST_WORK } from '@leitbild/sea'
import { COMMON, read } from '@shared/components'
import { ENGINES } from './test/engines.ts'
import { hasLeadUnit, hasPlant, hasUnits, people, runsThrough, SCENARIOS, start, usesOf } from './test/run-through.ts'
import { MOST_CALLS, MOST_UNITS } from '../engines/dispatch/setup.ts'
import { AT_ONCE } from '../engines/fire/engine.ts'
import { AREAS } from '../engines/monitor/engine.ts'
import { notSent } from '../engines/moment/requesting.ts'
import { MOST_STEPS } from '../engines/procedure/engine.ts'
import { sailingOf } from '../engines/sea/route.ts'
import { unitFaults } from './tools/units.ts'
import { onEarth } from '../views/scenario/shown.ts'
import { maySetSpeed } from '../views/scenario/who.ts'

test('there are twenty-three scenarios, and every number in a definition is in a unit of the table', () => {
  expect(SCENARIOS).toHaveLength(23)
  const units = read([COMMON]).words.units
  expect([...people.values()].flatMap(one => unitFaults(units, one).map(fault => `${one.name}: ${fault.in}: ${fault.why}`))).toEqual([])
})

test('every scenario says what it is about, in tags that others have too or that are its own subject', () => {
  const tags = SCENARIOS.map(name => [name, people.get(name)!.parameters?.tags?.is] as const)
  expect(tags.filter(([, is]) => !Array.isArray(is) || is.length === 0 || new Set(is).size !== is.length || is.some(tag => typeof tag !== 'string' || tag.length > 20))).toEqual([])
  // Those that stand first in the list each have a place of their own there.
  const orders = SCENARIOS.flatMap(name => people.get(name)!.parameters?.order?.is ?? [])
  expect([...orders].sort()).toEqual(orders.map((_, at) => at + 1))
  expect(orders.length).toBeGreaterThan(5)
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

test('what a moment or a step of a guide in a definition requests could be sent as it is written', () => {
  const wrong: string[] = []
  let requests = 0
  const walk = (inside: Definition['contains'], from: string): void => {
    for (const [name, use] of Object.entries(inside ?? {})) {
      const said = use?.parameters as Named<Data> | undefined
      if (said !== undefined && typeof said.component === 'string' && typeof said.action === 'string') {
        requests += 1
        // An engine has the name in full; here it is as it is written, from where the moment stands.
        const why = notSent({ ...said, component: `/${said.component.replace(/^[./]+/, '')}` }, { component: () => undefined })
        if (why !== undefined) wrong.push(`${from}: ${name}: ${why}`)
      }
      walk(use?.contains, `${from}: ${name}`)
    }
  }
  for (const one of people.values()) walk(one.contains, one.name)
  expect(wrong).toEqual([])
  expect(requests).toBeGreaterThan(115)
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

type Said = { readonly name: string; readonly parameters: Named<Data> }
const basesOf = (of: string | undefined): readonly Definition[] => { const one = of === undefined ? undefined : people.get(of); return one === undefined ? [] : [...basesOf(one.of), one] }
/** All that says of itself that it is one of these, with its parameters: what a scenario contains, and what a moment or a guide takes in while it runs. */
const said = (x: unknown, what: string, within: string): readonly Said[] => {
  if (typeof x !== 'object' || x === null) return []
  const { of, parameters } = x as { readonly of?: unknown; readonly parameters?: Named<Data> }, bases = typeof of === 'string' ? basesOf(of) : []
  const given = Object.fromEntries(bases.flatMap(one => Object.entries(one.parameters ?? {})).flatMap(([name, spec]) => { const { is } = spec as { readonly is?: Data }; return is === undefined ? [] : [[name, is]] }))
  return [...(bases.some(one => one.name === what) && 'form' in x === false ? [{ name: within, parameters: { ...given, ...parameters } }] : []), ...Object.values(x).flatMap(inner => said(inner, what, within))]
}

test('every vessel of the prepared scenarios sails a route that is accepted, and every fire and every time in them is within the limits', () => {
  const all = [...people.values()], vessels = all.flatMap(one => said(one, 'sea/vessel', one.name)), fires = all.flatMap(one => said(one, 'fire/fire', one.name))
  expect([vessels.length > 0, fires.length > 3]).toEqual([true, true])
  // The vessels of one scenario are tried together: each takes far less than there is for all of them.
  for (const { name, parameters } of vessels) { const work = { left: MOST_WORK }; sailingOf(parameters, work); expect(1 - work.left / MOST_WORK, name).toBeLessThan(0.1) }
  expect(fires.map(({ parameters }) => parameters['burning-for'] as number).reduce((all, burnt) => all + burnt, 0)).toBeLessThan(AT_ONCE / 100)
  // Far from the limit: a scenario may let its time run on for years.
  expect(Math.max(...all.map(one => one.session?.time ?? 0))).toBeLessThan(100_000_000)
})

test('no prepared scenario comes near the calls and units that one dispatch takes on, with all calls that ever come in, nor the steps of a procedure and the areas of a monitor', () => {
  const most = (what: string): number => Math.max(...[...people.values()].map(one => said(one, what, one.name).length))
  expect([most('dispatch/call') > 20, most('dispatch/unit') > 0]).toEqual([true, true])
  expect(most('dispatch/call')).toBeLessThan(MOST_CALLS / 10)
  expect(most('tools/procedure/step')).toBeGreaterThan(5); expect(most('tools/procedure/step')).toBeLessThan(MOST_STEPS / 10); expect(most('monitor/area')).toBeLessThan(AREAS / 10)
  expect(Math.max(...SCENARIOS.map(name => usesOf(people.get(name)!).filter(([, use]) => basesOf(use.of).some(one => one.name === 'dispatch/unit')).length))).toBeLessThan(MOST_UNITS / 10)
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

test('who looks on at the two trains sees all of it, requests and changes nothing, and stands where the horn is heard', async () => {
  const { session } = await start('two-trains-one-track', ENGINES), from = '/looks-on', signals = '/line/signals'
  for (const by of ['person two', 'person three']) expect(await session.request(by, { component: from, action: 'take' })).toMatchObject({ done: true })
  const look = (component: string) => session.look('person two', { from, component })
  for (const component of ['/train-8101', '/line', '/line/trains/train-8104', '/trains-log']) expect(await look(component)).toMatchObject({ done: true, seen: { 'may be requested': [], 'may be changed': [] } })
  const requests = [{ component: '/train-8101', action: 'press awake' }, { component: `${signals}/skjeberg-s1`, action: 'set route', with: { to: `${signals}/ingedal-a` } }, { component: '/', action: 'set', with: { session: { speed: 2 } } }]
  for (const request of requests) expect(await session.request('person two', { from, ...request })).toMatchObject({ done: false, because: 'role' })
  const own = await look(from) as unknown as { seen: Parameters<typeof onEarth>[0] & object }
  expect(onEarth({ ...own.seen, name: from, contains: [] })).toMatchObject({ lon: 11.2377, lat: 59.1615 })
}, 30_000)

test('every scenario says what to reach, and a card that says it is over says that again, word for word', () => {
  const over: string[] = []
  for (const name of SCENARIOS) {
    const goals = people.get(name)!.parameters?.objectives?.is as readonly string[] | undefined
    expect([name, (goals ?? []).length > 0]).toEqual([name, true])
    for (const [path, use] of usesOf(people.get(name)!)) if (path.endsWith('/exercise-end')) {
      over.push(name)
      expect([name, String(use.parameters?.say).split('What was to be reached:\n')[1]]).toEqual([name, goals!.map(goal => `– ${goal}`).join('\n')])
    }
  }
  expect(over.sort()).toEqual(['fire-desk', 'halden-border', 'halden-emergency', 'ports-emergency', 'supply-run'])
})
