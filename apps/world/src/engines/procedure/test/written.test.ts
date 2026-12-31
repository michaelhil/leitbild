// The lines of the written procedures: a check says that it is one, and never that something is so.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Definition } from '@leitbild/scenario'
import { toCheck, toExpect } from '../tools/written.ts'

test('a line that states how a thing should stand says that it is to be checked, and one that asks or tells what to do stays as it is', () => {
  expect([
    'Rods on bottom — ON.', 'a. Steam generator pressures — ALL BELOW 8.1 MPa.', 'Both storage isolators indicate closed.', 'Is SI running?', 'Recheck shutdown and water sources (Step 1).', 'On each train, verify direct cold-leg flow.',
  ].map(line => toCheck(line, false))).toEqual([
    'Check whether this is so: Rods on bottom — ON.', 'a. Check whether this is so: Steam generator pressures — ALL BELOW 8.1 MPa.', 'Check whether this is so: Both storage isolators indicate closed.', 'Is SI running?',
    'Recheck shutdown and water sources (Step 1).', 'On each train, verify direct cold-leg flow.',
  ])
  expect(toCheck('RWST level trend', true)).toBe('Check: RWST level trend')
  expect(['Both valves — FULLY CLOSED.', 'Allow the pumps to respond.'].map(toExpect)).toEqual(['This should now be so: Both valves — FULLY CLOSED.', 'Allow the pumps to respond.'])
})

test('in the procedures written for the plant no line to tick states a reading, and each procedure says what a tick means', async () => {
  const folder = join(import.meta.dir, '../../../scenarios/definitions/procedures/plant'), stated: string[] = []
  let looked = 0, own = 0
  for (const file of new Bun.Glob('*.json').scanSync(folder)) {
    const one = await Bun.file(join(folder, file)).json() as Definition, applies = String((one.parameters!.applies as { readonly is: string }).is)
    expect(applies, file).toContain('A tick beside a check says that somebody looked')
    if (applies.startsWith('A reference')) continue
    own++
    for (const [id, step] of Object.entries(one.contains!)) for (const line of (step?.parameters?.does ?? []) as readonly string[]) {
      if (/^(?:[a-z]\. )?Check whether this is so: /.test(line)) looked++
      else if (/ — /.test(line) && !line.startsWith('This should now be so: ')) stated.push(`${file} ${id}: ${line}`)
    }
  }
  expect(stated).toEqual([])
  expect([own, looked > 60]).toEqual([6, true])
})
