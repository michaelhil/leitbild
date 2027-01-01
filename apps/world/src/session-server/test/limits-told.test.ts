// No limit is hidden: each stands in the table that is told, with what it is for; and what whoever runs the server set holds, or the server does not start.

import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { FAULTS_TOLD, SENT_AGAIN } from '@leitbild/scenario'
import { SERVER_LIMITS, SESSION_LIMITS } from '../limits.ts'
import { LIMITS_TOLD, limitsSet, limitsTold } from '../limits-told.ts'
import { temporary } from './room.ts'

test('every limit there is stands in the table, and nothing else does', () => {
  const told = limitsTold(SERVER_LIMITS, SESSION_LIMITS)
  // What single scenarios were measured to take is no one number: `memory` is the limit they are held against.
  const { startCounts: _counts, measured: _measured, together: _together, ...server } = SERVER_LIMITS
  const all = { ...server, ...SESSION_LIMITS, 'faults told': FAULTS_TOLD.faults, 'signs told': FAULTS_TOLD.signs, 'sent again': SENT_AGAIN.least }
  expect(Object.fromEntries(told.map(({ name, is }) => [name, is]))).toEqual(all)
  expect(Object.keys(LIMITS_TOLD).sort()).toEqual(Object.keys(all).sort())
  for (const { means } of told) expect(means).toMatch(/^[A-Z].*\.$/)
})

test('what is set in limits.json holds, and null switches a limit off', async () => {
  const place = await temporary(), say = (text: string): Promise<unknown> => place.write('limits.json', text), set = () => limitsSet(place.folder, SERVER_LIMITS, SESSION_LIMITS)
  try {
    expect(await set()).toEqual({ limits: SERVER_LIMITS, sessionLimits: SESSION_LIMITS })
    await say('{"restsFor": 60, "binsFor": null, "diskFree": null}')
    expect(await set()).toEqual({ limits: { ...SERVER_LIMITS, restsFor: 60, binsFor: Infinity, diskFree: 0 }, sessionLimits: SESSION_LIMITS })
    for (const [wrong, why] of [['{"memory": 5}', '"memory" is no limit that is set here'], ['{"toString": 5}', 'no limit'], ['{"sessions": 0}', 'above 0'], ['{"sessions": "many"}', 'above 0'], ['[]', 'no table'], ['{"lines": 5', 'not JSON'],
      // All that is wrong is told at once, and what can be set.
      ['{"lnes": 5, "speed": -1}', '"lnes" is no limit that is set here. "speed" is -1, and a limit is a number above 0, or null where it is switched off. These are set here: sessions,'],
      ['{"requests in": null}', 'switch off "requests"']] as const) {
      await say(wrong)
      await expect(set()).rejects.toThrow(why)
    }
  } finally { await place.clean() }
})

test('the limits of a session are set there too, one that is switched off is told so, and what may be written has to be read again', async () => {
  const place = await temporary(), say = (set: object): Promise<unknown> => place.write('limits.json', JSON.stringify(set)), set = () => limitsSet(place.folder, SERVER_LIMITS, SESSION_LIMITS)
  const check = async (): Promise<readonly [code: number, said: string]> => {
    const ran = Bun.spawn([process.execPath, '--no-env-file', join(import.meta.dir, '../check-limits.ts'), place.folder], { stdout: 'pipe', stderr: 'pipe' }), said = await new Response(ran.stdout).text() + await new Response(ran.stderr).text()
    return [await ran.exited, said]
  }
  try {
    await say({ components: 500, requests: null, 'requests in': 20 })
    const { requests: _off, ...rest } = SESSION_LIMITS, held = await set()
    expect(held.sessionLimits).toEqual({ ...rest, components: 500, 'requests in': 20 })
    expect(limitsTold(held.limits, held.sessionLimits).filter(({ name }) => ['components', 'requests'].includes(name)).map(({ is }) => is)).toEqual([500, 'off'])
    expect(await check()).toEqual([0, 'components: 500, and 20000 in the program\nrequests: off, and 100 in the program\nrequests in: 20, and 10 in the program\n'])
    // As the program has them they go together.
    await say({})
    await set()
    for (const [wrong, why] of [[{ lines: 100_000 }, 'grow to 55000000 bytes'], [{ linesBytes: 20_000_000 }, 'Set "fileBytes" to 50000000 at least'], [{ fileBytes: 1_000_000 }, '"fileBytes" (1000000)'], [{ lines: null }, 'without end']] as const) {
      await say(wrong)
      await expect(set()).rejects.toThrow(why)
    }
    expect(await check()).toEqual([1, expect.stringContaining('"lines" (switched off)')])
    await say({ lines: 100_000, fileBytes: 55_000_000 })
    expect((await set()).sessionLimits.lines).toBe(100_000)
    await say({ lines: null, fileBytes: null })
    expect((await set()).sessionLimits.lines).toBeUndefined()
  } finally { await place.clean() }
})
