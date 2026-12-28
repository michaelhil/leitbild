// One display by itself, on a session in memory: it is shown to a role that only sees, and where it is not shown it says why.
import { afterAll, expect, test } from 'bun:test'
import type { Definition } from '@leitbild/scenario'
import { start, store } from '../../../engines/plant/test/definitions.ts'
import { aloneOn } from '../../test/alone-in-memory.ts'
import { ONE_PANEL, panelAlone } from '../../panel/one-panel.ts'
import { ONE_DISPLAY } from '../one-display.ts'

const sees = (...sees: string[]) => ({ of: 'people/desk', role: { for: ['person'], sees, requests: [], changes: [] } })
const own: Definition[] = [{
  form: 'definition/1', name: 'tools/unit to look at', means: 'A unit with a display, and roles that only see.', contains: {
    desk: { of: 'people/desk' }, wall: sees('unit'), narrow: sees('unit/displays', 'unit/plant'), blind: sees('unit/displays'),
    one: { ...sees('unit'), role: { for: ['person'], sees: ['unit'], requests: [], changes: [], 'at most': 1 } },
    unit: { of: 'plant/unit', contains: { displays: { contains: { overview: { of: 'displays/plant/overview' } } } } },
  },
},
{ form: 'definition/1', name: 'tools/gauge', means: 'Something with a level and a panel.', variables: { level: { means: 'how full', is: 7 } }, visuals: { panel: { opens: 'by itself', shows: { level: 'level' } } } },
{ form: 'definition/1', name: 'tools/gauge to look at', means: 'A gauge directly in the scenario, and roles that see it and not the scenario.', contains: {
  desk: { of: 'people/desk' }, wall: sees('gauge', 'display'), blind: sees('display'), gauge: { of: 'tools/gauge' }, display: { of: 'tools/display', parameters: { shown: 'gauge' } } } }]
const { definitions, clear } = await store(...own), { session, act } = await start(definitions, own[0]!.name)
afterAll(clear)
const OVERVIEW = '/unit/displays/overview'
const { opened, why } = aloneOn(session, definitions)

test('a role that only sees is shown the display with all around what it shows, and with only that where it sees no more', async () => {
  const wall = await opened(ONE_DISPLAY, OVERVIEW, '/wall'), now = wall.shows()
  expect([now.held?.name, now.old, wall.looks]).toEqual([OVERVIEW, false, [OVERVIEW, '/unit']])
  expect(now.definition?.properties?.drawing).toBeDefined()
  expect(now.all.get('/unit/plant/rcp-a')?.variables).toMatchObject({ running: true })
  wall.close()
  const narrow = await opened(ONE_DISPLAY, OVERVIEW, '/narrow')
  expect([narrow.looks, narrow.shows().old]).toEqual([[OVERVIEW, '/unit', '/unit/plant'], false])
  narrow.close()
}, 30_000)
test('where it is not shown it says so in one sentence', async () => {
  expect(await why(ONE_DISPLAY, OVERVIEW, undefined)).toBe('The address of this view says a session, a component and a role.')
  expect(await why(ONE_DISPLAY, OVERVIEW, '/nobody')).toBe('There is no role /nobody.')
  expect(await why(ONE_DISPLAY, OVERVIEW, '/blind')).toBe('The role /blind sees the display /unit/displays/overview and not what it shows.')
  expect(await why(ONE_DISPLAY, '/unit/plant', '/wall')).toBe('/unit/plant is no display.')
  expect(await why(ONE_DISPLAY, '/unit/displays/none', '/wall')).toContain('/unit/displays/none')
  expect(await why(ONE_DISPLAY, OVERVIEW, '/one')).toBeUndefined()
  expect(await why(ONE_DISPLAY, OVERVIEW, '/one', 'person three')).toBe('The role /one is taken: at most 1 agent has it at once.')
}, 30_000)
test('a display that is taken out is said to be gone, and nothing is told after that', async () => {
  const wall = await opened(ONE_DISPLAY, OVERVIEW, '/wall')
  expect(await act(OVERVIEW, 'take out')).toMatchObject({ done: true })
  for (let i = 0; i < 100 && !('why' in wall.last()); i += 1) await Bun.sleep(2)
  expect(wall.last()).toMatchObject({ why: expect.stringContaining(OVERVIEW), ended: true })
}, 30_000)
test('whoever leads a session opens a display in it, and makes a role that only sees for those it is shown to', async () => {
  expect(await act('/unit/displays', 'take in', { name: 'core', of: 'displays/plant/core' })).toMatchObject({ done: true })
  expect(await act('/', 'take in', { name: 'screens', of: 'people/desk', role: { for: ['person'], sees: ['unit'], requests: [], changes: [] } })).toMatchObject({ done: true })
  for (const person of ['person four', 'person five']) {
    const one = await opened(ONE_DISPLAY, '/unit/displays/core', '/screens', person)
    expect(one.last()).toMatchObject({ old: false, held: { parameters: { label: 'Reactor Core' } } })
    one.close()
  }
  expect(await session.request('person four', { from: '/screens', component: '/unit/plant/rcp-a', action: 'stop' })).toMatchObject({ done: false, because: 'role' })
}, 30_000)
test('what stands directly in the scenario is shown to a role that does not see the scenario itself, and a role that sees no more than the display is told so', async () => {
  const { session: other } = await start(definitions, 'tools/gauge to look at'), its = aloneOn(other, definitions)
  const wall = await its.opened(ONE_DISPLAY, '/display', '/wall'), now = wall.shows()
  expect([wall.looks, now.all.get('/gauge')?.variables?.level, now.all.has('/')]).toEqual([['/display', '/', '/gauge'], 7, false])
  wall.close()
  expect(await its.why(ONE_DISPLAY, '/display', '/blind')).toBe('The role /blind sees the display /display and not what it shows.')
  const panel = await its.opened(ONE_PANEL, '/gauge', '/wall'), found = panelAlone(panel.shows())
  if (typeof found === 'string') throw new Error(found)
  // The panel, too, is given all that its role sees.
  expect([found.panel.held.name, found.all.has('/display')]).toEqual(['/gauge', true])
  panel.close()
  // A role that sees the scenario looks at all of it, once.
  const desk = await its.opened(ONE_DISPLAY, '/display', '/desk', 'person one')
  expect([desk.looks, desk.shows().all.get('/')?.of]).toEqual([['/display', '/'], 'tools/gauge to look at#1'])
  desk.close()
}, 30_000)
