import { SCENE, written, type Scene } from '@shared/components'
import { join } from 'node:path'
import type { ScenarioDefinition } from '../../src/core/scenarios/definition.ts'
import { formGiven } from '../../src/core/scenes/components.ts'
import type { Texts } from '../../src/core/scenes/form.ts'
import { arrangementOf, type StoredScene } from '../../src/core/scenes/stored.ts'
import { builtinScene, discoverScenes } from '../../src/scenarios/definitions.ts'
import { testPacks } from './test-packs.ts'

const own = discoverScenes(join(import.meta.dir, 'scenes'))
/** One scene by its id, a copy of its own: of the tests' (scenes/*.scene.json), read and written as the shipped ones are, or one that World ships. */
export const testScene = (id: string): StoredScene => {
  const found = own.find(scene => scene.arranged.id === id)
  return found === undefined ? builtinScene(id) : structuredClone(found)
}

/** A scene in the words the doors that do not take a scene yet read (a registry's create, arrange and preview, the API): goes
 *  with them (FORM-NATIVE plan 1, step 5). */
export const sourceOf = (scene: StoredScene): ScenarioDefinition => arrangementOf(scene, formGiven(testPacks))

/**
 * A scene as a test writes it, as a Workspace stores it: what the test says of it, and, where it does not care, a label,
 * a beginning and a first look at the map. A changed one is a copy with other words; it needs no helper.
 */
export const sceneOf = ({ conditions, ...arranged }: Pick<Scene, 'id' | 'parts'> & Partial<Scene>, texts: Texts = {}): StoredScene => written({
  format: SCENE, label: arranged.id, conditions: { date: '2026-01-01T08:00:00.000Z', ...conditions }, opens: { lon: 10.75, lat: 59.93, zoom: 12 }, ...arranged,
}, texts)
