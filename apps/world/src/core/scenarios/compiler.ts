import type { CompiledScenario } from '../model/index.ts'
import type { WorldPack } from '../packs/protocol.ts'
import type { RoutingAdapter } from '../../routing/protocol.ts'
import { compileScene } from '../scenes/compile.ts'
import { formGiven } from '../scenes/components.ts'
import { storedSceneOf } from '../scenes/stored.ts'
import { scenarioDefinitionSchema } from './definition.ts'

/**
 * A scenario written in today's words, compiled as the scene the form holds it as (stored.ts, storedSceneOf): what the
 * form refuses is refused, naming it, and the scene is compiled from the form (compile.ts). For the tests and scripts that
 * still write scenarios, until they write scenes (FORM-NATIVE plan 1, step 4).
 */
export const compileScenarioDefinition = async (
  rawSource: unknown,
  packs: ReadonlyArray<WorldPack>,
  options: { readonly routing: RoutingAdapter },
): Promise<CompiledScenario> => compileScene(storedSceneOf(scenarioDefinitionSchema.parse(rawSource), formGiven(packs)), packs, options)
