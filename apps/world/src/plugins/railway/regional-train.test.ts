import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { COMMON, read, resolve } from '@shared/components'
import { regional } from './engine/random-run.ts'
import { kindOf, trainSettingsSchema } from '../../engines/rail/laws/model.ts'

/** What a shared component states of a train in one unit, and World's train in another. */
const PER: Readonly<Record<string, number>> = { t: 1_000, kg: 1, m: 1 }
test('the train of the scenes has the figures of the shared component that shows it', () => {
  const shared = read([COMMON]), own = read([COMMON, join(import.meta.dir, 'railway-library')])
  const shows = resolve(own, 'regional-train', 'described-by').value as string
  const of = (from: typeof shared, id: string, name: string): readonly [number, string | undefined] => { const { value, unit } = resolve(from, id, name) as { value: unknown; unit?: string }; expect({ name, value: typeof value }).toEqual({ name, value: 'number' }); return [value as number * (PER[unit ?? ''] ?? 1), PER[unit ?? ''] === undefined ? unit : undefined] }
  for (const name of ['length', 'power', 'pull', 'top-speed', 'turning-parts', 'standing-drag', 'rolling-drag', 'air-drag', 'service-brake', 'emergency-brake', 'brake-build-up', 'emergency-build-up'])
    expect({ name, is: of(own, 'regional-train', name) }).toEqual({ name, is: of(shared, shows, name) })
  // World weighs it with people in it: between empty and full.
  const [mass] = of(own, 'regional-train', 'mass')
  expect(mass).toBeWithin(of(shared, shows, 'mass')[0], of(shared, shows, 'full-mass')[0])
})
test('the train the engine\'s tests run is this one', () => {
  const own = read([COMMON, join(import.meta.dir, 'railway-library')]), names = Object.keys(trainSettingsSchema.shape).filter(name => !['direction', 'from', 'comes', 'driver', 'ready', 'timetable'].includes(name))
  const settings = trainSettingsSchema.parse({ ...Object.fromEntries(names.map(name => [name, resolve(own, 'regional-train', name).value])), direction: 'down', from: 'somewhere' })
  expect(kindOf(regional.id, regional.label, settings)).toEqual({ ...regional, shows: 'electric-regional-train' })
})
