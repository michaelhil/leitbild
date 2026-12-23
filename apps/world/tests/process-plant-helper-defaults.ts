// For tests/process-plant-library.test.ts: which parameter-helper call returned which default for which kind, in
// runs of the reference PWR (two to six loops, one step each, and the four-loop plant for 30 s). It prints one JSON
// list of { file, line, kind, key, value }, file under the process-plant plugin. It must run with
// BUN_JSC_useTailCalls=0: a call in tail position otherwise loses its frame, and with it the line that asked.
import { compileProcessPlant } from '../src/plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../src/plugins/process-plant/plant-definitions.ts'
import { observeCodeDefaults } from '../src/plugins/process-plant/runtime/component-helpers.ts'
import { createProcessPlantRuntime } from '../src/plugins/process-plant/runtime/runtime.ts'
import { relative } from './slash-paths.ts'

if (process.env.BUN_JSC_useTailCalls !== '0') throw new Error('run with BUN_JSC_useTailCalls=0, so every call keeps its frame')
const plugin = `${import.meta.dir}/../src/plugins/process-plant`
const helpers = 'runtime/component-helpers.ts'
const seen = new Map<string, { readonly file: string; readonly line: number; readonly kind: string; readonly key: string; readonly value: unknown }>()
observeCodeDefaults((component, key, value) => {
  for (const text of (new Error().stack ?? '').split('\n').slice(1)) {
    const match = /\(?((?:[A-Z]:)?[\\/][^()]+?):(\d+):\d+\)?\s*$/u.exec(text)
    if (match === null) continue
    const file = relative(plugin, match[1]!)
    if (file === helpers || file.startsWith('..')) continue
    const found = { file, line: Number(match[2]), kind: String(component.kind), key, value }
    seen.set(JSON.stringify(found), found)
    return
  }
})
for (const [loopCount, seconds] of [[2, 0.1], [3, 0.1], [4, 30], [5, 0.1], [6, 0.1]] as const) {
  const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'defaults', loopCount }))
  const runtime = createProcessPlantRuntime({ system: plant })
  for (let ms = 0; ms < seconds * 1000; ms += plant.graph.timestep.fixedStepMs) runtime.tick(plant.graph.timestep.fixedStepMs)
  runtime.pwrTransientDiagnostics()
}
observeCodeDefaults(null)
// A number JSON cannot write (Infinity) is written as { "number": "Infinity" }.
await Bun.write(Bun.stdout, `${JSON.stringify([...seen.values()], (_, value: unknown) => typeof value === 'number' && !Number.isFinite(value) ? { number: String(value) } : value)}\n`)
