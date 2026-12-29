// A panel on a page of its own says what it says in the session: mounted as it is served, once with all that its role sees, as in the session,
// and once with what its own page looks at. And that page is told nothing the role does not see.
import { afterAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Definition, Session } from '@leitbild/scenario'
import { definitions as ofDispatch, start as startDispatch } from '../../../engines/dispatch/test/tried.ts'
import { start, store } from '../../../engines/lead-plant/test/definitions.ts'
import { begin, definitions as ofPlanning } from '../../../engines/planning/test/tried.ts'
import { engine as plant } from '../../../engines/plant/engine.ts'
import type { Showing, Sort } from '../../alone.ts'
import { aloneOn } from '../../test/alone-in-memory.ts'
import { pageOf } from '../../test/mounted.ts'
import { followed } from '../../visuals.ts'
import { ONE_PANEL, panelAlone, reachAlone } from '../one-panel.ts'

const SRC = join(import.meta.dir, '../../..'), PANELS = { display: 'views/scenario/panels/display.svelte', procedure: 'engines/procedure/panels/procedure.svelte', desk: 'engines/dispatch/panels/desk.svelte', schedule: 'engines/planning/panels/work-schedule.svelte' }
const sees = (...sees: string[]) => ({ of: 'people/desk', role: { for: ['person'], sees, requests: [], changes: [] } }) as const
const both: Definition = {
  form: 'definition/1', name: 'tools/both plants', means: 'A unit of each plant with a display and a procedure open, and roles that only see.',
  contains: {
    desk: { of: 'people/desk' }, wall: sees('lead', 'old'), shelf: sees('lead/displays'), narrow: sees('lead/displays', 'lead/plant'),
    lead: { of: 'lead-plant/unit', contains: { displays: { contains: { lp1: { of: 'lead-plant/displays/lp1' }, core: { of: 'lead-plant/displays/core' } } }, procedures: { contains: { trip: { of: 'lead-plant/procedures/lfr01-trip' } } } } },
    old: { of: 'plant/unit', contains: { displays: { contains: { rcp: { of: 'displays/plant/rcp-a' } } }, procedures: { contains: { first: { of: 'procedures/plant/e-0' } } } } },
  },
}
const { definitions, clear } = await store(both), { session, at } = await start(definitions, both.name, 'try-1', '/desk', { plant })
afterAll(clear)

/** All that the role sees, as the page of the session has it. */
const IN_SESSION: Sort = { learns: true, of: () => ({ places: [undefined], blind: 'nothing' }) }
/** What the panel of a component says on a page of its own, and in the session; and what its own page was told of. */
const said = async (its: Session, defined: Parameters<typeof aloneOn>[1], panel: keyof typeof PANELS, component: string, role: string, person?: string) => {
  const { opened } = aloneOn(its, defined), page = await pageOf(join(SRC, PANELS[panel]))
  try {
    const texts: string[] = [], told: Showing[] = [], looks: string[][] = []
    for (const sort of [ONE_PANEL, IN_SESSION]) {
      const one = await opened(sort, component, role, person), shows = one.shows(), found = panelAlone(shows)
      if (typeof found === 'string') throw new Error(found)
      const reach = reachAlone(one.client, 'try-1', shows, found.all), { held, visual } = found.panel
      const mounted = page.mounted({ ...reach, ...found.panel, follows: followed(visual, held), ask: reach.request })
      texts.push(mounted.text()); told.push(shows); looks.push(one.looks)
      mounted.close(); one.close()
    }
    return { alone: texts[0]!, inSession: texts[1]!, told: told[0]!, all: told[1]!, looks: looks[0]! }
  } finally { await page.end() }
}

/** No component is told that the role does not see in the session. */
const expectNoMore = ({ told, all }: Awaited<ReturnType<typeof said>>): void => expect([...told.all.keys()].filter(name => !all.all.has(name))).toEqual([])

test('a display of each plant has its values on a page of its own, as in the session', async () => {
  for (const [component, unit, value] of [['/lead/displays/lp1', '/lead', '450 rpm'], ['/old/displays/rcp', '/old', 'kg/s']] as const) {
    const its = await said(session, definitions, 'display', component, '/wall', 'person two')
    expect(its.alone).toContain(value); expect(its.alone).not.toContain('not set'); expect(its.alone).toBe(its.inSession)
    // Of the two units the role sees it is told of the one that is shown.
    expect(its.looks).toEqual([component, `${unit}/displays`, unit]); expectNoMore(its)
  }
}, 60_000)
test('a procedure of each plant reads the plant on a page of its own, as in the session', async () => {
  for (const component of ['/lead/procedures/trip', '/old/procedures/first']) {
    expect(await at('/desk').act(component, 'begin')).toMatchObject({ done: true })
    const its = await said(session, definitions, 'procedure', component, '/wall', 'person two')
    expect(its.alone).toMatch(/Step 1 of \d+/); expect(its.alone).toMatch(/eutron (power|flux): below 5 % ?100 % ?not met/); expect(its.alone).toBe(its.inSession); expectNoMore(its)
  }
}, 60_000)
test('a role that sees the display and not the plant is told nothing of the plant; one that sees the plant and not the unit around it reads the plant', async () => {
  const shelf = await said(session, definitions, 'display', '/lead/displays/lp1', '/shelf', 'person three')
  expect(shelf.alone).toContain('Lead pump 1not set'); expect(shelf.alone).not.toContain('rpm'); expect(shelf.alone).toBe(shelf.inSession); expectNoMore(shelf)
  expect([...shelf.told.all.keys()].filter(name => name.startsWith('/lead/plant'))).toEqual([])
  const narrow = await said(session, definitions, 'display', '/lead/displays/core', '/narrow', 'person four')
  expect(narrow.alone).toContain('550.0 °C'); expect(narrow.alone).toBe(narrow.inSession); expectNoMore(narrow)
  expect(narrow.looks).toEqual(['/lead/displays/core', '/lead/displays', '/lead', '/lead/plant'])
}, 60_000)
test('the desk of the dispatch says what it says in the session', async () => {
  const { session: its } = await startDispatch('halden-emergency', '/instructor'), desk = await said(its, ofDispatch() as never, 'desk', '/desk', '/instructor', 'person one')
  expect(desk.alone).toContain('Tistedal fall'); expect(desk.alone).toContain('10 of 10 units free'); expect(desk.alone).toBe(desk.inSession); expectNoMore(desk)
}, 60_000)
test('the schedule says what it says in the session', async () => {
  // Worked out before: a panel that opens first has it worked out by itself, and the two would be looked at while that goes on.
  const { session: its, act } = await begin()
  expect(await act('/schedule', 'work out')).toMatchObject({ done: true })
  const schedule = await said(its, ofPlanning as never, 'schedule', '/schedule', '/desk', 'person one')
  expect(schedule.alone).toContain('30 planning values are assumptions'); expect(schedule.alone).toBe(schedule.inSession); expectNoMore(schedule)
}, 60_000)
