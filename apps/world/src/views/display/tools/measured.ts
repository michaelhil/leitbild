// Which variable of a part says what passes a line of the plant. The plant's own model computes a flow for each pipe and a supply for each
// cable, and the model of the unit has components only for its parts and for the lines of which no part tells it
// (engines/plant/read-outs.ts). For the others the tool runs the plant through a few mishaps and takes, of the two parts a line joins, a
// variable that was the same as the line's own at every second read, and that was not the same all the time.
// A line with none is drawn with no reading: nothing is guessed.
import { commandsForProcessPlantAction } from '../../../plugins/process-plant/actions.ts'
import type { VariablePath } from '../../../plugins/process-plant/graph/index.ts'
import type { CompiledProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import { createProcessPlantRuntimeInstances } from '../../../plugins/process-plant/sim/runtime-instance-factory.ts'

type Write = { readonly path: string; readonly value: number | boolean }
/** What is read of the plant: paths by name, a list for each second read. */
export type Runs = { readonly value: (path: string) => readonly unknown[] }
const EVERY = 10, LONG = 400

const mishaps = (plant: CompiledProcessPlant): readonly (readonly Write[])[] => {
  const act = (actionId: string): readonly Write[] => commandsForProcessPlantAction({ actionId, graph: plant.graph, parameters: {} }).map(({ path, value }) => ({ path: String(path), value }))
  /** The low-pressure injection and the boric acid, ordered to run: no mishap brings them within the time that is run. */
  const cooling = plant.graph.components.filter(({ id }) => /^(rhr|siPiggyback|boricAcidInjection|chargingPumpB)/.test(String(id)))
    .flatMap(part => part.variables.filter(said => said.writable && said.actuation === 'command' && /\.(running|positionFraction)$/.test(String(said.path)))).map(said => ({ path: String(said.path), value: String(said.path).endsWith('running') ? true : 1 }))
  return [[], act('loss-offsite-power'), act('loss-main-feedwater'), [{ path: 'rcp-a-to-core.leak.areaFraction', value: 0.5 }], [{ path: 'rcp-a-to-core.leak.areaFraction', value: 1 }, ...cooling], [{ path: 'sg-a-steam-to-msiv-a.leak.areaFraction', value: 0.5 }]]
}
export const runsOf = (plant: CompiledProcessPlant, paths: readonly string[]): Runs => {
  const read = new Map(paths.map(path => [path, [] as unknown[]]))
  for (const mishap of mishaps(plant)) {
    const { runtime, protection } = createProcessPlantRuntimeInstances({ compiledPlants: [plant], runtimeState: null }).get(plant.id)!
    for (let second = 0; second < LONG; second++) {
      if (second === EVERY) for (const { path, value } of mishap) runtime.writeCommand({ type: 'setVariable', path: path as VariablePath, value })
      runtime.tick(1_000)
      protection!.evaluate({ runtime, elapsedMs: runtime.elapsedMs(), sceneId: plant.id as never, sourceRuntimeId: plant.id })
      if (second % EVERY === 0) for (const [path, list] of read) list.push(runtime.readVariable(path as VariablePath))
    }
  }
  return { value: path => read.get(path) ?? [] }
}
const near = (a: unknown, b: unknown): boolean => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a)))
/** The first of these paths that was what `path` was, all the time. Undefined: none, or `path` never changed, and then nothing is known. */
export const sameAs = (runs: Runs, path: string, others: readonly string[]): string | undefined => {
  const own = runs.value(path)
  return own.every(x => near(x, own[0])) ? undefined : others.find(other => { const theirs = runs.value(other); return theirs.length === own.length && own.every((x, i) => near(x, theirs[i])) })
}
