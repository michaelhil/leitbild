// The day of the scenario in a view that stands alone: a role that sees one component only is told it, and says the hours of the session's page.
import { afterAll, expect, test } from 'bun:test'
import type { Definition } from '@leitbild/scenario'
import { start, store } from '../../engines/plant/test/definitions.ts'
import { ONE_PANEL, reachAlone } from '../panel/one-panel.ts'
import { timeInWords } from '../visuals.ts'
import { createTextView } from '../text-view.ts'
import { aloneOn } from './alone-in-memory.ts'

const DAY = '2027-01-12T07:00:00+01:00', OTHER = '2027-02-01T07:00:00+01:00'
const own: Definition[] = [
  { form: 'definition/1', name: 'tools/sign', means: 'Something with a panel.', visuals: { panel: { opens: 'by itself', shows: {} } } },
  { form: 'definition/1', name: 'tools/a day', means: 'A sign, a desk, and a role that sees the sign alone.', session: { time: 0, speed: 1, date: DAY }, contains: {
    desk: { of: 'people/desk' }, wall: { of: 'people/desk', role: { for: ['person'], sees: ['yard/sign'], requests: [], changes: [] } }, yard: { of: 'tools/scenario', contains: { sign: { of: 'tools/sign' } } } } },
]
own.push({ ...own[1]!, name: 'tools/no day', means: 'The same, and no day is said.', session: { time: 0, speed: 1 } })
const { definitions, clear } = await store(...own), { session, act, pass } = await start(definitions, 'tools/a day')
afterAll(clear)
const { opened } = aloneOn(session, definitions)

test('a role that sees one component says the same hour as one that sees all, and looks at the day again after a minute', async () => {
  let clock = 0
  const wall = await opened(ONE_PANEL, '/yard/sign', '/wall', 'person two', () => clock), desk = await opened(ONE_PANEL, '/yard/sign', '/desk', 'person one', () => clock), now = wall.shows()
  expect([now.all.has('/desk'), now.all.get('/')?.session, now.date, desk.shows().date]).toEqual([false, undefined, DAY, DAY])
  // The page of the session has the day from "/", which the desk sees.
  const page = await session.look('person one', { from: '/desk', component: '/' }) as unknown as { readonly seen: { readonly session: { readonly date: string } } }
  expect(page.seen.session.date).toBe(DAY)
  expect(timeInWords(60, reachAlone(wall.client, 'try-1', now, now.all).date)).toBe('07:01:00')
  // It is no look that stays open.
  expect(wall.looks).not.toContain('/')
  const until = async (is: () => boolean): Promise<void> => { for (let i = 0; i < 200 && !is(); i += 1) await Bun.sleep(2) }
  expect(await act('/', 'set', { session: { date: OTHER } })).toMatchObject({ done: true })
  await pass(2); await Bun.sleep(20)
  expect([wall.shows().date, desk.shows().date]).toEqual([DAY, DAY])
  clock = 61; await pass(2); await until(() => wall.shows().date === OTHER && desk.shows().date === OTHER)
  expect([wall.shows().date, desk.shows().date]).toEqual([OTHER, OTHER])
  wall.close(); desk.close()
})

test('the view as text says the day, too, and a line of another day has its day before it; without a day it counts from the start', async () => {
  const of = async (scenario: string) => {
    const one = await start(definitions, scenario), { opened } = aloneOn(one.session, definitions), { client, close } = await opened(ONE_PANEL, '/yard/sign', '/desk', 'person one')
    close()
    return { ...one, client, view: createTextView(client, { session: 'try-1', from: '/desk' }) }
  }
  const dated = await of('tools/a day')
  await dated.pass(60)
  expect([await dated.view.enter('look'), await dated.view.enter('look /yard/sign')]).toEqual([expect.stringMatching(/^Time 07:01:00\. You see: /), expect.stringMatching(/^Time 07:01:00\.\n\/yard\/sign, /)])
  expect(await dated.view.enter('lines')).toMatch(/^\d+  07:00:00  /)
  // The day is asked each time: it was set anew, and the lines of this day are told by it.
  expect(await dated.act('/', 'set', { session: { date: '2027-01-12T23:59:30+01:00' } })).toMatchObject({ done: true })
  expect(await dated.view.enter('look')).toMatch(/^Time 00:00:30\. /)
  expect((await createTextView(dated.client, { session: 'try-1', from: '/desk' }).enter('lines')).split('\n')[0]).toMatch(/^\d+  12 Jan 23:59:30  /)
  const undated = await of('tools/no day')
  await undated.pass(60)
  expect([await undated.view.enter('look'), await undated.view.enter('lines')]).toEqual([expect.stringMatching(/^Time 00:01:00\. /), expect.stringMatching(/^\d+  00:00:00  /)])
})
