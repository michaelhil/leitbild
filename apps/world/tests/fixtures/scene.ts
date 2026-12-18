import { SCENE, written, type Scene } from '@shared/components'
import { join } from 'node:path'
import { z } from 'zod'
import type { ScenarioDefinition } from '../../src/core/scenarios/definition.ts'
import { formGiven } from '../../src/core/scenes/components.ts'
import type { Texts } from '../../src/core/scenes/form.ts'
import { compileScene } from '../../src/core/scenes/compile.ts'
import { arrangementOf, storedSceneSchema, type StoredScene } from '../../src/core/scenes/stored.ts'
import type { WorldPack } from '../../src/core/packs/protocol.ts'
import { createDirectRoutingAdapter } from '../../src/routing/direct-adapter.ts'
import { builtinScene, discoverScenes } from '../../src/scenarios/definitions.ts'
import { testPacks } from './test-packs.ts'

const own = discoverScenes(join(import.meta.dir, 'scenes'))
/** One scene by its id, a copy of its own: of the tests' (scenes/*.scene.json), read and written as the shipped ones are, or one that World ships. */
export const testScene = (id: string): StoredScene => {
  const found = own.find(scene => scene.arranged.id === id)
  return found === undefined ? builtinScene(id) : structuredClone(found)
}

/** Why World refuses this scene, read and compiled on its own way in, naming where; undefined when it begins. */
export const refusalOf = async (scene: unknown, packs: ReadonlyArray<WorldPack>): Promise<string | undefined> => {
  const said = (issues: ReadonlyArray<{ readonly path: ReadonlyArray<PropertyKey>; readonly message: string }>) => issues.map(({ path, message }) => [...(path.length > 0 ? [path.map(String).join('.')] : []), message].join(': ')).join('; ')
  const read = storedSceneSchema.safeParse(scene)
  if (!read.success) return said(read.error.issues)
  try { await compileScene(read.data, packs, { routing: createDirectRoutingAdapter() }); return undefined }
  catch (error) { return error instanceof z.ZodError ? said(error.issues) : (error as Error).message }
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
