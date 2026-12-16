import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Scene } from '@shared/components'
import { scenarioDefinitionSchema, type ScenarioDefinition } from '../core/scenarios/definition.ts'
import { toScenario, type Beside } from '../core/scenes/form.ts'

/** A prepared scene's file: the scene in the form (packages/components), and the texts about it beside it. */
export interface SceneFile {
  readonly scene: Scene
  readonly beside: Beside
}

const sceneDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'scenes')

/** A scene file as today's compiler reads it (core/scenes/form.ts); the compiler's schema checks what comes back. */
export const preparedScenario = (file: SceneFile): ScenarioDefinition =>
  scenarioDefinitionSchema.parse(toScenario(file.scene, file.beside))

/** The scene files (`*.scene.json`) of a directory, in name order, as the compiler reads them. */
export const discoverScenarioDefinitions = (directory: string): ReadonlyArray<ScenarioDefinition> => {
  const ids = new Set<string>()
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.scene.json'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(entry => {
      const source = preparedScenario(JSON.parse(readFileSync(join(directory, entry.name), 'utf8')) as SceneFile)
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
