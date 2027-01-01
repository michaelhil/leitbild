// No limit is hidden: each stands in the table that is told, with what it is for; and what whoever runs the server set holds, or the server does not start.

import { expect, test } from 'bun:test'
import { FAULTS_TOLD, SENT_AGAIN } from '@leitbild/scenario'
import { SERVER_LIMITS, SESSION_LIMITS } from '../limits.ts'
import { LIMITS_TOLD, limitsSet, limitsTold } from '../limits-told.ts'
import { temporary } from './room.ts'

test('every limit there is stands in the table, and nothing else does', () => {
  const told = limitsTold(SERVER_LIMITS, SESSION_LIMITS) as unknown as readonly { readonly name: string; readonly is: number | 'off'; readonly means: string }[]
  // What single scenarios were measured to take is no one number: `memory` is the limit they are held against.
  const { startCounts: _counts, measured: _measured, together: _together, ...server } = SERVER_LIMITS
  const all = { ...server, ...SESSION_LIMITS, 'faults told': FAULTS_TOLD.faults, 'signs told': FAULTS_TOLD.signs, 'sent again': SENT_AGAIN.least }
  expect(Object.fromEntries(told.map(({ name, is }) => [name, is]))).toEqual(all)
  expect(Object.keys(LIMITS_TOLD).sort()).toEqual(Object.keys(all).sort())
  for (const { means } of told) expect(means).toMatch(/^[A-Z].*\.$/)
})

test('what is set in limits.json holds, and null switches a limit off', async () => {
  const place = await temporary(), say = (text: string): Promise<unknown> => place.write('limits.json', text), set = () => limitsSet(place.folder, SERVER_LIMITS)
  try {
    expect(await set()).toEqual(SERVER_LIMITS)
    await say('{"restsFor": 60, "binsFor": null, "diskFree": null}')
    expect(await set()).toEqual({ ...SERVER_LIMITS, restsFor: 60, binsFor: Infinity, diskFree: 0 })
    for (const [wrong, why] of [['{"memory": 5}', '"memory" is no limit that is set here'], ['{"toString": 5}', 'no limit'], ['{"sessions": 0}', 'above 0'], ['{"sessions": "many"}', 'above 0'], ['[]', 'no table']] as const) {
      await say(wrong)
      expect(set()).rejects.toThrow(why)
    }
  } finally { await place.clean() }
})
