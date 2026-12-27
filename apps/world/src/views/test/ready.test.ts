// What the page does before a hand is on anything, and where it opens and whom it names when its roles do not say.
import { expect, test } from 'bun:test'
import type { Answer, Definition } from '@leitbild/scenario'
import type { Held } from '../held.ts'
import { overTheNet } from '../over-the-net.ts'
import { opensAround } from '../scenario/shown.ts'
import { mayChangeAll } from '../scenario/who.ts'

const until = async (so: () => boolean): Promise<void> => { for (let i = 0; i < 1000 && !so(); i += 1) await Bun.sleep(1); expect(so()).toBe(true) }

test('requests that are held go at once on the one socket that stood open before, each answered to whoever sent it, and it closes with the last', async () => {
  let made = 0, stand = 0
  type Sent = { readonly do: string; readonly once?: string; readonly open?: true; readonly with?: { readonly go: number } }
  const heard: (Sent & { readonly on: number })[] = []
  const server = Bun.serve<{ readonly n: number }>({
    hostname: '127.0.0.1', port: 0, fetch: (request, server) => server.upgrade(request, { data: { n: made += 1 } }) ? undefined : new Response('', { status: 400 }),
    websocket: { data: {} as { readonly n: number }, open: () => { stand += 1 }, close: () => { stand -= 1 },
      message: (socket, raw) => {
        const sent = JSON.parse(String(raw)) as Sent
        heard.push({ on: socket.data.n, ...sent })
        socket.send(JSON.stringify(sent.once === 'refused' ? { done: false, because: 'engine', why: 'no', instead: 'Do not.' } : { done: true, told: `${sent.once} ${sent.with?.go}` }))
      } },
  })
  try {
    const { open } = overTheNet(`http://127.0.0.1:${server.port}`), told: string[] = [], lost: string[] = [], message = (once: string, go: number) => ({ do: 'request', session: 's', from: '/cab', component: '/car', action: 'steer', with: { go }, once, open: true }) as const
    const press = (once: string) => open(message(once, 1), answer => told.push(`${once}: ${answer.done ? answer.told : 'refused'}`), why => lost.push(why))
    const look = open({ do: 'look', session: 's', from: '/cab', component: '/car', open: true }, () => undefined, why => lost.push(why))
    await until(() => stand === 2)
    const first = press('first'), second = press('second'), third = press('refused')
    first.send(message('first', 0.5))
    await until(() => told.length === 4)
    expect(told).toEqual(['first: first 1', 'second: second 1', 'refused: refused', 'first: first 0.5'])
    first.close(), third.close(), second.close()
    await until(() => heard.length === 7)
    // Ended by its last message with no "open"; what was refused is not there to be ended.
    expect(heard.slice(5).map(({ once, open, with: sent }) => [once, open, sent?.go])).toEqual([['first', undefined, 0.5], ['second', undefined, 1]])
    expect([made, stand, new Set(heard.filter(one => one.do === 'request').map(({ on }) => on)).size]).toEqual([2, 2, 1])
    look.close()
    await until(() => stand === 0)
    expect(lost).toEqual([])
  } finally { await server.stop(true) }
})

test('a role inside a component opens over it, as near as its nearest neighbour asks for', () => {
  const at = (name: string, lon: number, lat: number): [string, Held] => [name, { name, contains: [], where: { lon, lat } as never }]
  const loader = at('/loader', 11.4742, 59.00455), driver = at('/loader/driver', 11.4742, 59.00455)
  expect(opensAround('/loader/driver', new Map([loader, driver]))).toEqual({ lon: 11.4742, lat: 59.00455, up: 2400 })
  expect(opensAround('/loader/driver', new Map([loader, driver, at('/heap', 11.4747, 59.0044)]))!.up).toBeCloseTo(331, -1)
  expect(opensAround('/loader/driver', new Map([loader, at('/truck', 11.47422, 59.0045)]))!.up).toBe(200)
  expect(opensAround('/desk', new Map([loader]))).toBeUndefined()
})

test('the roles that may set the speed are named by their labels, as the scenario says them', () => {
  const desk: Definition = { form: 'definition/1', name: 'people/desk', means: 'A desk.', parameters: { label: { is: 'Desk', means: 'its name' } }, role: { changes: ['.'] } }
  const scenario: Definition = { form: 'definition/1', name: 'try', means: 'A try.', contains: {
    desk: { of: 'people/desk', role: { changes: ['exercise'] } }, leader: { of: 'people/desk', parameters: { label: 'Whoever leads' } }, engines: { of: 'people/desk' } } }
  const roles = [['/desk', 'person, ai'], ['/leader', 'person'], ['/engines', 'engine'], ['/ferry/bridge', 'person']].map(([name = '', forWhom = '']) => ({ name, of: 'people/desk#1', for: forWhom }))
  expect(mayChangeAll(scenario, roles, new Map([['people/desk#1', desk]]))).toEqual([{ name: '/leader', label: 'Whoever leads' }])
  expect(mayChangeAll(undefined, roles, new Map())).toEqual([])
})
