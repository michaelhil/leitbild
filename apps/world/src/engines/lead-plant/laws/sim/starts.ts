import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SceneId } from '../../../../core/model/index.ts'
import { compileLfr } from '../definition.ts'
import type { LfrStart } from '../model.ts'
import { unitSaveSchema, type UnitSave } from './saves.ts'
import { createLfrUnit, type LfrUnit } from './unit.ts'
import { plantVersion } from './version.ts'

// Where a unit can start. Full power is worked out as it starts. The third day is the plant's own state, 72 hours after a
// person tripped it at full power with everything on automatic: the plant ran those hours once, and its save lies beside
// this file. scripts/lfr-1/make-starts.ts makes it anew.

export const thirdDayFile = join(import.meta.dir, 'starts/third-day.json')
export const makeStarts = 'bun run scripts/lfr-1/make-starts.ts'

/** The kept state as a unit of this name saves it; refused in words where it is of another version of the plant. */
export const keptStart = (text: string, id: string): UnitSave => {
  const read = unitSaveSchema.safeParse(JSON.parse(text))
  if (!read.success || read.data.plantVersion !== plantVersion(compileLfr(id))) throw new Error(`The kept state of the third day is of another version of LFR-01. Make it anew: ${makeStarts}`)
  return { ...read.data, plantId: id }
}
let thirdDay: string | undefined

/** A unit as its scene starts it; one that was saved runs on from its save instead. */
export const startUnit = ({ id, sceneId, start, saved }: { readonly id: string; readonly sceneId: SceneId; readonly start: LfrStart | undefined; readonly saved?: UnitSave }): LfrUnit => {
  const from = saved ?? (start === 'third-day' ? keptStart(thirdDay ??= readFileSync(thirdDayFile, 'utf8'), id) : undefined)
  return createLfrUnit({ plant: compileLfr(id), sceneId, ...(from === undefined ? {} : { saved: from }) })
}
