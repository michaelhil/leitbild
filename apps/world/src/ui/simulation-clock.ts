import type { CompiledScene, IsoTimestamp, SimulationClockState } from '../core/model/index.ts'
import type { WorldPackView } from '../core/packs/protocol.ts'
import { simulationTimeAt as interpolate } from '../core/model/time.ts'

export const sceneUsesSimulationTime = (scene: CompiledScene | null, packs: ReadonlyArray<WorldPackView>): boolean =>
  !!scene && ((scene.timeline?.cues.length ?? 0) > 0 || packs.some(pack => {
    const runtimeId = scene.packRuntimes[pack.descriptor.id] ?? pack.runtime?.defaultRuntimeId
    return pack.runtime?.runtimes.some(runtime => runtime.id === runtimeId && runtime.clock === 'simulation') ?? false
  }))

export const simulationTimeAt = (
  clock: SimulationClockState | undefined,
  wallTimeMs: number = Date.now(),
): IsoTimestamp | undefined => {
  if (!clock) return undefined
  return interpolate(clock, wallTimeMs)
}
