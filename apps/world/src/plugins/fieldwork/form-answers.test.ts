// The dispatch plugin judges a unit whole by the words every unit type states and the one table of its capabilities
// (unit-capabilities.ts), with its settings in force: its own over its library type's values. One refusal each, said as
// a sentence at the unit.
import { describe, expect, test } from 'bun:test'
import { declOf, faults, type Kept, type Settings } from '@shared/components'
import type { z } from 'zod'
import { worldForm } from '../../scenes/definitions.ts'
import { unitTypeSchema } from '../../engines/dispatch/laws/config-schema.ts'
import { compiledScene, engineSceneWith, lonLat, unitItem } from './fixtures/scene-harness.ts'

/** What saving a scene finds wrong with one unit of a component that sets these words. */
const judged = (set: Settings, is = 'dispatch-unit'): ReadonlyArray<readonly [string, string]> =>
  faults({ format: 'scene/1', id: 'one-unit', label: 'One unit', parts: { 'unit-x': { is, at: { lon: 11.4, lat: 59.1 }, set } } }, worldForm.answers)
    .filter(found => found.where === 'parts.unit-x').map(found => [found.code, found.text] as const)
const refused = (text: string): ReadonlyArray<readonly [string, string]> => [['not-allowed', `parts.unit-x: ${text}`]]

/** A library type that states how it moves (its mode and its speed factor) and how much it carries, and leaves to the
 *  scene how soon it turns out and what it carries: found by its values in force, never by its name. */
const leavesTheRest = (): string => {
  const found = [...worldForm.library.comps.keys()].find(is => {
    const { set } = worldForm.answers.values!(is)
    return ['mobility-mode', 'speed-factor', 'carry-capacity'].every(word => word in set) && ['mobilize-time', 'carry-classes'].every(word => !(word in set))
  })
  if (found === undefined) throw new Error('No library type states mobility-mode, speed-factor and carry-capacity and leaves mobilize-time and carry-classes to the scene')
  return found
}

/** What every unit type states, which the dispatch library's base gives no value for. */
const stated = { icon: 'circle', tags: [], public: false } as const
const moves = { ...stated, 'mobility-mode': 'direct', speed: 10, 'mobilize-time': 0 } as const
const receives = { ...stated, accepts: ['load'], slots: 1, 'handover-time': 0, accepting: true } as const

/** Whether a word of a unit type holds a number, however it is wrapped (optional, with a default). */
const holdsNumber = (schema: z.ZodType): boolean => {
  let def = schema._zod.def as { readonly type: string; readonly innerType?: z.ZodType }
  while (def.innerType !== undefined && (def.type === 'optional' || def.type === 'default')) def = def.innerType._zod.def as typeof def
  return def.type === 'number'
}

test('every number of a unit type is declared in the library with its unit, and no word names its unit', () => {
  const library = worldForm.library, base = library.comps.get('dispatch-unit')!, words = Object.entries(unitTypeSchema.shape)
  const numbers = words.filter(([, schema]) => holdsNumber(schema as z.ZodType)).map(([word]) => word)
  expect(numbers).toContain('speed')
  for (const word of numbers) expect([word, declOf(library, base, word)?.unit]).toEqual([word, expect.any(String)])
  expect(words.map(([word]) => word).filter(word => /(?:[a-z](?:S|M|Mps)|-(?:s|m|mps))$/.test(word))).toEqual([])
})

describe('a unit is whole', () => {
  test('a unit that states what it moves by, serves, carries and receives with, all of each, is whole', () => {
    expect(judged({ ...moves, provides: ['help'], 'on-scene-time': 60, 'carry-capacity': 1, 'carry-classes': ['load'] })).toEqual([])
    expect(judged(receives)).toEqual([])
  })

  test('its library type states what it does not: a unit of a type that leaves the rest to the scene, which says how fast it turns out and what it carries, is whole', () => {
    expect(judged({ 'mobilize-time': 3, provides: ['care'], 'on-scene-time': 180, 'carry-classes': ['acute'] }, leavesTheRest())).toEqual([])
  })
})

describe('the dispatch plugin refuses', () => {
  test('a unit that says neither itself nor by its kept type what its tags are, or whether every side sees it, naming the unit and the words', async () => {
    const { public: _public, tags: _tags, ...unsaid } = moves
    const why = async (is: string, set: Settings, types: Readonly<Record<string, Kept>> = {}): Promise<string> =>
      await compiledScene(engineSceneWith(unitItem('unit-x', is, lonLat(0), set), { types })).then(() => 'compiled', (error: Error) => error.message)
    expect(await why('dispatch-unit', unsaid)).toBe('parts.unit-x: it needs tags, public')
    expect(await why('own-mover', {}, { 'own-mover': { is: 'dispatch-unit', set: { ...unsaid, tags: [] } } })).toBe('parts.unit-x: it needs public')
    expect(await why('dispatch-unit', { ...unsaid, tags: [], public: false })).toBe('compiled')
  })

  test('a capability stated in part', () => {
    expect(judged({ ...stated, 'mobility-mode': 'direct', speed: 10 })).toEqual(refused('it states mobility-mode, speed of its mobility but not mobilize-time'))
    // Its library type states how it moves and how much it carries; the scene says the rest.
    expect(judged({}, leavesTheRest())).toEqual(refused('it states mobility-mode, speed-factor of its mobility but not mobilize-time; it states carry-capacity of its carry but not carry-classes'))
  })

  test('a site that moves', () => expect(judged({ ...receives, ...moves })).toEqual(refused('it receives load, so it cannot move')))

  test('a site that takes damage', () => expect(judged({ ...receives, 'step-fire-time': 10 })).toEqual(refused('it receives load, so it cannot take damage')))

  test('a unit every side sees that senses', () => {
    expect(judged({ ...stated, public: true, 'detect-range': 100, 'identify-range': 50 })).toEqual(refused('it is seen by every side, so it cannot have sensor'))
  })

  test('a sensor that identifies further than it detects', () => {
    expect(judged({ ...stated, 'detect-range': 100, 'identify-range': 200 })).toEqual(refused('it identifies at 200 m but detects only at 100 m'))
  })

  test('a unit that does not move and is no site', () => {
    expect(judged({ ...stated, provides: ['help'], 'on-scene-time': 10 })).toEqual(refused('it does not move, so it is a site: give it accepts, slots, handover-time and accepting to take deliveries, or a mobility-mode to make it a unit; a place where units only wait (a station) is public and states nothing more'))
  })

  test('a standing order without what it acts through', () => {
    expect(judged({ ...moves, 'withdraw-when-damaged': true })).toEqual(refused('it has withdraw-when-damaged, which needs durability'))
  })

  test('a weapon without rules of engagement', () => {
    expect(judged({ ...moves, 'weapon-range': 100, 'fire-rate': 1, targets: ['target'] })).toEqual(refused('it can fire, so it needs rules-of-engagement: hold, return-fire or free'))
  })
})
