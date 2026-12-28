// The way over the net: one socket for all requests that stay open, and how a program and a page of another site say who they are.
import { expect, test } from 'bun:test'
import { overTheNet } from '../src/index.ts'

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

test('a proof is a header with a message; on a socket a program sends it so too, and a page that holds its own sends it as the first text', async () => {
  const posted: (string | null)[] = [], opened: (string | null)[] = [], texts: string[] = [], told: string[] = [], done = { done: true, told: 'Done.' }
  const server = Bun.serve({
    hostname: '127.0.0.1', port: 0,
    fetch: (request, server) => {
      const said = request.headers.get('authorization')
      if (server.upgrade(request)) { opened.push(said); return undefined }
      posted.push(said)
      return Response.json(done)
    },
    websocket: { message: (socket, raw) => { texts.push(String(raw).startsWith('{') ? 'message' : String(raw)); if (String(raw).startsWith('{')) socket.send(JSON.stringify(done)) } },
  })
  try {
    const at = `http://127.0.0.1:${server.port}`, look = { do: 'look', session: 's', from: '/desk', component: '/', open: true } as const
    let has: string | undefined
    for (const proof of ['of-a-program', () => has, undefined] as const) {
      const { send, open } = overTheNet(at, proof), before = told.length
      await send({ do: 'look' })
      if (typeof proof === 'function') has = 'of-a-page', await send({ do: 'look' })
      const one = open(look, () => told.push('look'), () => told.push('lost'))
      await until(() => told.length === before + 1)
      one.close()
    }
    expect(posted).toEqual(['Bearer of-a-program', null, 'Bearer of-a-page', null])
    // Each has one socket for the look and one for requests.
    expect(opened).toEqual(['Bearer of-a-program', 'Bearer of-a-program', null, null, null, null])
    expect(told).toEqual(['look', 'look', 'look'])
    expect(texts.filter(text => text !== 'message')).toEqual(['Bearer of-a-page', 'Bearer of-a-page'])
    expect(texts.indexOf('Bearer of-a-page')).toBeLessThan(texts.lastIndexOf('message'))
  } finally { await server.stop(true) }
})
