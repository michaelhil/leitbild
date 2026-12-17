import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { worldPacks } from '../app-assembly.ts'
import type { ScenarioDefinition } from '../core/scenarios/definition.ts'
import { formGiven } from '../core/scenes/components.ts'
import { arrangementOf, storedSceneSchema, type StoredScene } from '../core/scenes/stored.ts'

/** What World's prepared scenes are read with: its own Packs, their components and the roles they play. */
export const worldForm = formGiven(worldPacks)

const sceneDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'scenes')

/** The stored scenes (`*.scene.json`) of a directory, in name order. */
export const discoverScenes = (directory: string): ReadonlyArray<StoredScene> => {
  const ids = new Set<string>()
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.scene.json'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(entry => {
      const scene = storedSceneSchema.parse(JSON.parse(readFileSync(join(directory, entry.name), 'utf8')))
      if (ids.has(scene.arranged.id)) throw new Error(`duplicate bundled Scenario: ${scene.arranged.id}`)
      ids.add(scene.arranged.id)
      return scene
    })
}

/** The scene files of a directory in the words the scene builder and the API read (core/scenes/form.ts). */
export const discoverScenarioDefinitions = (directory: string): ReadonlyArray<ScenarioDefinition> =>
  discoverScenes(directory).map(scene => arrangementOf(scene, worldForm))

/** The prepared scenes World ships (src/scenes), as stored. */
export const builtinScenes = discoverScenes(sceneDir)

/** One prepared scene by its id, as a copy of its own. */
export const builtinScene = (id: string): StoredScene => {
  const found = builtinScenes.find(scene => scene.arranged.id === id)
  if (found === undefined) throw new Error(`no prepared scene ${id}`)
  return structuredClone(found)
}

/** The prepared scenes in the words the scene builder and the API read. */
export const builtinScenarioDefinitions = builtinScenes.map(scene => arrangementOf(scene, worldForm))

/** One prepared scene by its id, as a copy of its own. */
export const builtinScenario = (id: string): ScenarioDefinition => {
  const found = builtinScenarioDefinitions.find(definition => definition.id === id)
  if (found === undefined) throw new Error(`no prepared scene ${id}`)
  return structuredClone(found)
}
