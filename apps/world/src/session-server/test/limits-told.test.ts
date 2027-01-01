// No limit is hidden: each stands in the table that is told, with what it is for; and what whoever runs the server set holds, or the server does not start.

import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { FAULTS_TOLD, SENT_AGAIN } from '@leitbild/scenario'
import { SERVER_LIMITS, SESSION_LIMITS } from '../limits.ts'
import { LIMITS_TOLD, limitsSet, limitsTold } from '../limits-told.ts'
import { memoryOfThis } from '../unit.ts'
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
    for (const [wrong, why] of [['{"empty": 5}', '"empty" is no limit that is set here'], ['{"toString": 5}', 'no limit'], ['{"sessions": 0}', 'above 0'], ['{"sessions": "many"}', 'above 0'], ['[]', 'no table'], ['{"lines": 5', 'not JSON'],
      // All that is wrong is told at once, and what can be set.
      ['{"lnes": 5, "speed": -1}', '"lnes" is no limit that is set here. "speed" is -1, and a limit is a number above 0, or null where it is switched off. These are set here: sessions,'],
      ['{"requests in": null}', 'switch off "requests"'], ['{"sessions": 2.5}', 'counts whole ones'],
      // What would keep something from somebody who is not told why is not set.
      ['{"answerTakes": 300}', '240 is the most'], ['{"engineHas": 60}', 'has to be less than "answerTakes", which is 60'], ['{"engineHasToBegin": 90, "answerTakes": 80}', '"engineHasToBegin" is 90'], ['{"waitsForRoom": 60}', 'less than "answerTakes"'],
      ['{"engineHas": 2}', '6 is the least'], ['{"memory": 5}', 'none would start'],
      ...['answerTakes', 'engineHas', 'engineHasToBegin', 'waitsForRoom', 'enginesRequest'].map(name => [`{"${name}": null}`, `"${name}" is not switched off: `])] as const) {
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

test('the seven that stop something are set there, and the memory only as high as the system leaves the program', async () => {
  const place = await temporary(), say = (set: object): Promise<unknown> => place.write('limits.json', JSON.stringify(set)), set = (unitHas?: number) => limitsSet(place.folder, SERVER_LIMITS, SESSION_LIMITS, unitHas)
  try {
    const seven = { memory: 900e6, engineHasToBegin: 100, engineHas: 50, answerTakes: 120, waitsForRoom: 5, enginesRequest: 500, listed: 20 }
    await say(seven)
    expect((await set()).limits).toEqual({ ...SERVER_LIMITS, ...seven })
    // What an engine works out of its files ends before its step does.
    await say({ engineHas: 6 })
    expect((await set()).limits.filesHave).toBeCloseTo(4.8)
    const unit = 1536 * 1024 * 1024
    await say({ memory: 1_500e6 })
    expect((await set(unit)).limits.memory).toBe(1_500e6)
    for (const memory of [1_550e6, null]) {
      await say({ memory })
      await expect(set(unit)).rejects.toThrow('1500612736 is the most here: the system ends the program at 1610612736')
      expect((await set()).limits.memory).toBe(memory ?? Infinity)
    }
    // What the program has by itself keeps no server from starting, however little the system leaves it.
    await say({ listed: null })
    expect((await set(1_000e6)).limits.listed).toBe(Infinity)
  } finally { await place.clean() }
})

test('how much memory the system leaves this program is read where it says so, and else nothing holds it', async () => {
  const place = await temporary()
  try {
    expect(await memoryOfThis(place.folder)).toBe(Infinity)
    await place.write('proc/self/cgroup', '0::/system.slice/one.service\n')
    expect(await memoryOfThis(place.folder)).toBe(Infinity)
    await place.write('sys/fs/cgroup/system.slice/one.service/memory.max', '1610612736\n')
    expect(await memoryOfThis(place.folder)).toBe(1_610_612_736)
    await place.write('sys/fs/cgroup/system.slice/one.service/memory.max', 'max\n')
    expect(await memoryOfThis(place.folder)).toBe(Infinity)
  } finally { await place.clean() }
})
