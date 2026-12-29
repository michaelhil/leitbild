// The panel of one component, and the map, each by itself, on a unit of the plant in memory.
import { afterAll, expect, test } from 'bun:test'
import type { Definition } from '@leitbild/scenario'
import { start, store } from '../../../engines/plant/test/definitions.ts'
import { onMap } from '../../scenario/shown.ts'
import { aloneOn } from '../../test/alone-in-memory.ts'
import { ONE_PANEL, panelAlone, reachAlone } from '../one-panel.ts'

const sees = (...sees: string[]) => ({ of: 'people/desk', role: { for: ['person'], sees, requests: [], changes: [] } })
const unit = { of: 'plant/unit' }
const own: Definition[] = [{
  form: 'definition/1', name: 'tools/units to look at', means: 'Two units, and roles that only see.',
  contains: { desk: { of: 'people/desk' }, wall: sees('.'), apart: sees('one/alarms', 'two'), one: unit, two: unit },
}]
const { definitions, clear } = await store(...own), { session, act } = await start(definitions, own[0]!.name), { opened, why } = aloneOn(session, definitions)
afterAll(clear)

test('the alarms of one unit stand alone, and only its own, also where the role sees two units', async () => {
  const wall = await opened(ONE_PANEL, '/one/alarms', '/wall'), found = panelAlone(wall.shows())
  if (typeof found === 'string') throw new Error(found)
  expect([wall.looks, found.panel.held.name, found.panel.visual.code]).toEqual([['/one/alarms', '/one'], '/one/alarms', 'alarms'])
  wall.close()
  // Where it does not see what is around the component, it looks at all it sees; the panel is of this one all the same.
  const apart = await opened(ONE_PANEL, '/one/alarms', '/apart'), other = panelAlone(apart.shows())
  if (typeof other === 'string') throw new Error(other)
  expect(apart.looks).toEqual(['/one/alarms', '/one', '/one/alarms', '/two'])
  expect([apart.shows().all.has('/two/alarms'), other.all.has('/two/alarms'), other.all.has('/one/alarms')]).toEqual([true, false, true])
  apart.close()
}, 30_000)
test('a procedure stands alone, and a role that only sees may request nothing in it', async () => {
  const offered = (await definitions.read('procedures/plant'))!.properties!.offers!.is as unknown as { readonly list: readonly { readonly of: string }[] }
  expect(await act('/one/procedures', 'take in', { name: 'first', of: offered.list[0]!.of })).toMatchObject({ done: true })
  const wall = await opened(ONE_PANEL, '/one/procedures/first', '/wall'), now = wall.shows(), found = panelAlone(now)
  if (typeof found === 'string') throw new Error(found)
  expect(found.panel.visual.code).toBe('procedure')
  const reach = reachAlone(wall.client, 'try-1', now, found.all)
  expect([reach.may('/one/procedures/first', 'take out'), await reach.request('/one/procedures/first', 'take out')]).toMatchObject([false, { done: false, because: 'role' }])
  wall.close()
  const desk = await opened(ONE_PANEL, '/one/procedures/first', '/desk', 'person one'), can = reachAlone(desk.client, 'try-1', desk.shows(), desk.shows().all)
  // On a screen of another site nothing is offered, also to a role that may.
  const shown = reachAlone(desk.client, 'try-1', desk.shows(), desk.shows().all, true)
  expect([shown.may('/one/procedures/first', 'take out'), await shown.request('/one/procedures/first', 'take out')]).toMatchObject([false, { done: false, why: 'Nobody can work a panel on a screen.' }])
  expect([can.may('/one/procedures/first', 'take out'), await can.request('/one/procedures/first', 'take out')]).toMatchObject([true, { done: true }])
  desk.close()
}, 30_000)
test('a component with no panel says so; the map alone needs no component, and shows what the role sees', async () => {
  expect(await why(ONE_PANEL, '/one/plant', '/wall')).toBe('/one/plant has no panel.')
  expect(await why(ONE_PANEL, undefined, '/wall')).toBe('The address of this view says a session, a component and a role.')
  const map = await opened({ learns: true }, undefined, '/wall'), { all, definitions: known, held } = map.shows()
  expect([held, map.looks, all.has('/two/plant'), [...all.values()].every(({ of }) => of === undefined || known.has(of)), Array.isArray(onMap(all, known, 0))]).toEqual([undefined, ['/'], true, true, true])
  map.close()
  expect(await why({ learns: true }, undefined, undefined)).toBe('The address of this view says a session and a role.')
  expect(await why({ learns: true }, '/one/plant', '/apart')).toBe('The role /apart does not see /one/plant.')
}, 30_000)
