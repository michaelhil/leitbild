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

/** A prepared scene's file, a stored record like any scene's, as today's compiler reads it (core/scenes/form.ts); the
 *  compiler's schema checks what comes back. */
export const preparedScenario = (file: StoredScene): ScenarioDefinition => arrangementOf(file, worldForm)

/** The scene files (`*.scene.json`) of a directory, in name order, as the compiler reads them. */
export const discoverScenarioDefinitions = (directory: string): ReadonlyArray<ScenarioDefinition> => {
  const ids = new Set<string>()
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.scene.json'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(entry => {
      const source = preparedScenario(storedSceneSchema.parse(JSON.parse(readFileSync(join(directory, entry.name), 'utf8'))))
      if (ids.has(source.id)) throw new Error(`duplicate bundled Scenario: ${source.id}`)
      ids.add(source.id)
      return source
    })
}

/** The prepared scenes World ships (src/scenes). */
export const builtinScenarioDefinitions = discoverScenarioDefinitions(sceneDir)

/** One prepared scene by its id, as a copy of its own. */
export const builtinScenario = (id: string): ScenarioDefinition => {
  const found = builtinScenarioDefinitions.find(definition => definition.id === id)
  if (found === undefined) throw new Error(`no prepared scene ${id}`)
  return structuredClone(found)
}
