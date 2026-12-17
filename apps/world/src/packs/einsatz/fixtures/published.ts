import { scenarioDefinitionSchema, type ScenarioDefinition } from '../../../core/scenarios/definition.ts'
import { sceneConfigs } from '../../../core/scenes/compile.ts'
import { storedSceneOf, textsOf } from '../../../core/scenes/stored.ts'
import { worldForm } from '../../../scenarios/definitions.ts'

/** A Definition with each plugin's configuration as its scene compiles it (core/scenes/compile.ts, sceneConfigs): the
 *  dispatch unit types are its kinds' settings in force. Tests read built-in scenes so until they read scenes. */
export const compiledDefinition = (raw: unknown): ScenarioDefinition => {
  const source = scenarioDefinitionSchema.parse(raw), stored = storedSceneOf(source, worldForm)
  const { packConfigs } = sceneConfigs(stored.arranged, textsOf(stored), worldForm)
  return { ...source, packs: source.packs.map(selection => ({ ...selection, config: packConfigs[selection.id] ?? selection.config })) }
}
