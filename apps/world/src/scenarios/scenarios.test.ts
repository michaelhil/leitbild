// The prepared scenarios. The definitions of an engine that has not moved yet lie in awaiting/<engine>/definitions; whoever moves
// it takes them to engines/<engine>/definitions.

import { expect, test } from 'bun:test'
import { COMMON, read } from '@shared/components'
import { MOVED } from './test/pretended.ts'
import { codeOf, hasUnits, people, runsThrough, SCENARIOS, start } from './test/run-through.ts'
import { unitFaults } from './tools/units.ts'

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

// Those with units are run to their end once, in engines/dispatch/test/scenarios.test.ts.
test.each(SCENARIOS.filter(name => !hasUnits(name)))('%s runs: every moment comes, and each guide leads from its first step to its end', runsThrough, 30_000)

test('the ferry of horten-moss-ferry leaves Horten, crosses and comes to Moss', async () => {
  const { session, act, at } = await start('horten-moss-ferry', MOVED), seen = new Set<string>()
  await act('/', 'set', { session: { speed: 1 } })
  for (let time = 0; time < 2_400; time += 20) { await session.pass(20); const { does, berth } = await at('/ferry'); seen.add(`${does} ${berth}`) }
  expect([...seen].filter(one => /^(lies|sails)/.test(one)).slice(0, 3)).toEqual(['lies Horten', 'sails Moss', 'lies Moss'])
}, 30_000)
