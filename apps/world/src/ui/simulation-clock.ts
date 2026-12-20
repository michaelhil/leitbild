import type { CompiledScene, IsoTimestamp, SimulationClockState } from '../core/model/index.ts'
import type { WorldPluginView } from '../core/plugins/protocol.ts'
import { simulationTimeAt as interpolate } from '../core/model/time.ts'

export const sceneUsesSimulationTime = (scene: CompiledScene | null, plugins: ReadonlyArray<WorldPluginView>): boolean =>
  !!scene && ((scene.timeline?.cues.length ?? 0) > 0 || plugins.some(plugin => {
    const runtimeId = scene.pluginRuntimes[plugin.descriptor.id] ?? plugin.runtime?.defaultRuntimeId
    return plugin.runtime?.runtimes.some(runtime => runtime.id === runtimeId && runtime.clock === 'simulation') ?? false
  }))

export const simulationTimeAt = (
  clock: SimulationClockState | undefined,
  wallTimeMs: number = Date.now(),
): IsoTimestamp | undefined => {
  if (!clock) return undefined
  return interpolate(clock, wallTimeMs)
}
