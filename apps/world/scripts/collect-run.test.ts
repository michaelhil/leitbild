// The file of a played session: whole, from one moment, under a code; and the refusals that keep it so.
import { describe, expect, test } from 'bun:test'
import { collectOptions, collectRun, type Read } from './collect-run.ts'

const who = { participant: 'P01', block: 2, order: 3 }, at = '2026-12-24T20:00:00.000Z'
const session = (paused = true, currentTime = '2026-09-03T18:45:00.000Z') => ({ id: 's1', snapshot: { seq: 9, clock: { paused, currentTime }, objects: [{ id: 'c-1' }] }, scene: { preparedId: 'fire-desk' } })

/** A session with so many samples, of which the first are gone when `from` is above 1. */
const played = (samples: number, from = 1, sessions = [session()]): Read => {
  let asked = 0
  return async path => {
    if (path === '') return sessions[Math.min(asked++, sessions.length - 1)]
    if (path === '/events') return { events: [{ seq: 1 }, { seq: 2 }], nextSeq: 2 }
    if (path === '/history') return { status: { sampleCount: samples }, series: samples === 0 ? [] : [{ id: 'heat' }] }
    const query = new URLSearchParams(path.split('?')[1]), before = Number(query.get('beforeSequence') ?? samples + 1), limit = Number(query.get('limit'))
    const first = Math.max(from, before - limit), page = Array.from({ length: Math.max(0, before - first) }, (_, i) => ({ sequence: before - 1 - i, value: 1 }))
    return { mode: 'raw', samples: page, hasMore: first > from, nextBeforeSequence: first > from ? first : null, retainedFromSequence: from }
  }
}

describe('what is collected', () => {
  test('every page of the recording, oldest first, with the events, the session and who sat there', async () => {
    const run = await collectRun(played(12_345), who, at)
    expect(run).toMatchObject({ format: 'collected-run/1', participant: 'P01', block: 2, order: 3, collectedAt: at, recordingLostItsBeginning: false })
    expect(run.recording.samples.map(sample => sample.sequence)).toEqual(Array.from({ length: 12_345 }, (_, i) => i + 1))
    expect(run.events).toHaveLength(2)
  })
  test('a recording that dropped its oldest samples is said to have', async () => {
    expect((await collectRun(played(9_000, 100), who, at)).recordingLostItsBeginning).toBe(true)
  })
  test('a session with nothing recorded gives a file without samples', async () => {
    expect((await collectRun(played(0), who, at)).recording.samples).toEqual([])
  })
})

describe('what is refused', () => {
  test('a session that plays, or goes on while it is read', async () => {
    await expect(collectRun(played(5, 1, [session(false)]), who, at)).rejects.toThrow('is playing')
    await expect(collectRun(played(5, 1, [session(), session(true, '2026-09-03T18:45:01.000Z')]), who, at)).rejects.toThrow('went on')
  })
  test('a recording that cannot be read', async () => {
    const read = played(5)
    await expect(collectRun(async path => path === '/history' ? { status: null, series: null } : await read(path), who, at)).rejects.toThrow('cannot be read')
  })
  test('a name in place of a code, a missing option, an unknown one and one said twice', () => {
    const words = ['--session', 'http://127.0.0.1:1/x/', '--participant', 'P01', '--block', '2', '--order', '3', '--out', 'a.json']
    expect(collectOptions(words)).toEqual({ session: 'http://127.0.0.1:1/x', participant: 'P01', block: 2, order: 3, out: 'a.json' })
    expect(() => collectOptions(words.map((word, i) => i === 3 ? 'Kari Nordmann' : word))).toThrow('never a name')
    expect(() => collectOptions(words.slice(0, 8))).toThrow('--out is missing')
    expect(() => collectOptions([...words, '--age', '40'])).toThrow()
    expect(() => collectOptions([...words, '--out', 'b.json'])).toThrow('twice')
  })
})
