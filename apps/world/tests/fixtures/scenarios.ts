// The scenes core and plugin tests run, stored and compiled: four of the tests' own (scenes/) and four that World ships,
// named one by one, so a shipped scene whose plugins change fails here instead of dropping out.
import { compileScene } from '../../src/core/scenes/compile.ts'
import { createDirectRoutingAdapter } from '../../src/routing/direct-adapter.ts'
import { builtinScene } from '../../src/scenarios/definitions.ts'
import { testScene } from './scene.ts'
import { testPacks } from './test-packs.ts'

/** The prepared scenes of a test's registry. */
export const testScenes = [
  ...['test-response', 'test-drone', 'test-plant', 'test-grid'].map(testScene),
  ...['halden-offsite-power-restoration', 'halden-normal-operation', 'nordic-frequency-event', 'nordland-corridor-security'].map(builtinScene),
]
/** The same scenes compiled. */
export const scenarios = await Promise.all(testScenes.map(scene => compileScene(scene, testPacks, { routing: createDirectRoutingAdapter() })))
export const responseScenario = scenarios.find(scenario => scenario.id === 'test-response')!
