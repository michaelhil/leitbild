// What the page does before a hand is on anything, and where it opens and whom it names when its roles do not say.
import { expect, test } from 'bun:test'
import type { Answer, Definition } from '@leitbild/scenario'
import type { Held } from '../held.ts'
import { overTheNet } from '../over-the-net.ts'
import { opensAround } from '../scenario/shown.ts'
import { mayChangeAll } from '../scenario/who.ts'

const until = async (so: () => boolean): Promise<void> => { for (let i = 0; i < 1000 && !so(); i += 1) await Bun.sleep(1); expect(so()).toBe(true) }

test('a request that is held goes at once on a socket that stood open before, each on its own, and none is left open at the end', async () => {
  let made = 0, stand = 0
  const heard: { readonly on: number; readonly sent: { readonly do: string; readonly once?: string } }[] = []
  const server = Bun.serve<{ readonly n: number }>({
    hostname: '127.0.0.1', port: 0, fetch: (request, server) => server.upgrade(request, { data: { n: made += 1 } }) ? undefined : new Response('', { status: 400 }),
    websocket: { data: {} as { readonly n: number }, open: () => { stand += 1 }, close: () => { stand -= 1 }, message: (socket, raw) => { heard.push({ on: socket.data.n, sent: JSON.parse(String(raw)) }); socket.send(JSON.stringify({ done: true })) } },
  })
  try {
    const { open } = overTheNet(`http://127.0.0.1:${server.port}`), told: Answer[] = [], lost: string[] = []
    const press = (once: string) => open({ do: 'request', session: 's', from: '/cab', component: '/car', action: 'steer', with: { go: 1 }, once, open: true }, answer => told.push(answer), why => lost.push(why))
    const look = open({ do: 'look', session: 's', from: '/cab', component: '/car', open: true }, answer => told.push(answer), why => lost.push(why))
    await until(() => stand === 2)
    for (const [once, on] of [['first', 2], ['second', 3]] as const) {
      const before = made, held = press(once)
      await until(() => heard.some(({ sent }) => sent.once === once))
      expect([before, heard.at(-1)!.on]).toEqual([on, on])
      held.close()
      await until(() => stand === 2)
    }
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
