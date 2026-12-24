import { expect, test } from 'bun:test'
import type { IsoTimestamp, OperationalObject } from '../../core/model/index.ts'
import { publishedLines } from './line/published.ts'
import { createRailwaySceneSupport } from './scene.ts'

const railwaySceneSupport = createRailwaySceneSupport(publishedLines)

const NUMBERS = { length: 105.5, mass: 230, 'turning-parts': 1.05, power: 4_500, pull: 240, 'top-speed': 200, 'standing-drag': 1.5, 'rolling-drag': 0.013, 'air-drag': 0.00039, 'service-brake': 0.9, 'emergency-brake': 1.25, 'brake-build-up': 4.8, 'emergency-build-up': 2.8 }
/** Makes the things of a scene as World does and has them judged; the answer is why not, or nothing. */
const judged = async (trains: Readonly<Record<string, object>>): Promise<string | undefined> => {
  const objects: OperationalObject[] = [], things = [{ id: 'line', as: 'railway-line', inForce: { line: 'sarpsborg-halden' } }, ...Object.entries(trains).map(([id, set]) => ({ id, as: 'train', inForce: { ...NUMBERS, direction: 'down', ...set } }))]
  try {
    for (const thing of things) objects.push(...(await railwaySceneSupport.make!({ ...thing, is: thing.as, set: {} } as never, { at: '2026-12-24T10:00:00.000Z' as IsoTimestamp, objects } as never)).objects ?? [])
    railwaySceneSupport.validateInitialObjects!(objects, {} as never, '2026-12-24T10:00:00.000Z' as never, [])
    return undefined
  } catch (error) { return (error as Error).message }
}
const past = (station: string, more: object = {}) => ({ 'on-the-way': { past: station }, ...more })

test('trains on their way and trains that stand can begin together', async () => {
  expect(await judged({ a: past('skjeberg'), b: past('berg'), c: { direction: 'up', from: 'halden-2', ready: [0, 60] } })).toBeUndefined()
})
test('a train on its way takes no wish that belongs to a standing one, and the line holds one between two stations', async () => {
  expect(await judged({ a: past('skjeberg', { ready: [0, 60] }) })).toContain('leave comes and ready out')
  expect(await judged({ a: past('skjeberg', { comes: 30 }) })).toContain('leave comes and ready out')
  expect(await judged({ a: past('skjeberg', { driver: 'hand' }) })).toContain('leave driver automatic')
  expect(await judged({ a: past('skjeberg'), b: past('ingedal', { direction: 'up' }) })).toContain('between two stations there is room for one')
  expect(await judged({ a: { from: 'skjeberg-1' }, b: { from: 'skjeberg-1' } })).toContain('begin on the same track')
})
