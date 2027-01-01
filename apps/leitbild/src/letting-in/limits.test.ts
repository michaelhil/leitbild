// The Host tells its own limits, in the form in which the server of the sessions tells its own: all of them, to anybody.
import { expect, test } from 'bun:test'
import type { ListedLimit } from '@leitbild/scenario'
import { HOST_LIMITS, LIMITS } from './limits.ts'
import { makeKeys } from './make-keys.ts'
import { PASSES } from './pass-on.ts'
import { switchOn } from './switched-on.ts'

const NAMES = ['name', 'is', 'in', 'means', 'changed by']

test('each limit says its name, a number with its unit, what it is for, and who can change it', () => {
  const names = HOST_LIMITS.map(({ name }) => name)
  expect(names).toEqual(expect.arrayContaining(Object.keys(PASSES)))
  expect(new Set(names).size).toBe(names.length)
  for (const limit of HOST_LIMITS) {
    expect(Object.keys(limit)).toEqual(NAMES)
    expect(limit.is).toBeGreaterThan(0)
    expect(limit.means).toMatch(/^How .+\.$/)
  }
  const is = Object.fromEntries(HOST_LIMITS.map(each => [each.name, [each.is, each.in]]))
  expect(is).toMatchObject({ sockets: [PASSES.sockets, 'each'], bytesInLine: [PASSES.bytesInLine, 'bytes'], provesIn: [30, 'seconds'], answerTakes: [60, 'seconds'], proofHolds: [60, 'seconds'], heldProofHolds: [24 * 3600, 'seconds'], heldProofComesBack: [30 * 24 * 3600, 'seconds'] })
})

test('anybody reads them, let in or not, and with nothing but a read', async () => {
  const { signing } = await makeKeys(), on = await switchOn({ signing, sessions: 'http://127.0.0.1:1' })
  const ask = async (method: string): Promise<Response> => (await on.answers(new Request(`http://127.0.0.1${LIMITS}`, { method }), undefined as never))!
  expect(on.has(LIMITS)).toBe(true)
  const back = await ask('GET'), told = await back.json() as readonly ListedLimit[]
  expect([back.status, told]).toEqual([200, HOST_LIMITS as ListedLimit[]])
  expect((await ask('POST')).status).toBe(405)
})
