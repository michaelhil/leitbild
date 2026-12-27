// The way out over the net, with an answer in place of the net and an hour that the test moves.
import { expect, test } from 'bun:test'
import type { PublicHttpResult } from '../../../plugins/situation-monitor/ingestion/public-http.ts'
import { overTheNet } from '../outside.ts'

type Sent = { readonly address: string; readonly at: number; readonly etag?: string | undefined; readonly run: number }
const net = (...answers: (Partial<PublicHttpResult> | Error)[]) => {
  const sent: Sent[] = [], hour = { now: 1_000_000 }, waits: { readonly until: number; readonly goes: () => void }[] = []
  let run = 0
  const outside = overTheNet(async (address, options) => {
    run += 1
    sent.push({ address, at: hour.now, etag: options?.etag, run })
    const answer = answers.shift() ?? {}
    await wait(2_500)
    run -= 1
    if (answer instanceof Error) throw answer
    return { status: 200, text: 'one', headers: {}, ...answer }
  }, () => hour.now, wait)
  /** The hour goes on to whoever waits for the shortest time, once all that can be done now is done. */
  async function wait(ms: number): Promise<void> {
    const until = hour.now + ms
    await new Promise<void>(goes => {
      waits.push({ until, goes })
      setTimeout(() => {
        const [next] = waits.sort((a, b) => a.until - b.until).splice(0, 1)
        hour.now = Math.max(hour.now, next!.until), next!.goes()
      }, 1)
    })
  }
  return { outside, sent, hour }
}

test('two that read one address get one answer, and it is asked again only after its least time', async () => {
  const { outside, sent, hour } = net({}, { text: 'two' }), [a, b] = await Promise.all([outside.read('https://example.org/a', 60), outside.read('https://example.org/a', 60)])
  expect(a).toEqual(b); expect(a).toMatchObject({ at: 1_002_500, 'not before': 1_062_500, text: 'one' })
  hour.now += 59_000; expect(await outside.read('https://example.org/a', 60)).toMatchObject({ at: 1_002_500 })
  hour.now += 1_000; expect(await outside.read('https://example.org/a', 60)).toMatchObject({ text: 'two' })
  expect(sent).toHaveLength(2)
})

test('what its source says of when to come again holds; an unchanged answer gives the text there was', async () => {
  const { outside, sent, hour } = net({ headers: { etag: 'e1', 'cache-control': 'max-age=600' } }, { status: 304, text: '' })
  expect(await outside.read('https://example.org/a', 60)).toMatchObject({ 'not before': 1_602_500 })
  hour.now = 1_602_500
  expect(await outside.read('https://example.org/a', 60)).toMatchObject({ at: 1_605_000, text: 'one' }); expect(sent[1]).toMatchObject({ etag: 'e1' })
})

test('a source that fails is told with the reason, and left alone for longer each time', async () => {
  const { outside, hour } = net(new Error('no way'), { status: 503, headers: { 'retry-after': '7200' } }, { headers: { 'cache-control': 'no-store' } })
  const first = await outside.read('https://example.org/a', 10); expect(first).toEqual(expect.objectContaining({ why: 'no way', 'not before': 1_062_500 }))
  hour.now = 1_062_500
  const second = await outside.read('https://example.org/a', 10); expect(second).toMatchObject({ why: expect.stringContaining('503'), 'not before': 1_065_000 + 7_200_000 })
  hour.now = second['not before']; expect(await outside.read('https://example.org/a', 10)).toMatchObject({ why: expect.stringContaining('does not allow') })
})

test('one server outside is asked once a second, and at most four at once in all', async () => {
  const { outside, sent } = net()
  await Promise.all([1, 2, 3, 4, 5, 6].map(i => outside.read(`https://example.org/${i}`, 60)))
  expect(sent.slice(1).every(({ at }, i) => at - sent[i]!.at >= 1_000)).toBe(true); expect(sent).toHaveLength(6)
  const others = net()
  await Promise.all([1, 2, 3, 4, 5, 6].map(i => others.outside.read(`https://${i}.example.org/`, 60)))
  expect(Math.max(...others.sent.map(one => one.run))).toBe(4); expect(others.sent).toHaveLength(6)
})

test('an address that is not public is refused before anything is sent', async () => {
  expect(await overTheNet().read('https://127.0.0.1/', 60)).toMatchObject({ why: expect.stringContaining('not a public') })
})
