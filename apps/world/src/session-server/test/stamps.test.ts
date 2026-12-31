// The server writes beside each line when that was in real time, and the session says under which release it was.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Done, Line, Seen } from '@leitbild/scenario'
import { recordedInWords } from '../../views/visuals.ts'
import { stampsOf } from '../release.ts'
import { type Running, one, start, temporary } from './room.ts'

let running: Running | undefined, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary() })
afterEach(async () => { await running?.close(); running = undefined; await place.clean() })

const under = async (release: string | undefined): Promise<void> => { await running?.close(); running = await start(place.folder, {}, undefined, false, undefined, undefined, undefined, release) }
const sent = async (message: object): Promise<Done> => {
  const answer = await running!.send(one, message as never)
  expect(answer).toMatchObject({ done: true })
  return answer as Done
}
const set = (session: string, bright: number): Promise<Done> => sent({ do: 'request', session, from: '/desk', component: '/lamp', action: 'set', with: { parameters: { bright } } })
const begin = async (): Promise<string> => { const session = (await sent({ do: 'start', scenario: 'try/room' })).session!; await sent({ do: 'request', session, component: '/desk', action: 'take' }); return session }
const told = async (session: string): Promise<{ readonly lines: readonly Line[]; readonly releases: NonNullable<Seen['session']>['releases'] }> => {
  const { seen, written } = await sent({ do: 'look', session, from: '/desk', component: '/', since: 0 })
  return { lines: written!, releases: (seen as Seen).session!.releases }
}

test('a session that goes on after a release says from which line on it is under the new one', async () => {
  const before = Date.now()
  await under('first')
  const session = await begin(), { n } = await set(session, 50)
  await under('second')
  const next = (await set(session, 60)).n!, { lines, releases } = await told(session)
  expect(releases).toEqual([{ 'first line': 1, release: 'first' }, { 'first line': n! + 1, release: 'second' }])
  for (const line of lines) expect(Date.parse(line['written at']!)).toBeWithin(before - 1_000, Date.now() + 1)
  const [old, late] = [n!, next].map(number => recordedInWords(lines.find(line => line.n === number)!, releases))
  expect([old, late]).toEqual([expect.stringMatching(/^\d+ \w{3} \d{4} [\d:]{8} UTC, release first$/), expect.stringMatching(/ UTC, release second$/)])
})
test('the release is the one that the deployment wrote; where there is none, or no name in it, it is not known', async () => {
  const words: string[] = [], tell = (said: string): void => void words.push(said), file = join(place.folder, 'DEPLOYMENT.json'), now = (): number => Date.UTC(2026, 11, 31, 9, 12, 5, 999)
  const none = await stampsOf(file, tell, now)
  expect([none.now(), 'release' in none, words]).toEqual(['2026-12-31T09:12:05Z', false, []])
  await Bun.write(file, JSON.stringify({ releaseId: '20261231T091205Z-abc', dirty: false }))
  expect((await stampsOf(file, tell, now)).release).toBe('20261231T091205Z-abc')
  for (const wrong of ['{', '{}']) { await Bun.write(file, wrong); expect('release' in await stampsOf(file, tell, now)).toBe(false) }
  expect(words.filter(said => said.includes('names no release'))).toHaveLength(2)
})
