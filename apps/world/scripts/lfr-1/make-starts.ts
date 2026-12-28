import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { IsoTimestamp, SceneId } from '../../src/core/model/index.ts'
import { compileLfr } from '../../src/engines/lead-plant/laws/definition.ts'
import type { VariablePath } from '../../src/engines/lead-plant/laws/plant-kit.ts'
import { thirdDayFile } from '../../src/engines/lead-plant/laws/sim/starts.ts'
import { createLfrUnit } from '../../src/engines/lead-plant/laws/sim/unit.ts'

// Makes the state LFR-01 starts from on the third day (src/engines/lead-plant/laws/sim/starts.ts), by running the plant itself:
// tripped by hand at full power, then 72 hours with everything on automatic. Run it after any change to the plant's
// calculation, graph or rules: bun run scripts/lfr-1/make-starts.ts

/** The unit after those hours, still running. */
export const runToThirdDay = () => {
  const unit = createLfrUnit({ plant: compileLfr('lfr-unit'), sceneId: 'run:lfr-1-starts' as SceneId }), now = () => '2026-01-01T00:00:00.000Z' as IsoTimestamp
  unit.advance(10_000, now)
  unit.instance.runtime.writeCommand({ type: 'setVariable', path: 'PROT.manualTrip' as VariablePath, value: true })
  for (let hour = 0; hour < 72; hour++) unit.advance(3_600_000, now)
  const halt = unit.halt()
  if (halt !== undefined) throw new Error(`The unit did not reach the third day: ${halt.why}`)
  return unit
}

if (import.meta.main) {
  await mkdir(dirname(thirdDayFile), { recursive: true })
  await writeFile(thirdDayFile, `${JSON.stringify(runToThirdDay().save(), null, 1)}\n`)
  console.log(`Written: ${thirdDayFile}`)
}
