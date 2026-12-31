import { expect, test } from 'bun:test'
import { fieldworkQueryIds } from './capabilities.ts'
import { fieldworkConfigSchema } from '../../engines/dispatch/laws/config-validation.ts'
import { config, configOf, engineScene } from './fixtures/engine-harness.ts'
import { engineSceneWith, lonLat, openScene, unitItem } from './fixtures/scene-harness.ts'
import type { Situation } from '../../engines/dispatch/laws/situation/schema.ts'

/** `placeSets`, a condition of the scene: the sets of the special places that Ride along shows in its 3D view. */

const sets = ['some-harbour/afloat', 'some-harbour/incident']
const parts = unitItem('g1', 'guard', lonLat(0))
const featuresOf = async (scene: typeof engineScene): Promise<Situation['features']> =>
  (await (await openScene({ scene })).query<Situation>(fieldworkQueryIds.situation, {})).features

test('a scene names the sets as a condition, and the desk that rides along reads them; without it nothing is said of them', async () => {
  const named = engineSceneWith(parts, { conditions: { ...engineScene.arranged.conditions, placeSets: sets } })
  expect(configOf(named).placeSets).toEqual(sets)
  expect((await featuresOf(named)).placeSets).toEqual(sets)
  expect('placeSets' in config).toBe(false)
  expect('placeSets' in await featuresOf(engineSceneWith(parts))).toBe(false)
})

test('a set is named by its place and its own name, and an empty list is refused', () => {
  const taken = (placeSets: unknown) => fieldworkConfigSchema.safeParse({ ...config, placeSets }).success
  expect(taken(sets)).toBe(true)
  for (const wrong of [[], ['afloat'], ['some-harbour/'], ['Some harbour/afloat'], ['some-harbour/afloat/more'], 'some-harbour/afloat', [3]]) expect(taken(wrong)).toBe(false)
})
