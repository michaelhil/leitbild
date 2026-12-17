import { formGiven } from '../../src/core/scenes/components.ts'
import { storedSceneOf, type StoredScene } from '../../src/core/scenes/stored.ts'
import { scenarioDefinitionSchema } from '../../src/core/scenarios/definition.ts'
import type { WorldPack } from '../../src/core/packs/protocol.ts'

/**
 * Test scenes written as Scenario Definitions, as the prepared scenes a registry is given: each as the form of the
 * Packs that registry reads scenes with holds it (storedSceneOf), which is what making a scene from one did before
 * the registry kept its prepared scenes as stored. It goes with the definition fixtures (FORM-NATIVE plan 1, step 4).
 */
export const preparedOf = (definitions: ReadonlyArray<unknown>, packs: ReadonlyArray<WorldPack>): ReadonlyArray<StoredScene> => {
  const form = formGiven(packs)
  return definitions.map(definition => storedSceneOf(scenarioDefinitionSchema.parse(definition), form))
}
