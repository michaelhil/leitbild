import { SCENE, written, type Scene, type Thing } from '@shared/components'
import { join } from 'node:path'
import { z } from 'zod'
import type { ScenarioDefinition } from '../../src/core/scenarios/definition.ts'
import { formGiven } from '../../src/core/scenes/components.ts'
import type { Texts } from '../../src/core/scenes/form.ts'
import { compileScene, sceneCast } from '../../src/core/scenes/compile.ts'
import { arrangementOf, storedSceneSchema, type StoredScene } from '../../src/core/scenes/stored.ts'
import type { WorldPack } from '../../src/core/packs/protocol.ts'
import { physicalLayoutPackId } from '../../src/packs/physical-layout/model.ts'
import { createDirectRoutingAdapter } from '../../src/routing/direct-adapter.ts'
import { discoverScenes, worldForm } from '../../src/scenarios/definitions.ts'
import { testPacks } from './test-packs.ts'

const own = discoverScenes(join(import.meta.dir, 'scenes'))
/** One of the tests' own scenes (scenes/*.scene.json) by its id, a copy of its own, read and written as the shipped ones
 *  are. A scene World ships is builtinScene's. */
export const testScene = (id: string): StoredScene => {
  const found = own.find(scene => scene.arranged.id === id)
  if (found === undefined) throw new Error(`no test scene ${id}`)
  return structuredClone(found)
}

/** A scene with other words in its arrangement, its texts, or both. Not read again: a test may give it a word a door
 *  refuses (compileScene, or the reader through refusalOf) and ask that door. */
export const sceneWith = ({ arranged, told }: StoredScene, changed: Partial<StoredScene['arranged']>, texts: Partial<StoredScene['told']> = {}): StoredScene =>
  ({ arranged: { ...arranged, ...changed }, told: { ...told, ...texts } })

/** The drawings of a scene World ships, each by its own name and the component it is: the things the physical-layout
 *  plugin plays, those that stand in their plant and those that join things. */
export const drawingsOf = ({ arranged }: StoredScene): ReadonlyArray<{ readonly id: string; readonly is: string }> =>
  sceneCast(arranged, worldForm).things.flatMap(({ pack, thing }) => pack.descriptor.id === physicalLayoutPackId ? [{ id: thing.id, is: thing.is }] : [])

/** A four-loop plant at full power, with the drawings that stand in it, each by its name and label. */
export const plantAt = (label: string, lon: number, lat: number, drawings: Readonly<Record<string, string>> = {}): Thing => ({
  is: 'pwr', label, at: { lon, lat }, set: { start: 'pwr.full-power' },
  ...(Object.keys(drawings).length > 0 && { parts: Object.fromEntries(Object.entries(drawings).map(([id, drawn]) => [id, { is: 'pwr-full-unit', label: drawn }])) }),
})

/** Why World refuses this scene, read and compiled on its own way in, naming where; undefined when it begins. */
export const refusalOf = async (scene: unknown, packs: ReadonlyArray<WorldPack>): Promise<string | undefined> => {
  const said = (issues: ReadonlyArray<{ readonly path: ReadonlyArray<PropertyKey>; readonly message: string }>) => issues.map(({ path, message }) => [...(path.length > 0 ? [path.map(String).join('.')] : []), message].join(': ')).join('; ')
  const read = storedSceneSchema.safeParse(scene)
  if (!read.success) return said(read.error.issues)
  try { await compileScene(read.data, packs, { routing: createDirectRoutingAdapter() }); return undefined }
  catch (error) { return error instanceof z.ZodError ? said(error.issues) : (error as Error).message }
}

/** A scene in the words the doors that do not take a scene yet read (a registry's create, arrange and preview, the API): goes
 *  with them (FORM-NATIVE plan 1, step 5). In the words of the given Packs: the test Packs unless another is named. */
export const sourceOf = (scene: StoredScene, packs: ReadonlyArray<WorldPack> = testPacks): ScenarioDefinition => arrangementOf(scene, formGiven(packs))

/**
 * A scene as a test writes it, as a Workspace stores it: what the test says of it, and, where it does not care, a label,
 * a beginning and a first look at the map, as the one reader reads it (storedSceneSchema). A changed one is sceneWith's.
 */
export const sceneOf = ({ conditions, ...arranged }: Pick<Scene, 'id' | 'parts'> & Partial<Scene>, texts: Texts = {}): StoredScene => storedSceneSchema.parse(written({
  format: SCENE, label: arranged.id, conditions: { date: '2026-01-01T08:00:00.000Z', ...conditions }, opens: { lon: 10.75, lat: 59.93, zoom: 12 }, ...arranged,
}, texts))
