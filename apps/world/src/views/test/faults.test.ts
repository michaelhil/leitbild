// What is wrong is said once, however many roles of a person are told it: a list with one key twice empties the page, at the very moment
// it is to say that an engine stands.
import { afterAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Definition } from '@leitbild/scenario'
import { start, store } from '../../engines/plant/test/definitions.ts'
import { brokenIn, faultsIn } from '../scenario/shown.ts'
import { aloneOn } from './alone-in-memory.ts'
import { pageOf } from './mounted.ts'

const twoRoles: Definition = {
  form: 'definition/1', name: 'tools/a unit without its code', means: 'A unit whose engine stands, and two roles that see all of it.',
  contains: { desk: { of: 'people/desk' }, wall: { of: 'people/desk' }, unit: { of: 'plant/unit' } },
}
const { definitions, clear } = await store(twoRoles)
afterAll(clear)

/** The list of the faults, as the page of a session has it. The page itself draws a map, and is too large to be mounted here. */
const FILE = join(import.meta.dir, '../scenario/SessionPage.svelte'), list = /\{#each faults as [\s\S]*?\{\/each\}/.exec(await Bun.file(FILE).text())![0]

test('a fault that two roles are told stands on the page once, also when it is told anew', async () => {
  const { session } = await start(definitions, twoRoles.name, 'try-1', '/desk', { plant: undefined as never }), { opened } = aloneOn(session, definitions)
  const roles = [await opened({ learns: false }, undefined, '/desk', 'person one'), await opened({ learns: false }, undefined, '/wall', 'person one')], watches = roles.flatMap(one => one.shows().watches)
  const told = watches.flatMap(watch => watch.faults), stands = told.filter(({ component }) => component === '/unit')
  // Each role is told it, word for word.
  expect(stands).toHaveLength(2); expect(stands[0]).toEqual(stands[1]!)
  const faults = faultsIn(watches), page = await pageOf(FILE, `<script>const { faults } = $props()</script>${list}`)
  try {
    const at = page.mounted({ faults })
    expect(at.text().split('/unit: ')).toHaveLength(2); expect(at.text()).toContain('has not got its code "plant"')
    // The same component with another reason is another fault.
    const other = { component: '/unit', why: 'something else' }
    at.change({ faults: faultsIn([...watches, { faults: [other, other] }]) })
    expect(at.text().split('/unit: ')).toHaveLength(3); expect(at.text()).toContain('something else')
    at.close()
  } finally { await page.end(); for (const one of roles) one.close() }
}, 60_000)

test('why nothing is told is said as it is now: a server that is there again and has no room is not a way that is lost', async () => {
  const text = await Bun.file(FILE).text(), says = /\{#if broken !== undefined\}[\s\S]*?\{\/if\}/.exec(text)![0], reads = /broken = (\$derived\(.*?brokenIn\(watches\)\)\))/.exec(text)![1]
  const page = await pageOf(FILE, `<script>import { brokenIn } from './shown.ts'; import { asSentence } from '@leitbild/view'; const { told, watches } = $props(), broken = ${reads}</script>${says}`)
  try {
    // It stays the same watch, as it does on the page.
    const watch: { is: 'open' | 'broken' | 'over'; why?: string } = { is: 'open' }, watches = [watch], at = page.mounted({ told: 0, watches })
    expect([brokenIn(watches), at.text()]).toEqual([undefined, ''])
    watch.is = 'broken'; at.change({ told: 1 })
    expect(at.text()).toContain('the way to the server is lost.')
    watch.why = 'What runs on this server now leaves no room for this scenario.'; at.change({ told: 2 })
    expect(at.text()).toContain('What runs on this server now leaves no room for this scenario.'); expect(at.text()).not.toContain('is lost')
    watch.is = 'open'; at.change({ told: 3 })
    expect(at.text()).toBe('')
    at.close()
  } finally { await page.end() }
}, 60_000)
