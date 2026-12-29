// The programs that the code of engines starts by itself (`engines/own-programs.ts`): over the whole server only so many are at work at once,
// whoever's they are; each counts in the memory of the server; and none outlives the engine it belongs to. The code starts them in the worker of
// its engine and says their numbers here, for a worker that is stopped can end nothing any more.

import type { OwnPrograms } from '../engines/own-programs.ts'
import type { ServerLimits } from './limits.ts'
import { memoryOf } from './programs.ts'

/** A program that has ended already is no fault. */
const endNow = (id: number): void => { try { process.kill(id, 'SIGKILL') } catch { /* It is gone. */ } }

/** `now`: real seconds. `ends` ends a program at once; `asks` is how the memory of programs is asked for. */
export const ownProgramsIn = ({ ownPrograms: most, ownProgramKeepsPlace: kept, ownProgramBytes: counts }: Pick<ServerLimits, 'ownPrograms' | 'ownProgramKeepsPlace' | 'ownProgramBytes'>, now: () => number, ends = endNow, asks = memoryOf) => {
  /** Whose turn it is, with the program that runs in it; and who waits, the first first, with when each asked last. */
  const atWork = new Map<object, { program?: number }>()
  let row: { readonly whose: object; asked: number }[] = []
  return {
    /** For one engine. `gone`: it is there no more, nor is what it started. */
    forOne: (): OwnPrograms & { readonly gone: () => void } => {
      const whose = {}
      return {
        turn: () => {
          if (atWork.has(whose)) return 0
          const time = now()
          // Whoever does not ask again in time gives its place up, so that nobody waits for one who has left.
          row = row.filter(one => time - one.asked < kept)
          let place = row.findIndex(one => one.whose === whose)
          if (place < 0) place = row.push({ whose, asked: time }) - 1
          row[place]!.asked = time
          if (place >= most - atWork.size) return place + 1
          row.splice(place, 1), atWork.set(whose, {})
          return 0
        },
        began: program => { const its = atWork.get(whose); if (its === undefined) ends(program); else its.program = program },
        over: () => void atWork.delete(whose),
        gone: () => {
          const program = atWork.get(whose)?.program
          if (program !== undefined) ends(program)
          atWork.delete(whose), row = row.filter(one => one.whose !== whose)
        },
      }
    },
    /** The bytes they count with. One takes most of what it takes within a second: from the start of a turn it counts with at least what is set for that. */
    memory: async (): Promise<number> => {
      const programs = [...atWork.values()].map(one => one.program), ids = programs.filter(id => id !== undefined), has = ids.length === 0 ? new Map<number, number>() : await asks(ids)
      return programs.reduce<number>((sum, id) => sum + Math.max(counts, id === undefined ? 0 : has.get(id) ?? 0), 0)
    },
    /** The server ends: none is left behind. */
    end: (): void => { for (const { program } of atWork.values()) if (program !== undefined) ends(program) },
  }
}
export type OwnProgramsHere = ReturnType<typeof ownProgramsIn>
