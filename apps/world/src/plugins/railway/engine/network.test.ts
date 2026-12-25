import { expect, test } from 'bun:test'
import type { Line, Track } from '../line/schema.ts'
import { createNetwork } from './network.ts'

const track = (id: string, lengthM: number): Track => ({ id, km: 0, lengthM, shape: [[10, 60, 0], [10.01, 60, lengthM]], speeds: [[0, 80]] })
/** Tracks one after the other, a section each, with signals where they are asked for. */
const chain = (tracks: ReadonlyArray<Track>, signals: Line['signals'], ring = false): Line => ({
  id: 'made-up', label: 'Made up', about: 'Made up.', attribution: 'None.', stations: [{ id: 'a', label: 'A', km: 0 }, { id: 'b', label: 'B', km: 1 }], tracks: [...tracks], points: [], crossings: [], signals,
  joints: tracks.flatMap((t, k) => k + 1 < tracks.length ? [{ from: t.id, to: tracks[k + 1]!.id }] : ring ? [{ from: t.id, to: tracks[0]!.id }] : []),
  sections: tracks.map(t => ({ id: `on-${t.id}`, label: t.id, kind: 'line' as const, parts: [{ track: t.id, from: 0, to: t.lengthM }] })),
})
const signal = (id: string, kind: 'entry' | 'exit' | 'end', on: string, at: number): Line['signals'][number] => ({ id, label: id, station: 'a', kind, direction: 'down', track: on, at })

test('a line may have as many tracks as it likes one after the other', () => {
  const many = Array.from({ length: 200 }, (_, k) => track(`t${k}`, 100)), net = createNetwork(chain(many, [signal('in', 'entry', 't0', 50), signal('last', 'end', 't199', 60)]))
  expect(net.routes.length).toBe(1); expect(net.routes[0]!.stretches.length).toBe(200); expect(net.routes[0]!.lengthM).toBeCloseTo(19_910, 3)
})
test('a line that runs in a ring with nothing to end a way on it is refused, not walked for ever', () => {
  expect(() => createNetwork(chain([track('one', 1_000), track('two', 1_000)], [signal('only', 'exit', 'one', 900)], true))).toThrow('comes back to track one and never ends')
})
test('an entry signal has its safety stretch before the points, or on a line without points before the end', () => {
  const short = [track('one', 1_000)]
  expect(() => createNetwork(chain(short, [signal('in', 'entry', 'one', 800), signal('last', 'end', 'one', 990)]))).toThrow('stand in one section')
  const two = [track('one', 1_000), track('two', 100)]
  expect(() => createNetwork(chain(two, [signal('in', 'entry', 'one', 900), signal('last', 'end', 'two', 90)]))).toThrow('200 m from its points')
  expect(createNetwork(chain(two, [signal('in', 'entry', 'one', 850), signal('last', 'end', 'two', 90)])).routes.length).toBe(1)
})
