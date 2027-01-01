// Runs a range of random runs of one line: bun random-runs.ts <from> <to> [minutes] [line], the rough test line if none is named. Many are run in parts side by side.
import { norway } from '../../../engines/rail/laws/engine/country.ts'
import { createNetwork } from '../../../engines/rail/laws/engine/network.ts'
import { practiceLine } from '../line/practice.ts'
import { lineSchema } from '../../../engines/rail/laws/line/schema.ts'
import { randomRun, kinds } from './random-run.ts'

/** Two trains and more at each end, points in ladders, crossings before, inside and far from signals. */
export const roughLine = practiceLine({ loops: [{ tracks: 3, lengthM: 700 }, { tracks: 2, lengthM: 760 }, { tracks: 2, lengthM: 900 }, { tracks: 3, lengthM: 700 }], between: [{ lengthM: 5_000, kmh: 130, crossings: [150, 2_500, 4_600] }, { lengthM: 3_600, kmh: 100, crossings: [900, 3_250] }, { lengthM: 4_200, kmh: 130, crossings: [] }] })

/** Stations with one track and no points, the last one among them, and a fast line that runs through one at full speed. */
export const plainLine = practiceLine({ loops: [{ tracks: 2, lengthM: 700 }, { tracks: 1, lengthM: 500, kmh: 200 }, { tracks: 3, lengthM: 900 }, { tracks: 1, lengthM: 420 }], between: [{ lengthM: 9_000, kmh: 200, crossings: [] }, { lengthM: 9_500, kmh: 200, crossings: [4_000, 9_200] }, { lengthM: 3_000, kmh: 100, crossings: [] }] })

export const randomRuns = (from: number, to: number, minutes: number, net = createNetwork(roughLine)) => {
  const sum = { runs: 0, passed: 0, arrived: 0, refused: 0, slipped: 0, km: 0 }, wrong: string[] = []
  for (let seed = from; seed < to; seed++) {
    const run = randomRun(net, norway, kinds, seed, { minutes, careless: seed % 4 === 0 })
    wrong.push(...run.wrong.map(text => `run ${seed}, ${text}`))
    sum.runs++; sum.passed += run.passed; sum.arrived += run.arrived; sum.refused += run.refused; sum.slipped += run.slipped; sum.km += Math.round(run.km)
  }
  return { ...sum, wrong }
}
if (import.meta.main) {
  const [, , from, to, minutes = '40', line] = Bun.argv
  const net = createNetwork(line === undefined ? roughLine : lineSchema.parse(await Bun.file(new URL(`../../../engines/rail/laws/line/${line}.json`, import.meta.url)).json()))
  console.log(JSON.stringify(randomRuns(Number(from), Number(to), Number(minutes), net)))
}
