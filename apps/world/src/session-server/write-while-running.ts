// A session that runs is written from time to time as it would be written at rest, and runs on (78): after a hard end it goes on from
// that. A stand-in for one method of the package's session, asked of it as `Session.write()`. Until it is there, the session is told
// to rest, what it writes is put on disk, and then its rest is broken off: it runs on, and what is open stays open.
// What this cannot do: a request that is held open would end, so a session with one is not written until it has ended; and an engine that
// cannot give what it carries would stand, as it does at rest.

import type { Definitions, Definition, Session } from '@leitbild/scenario'
import type { DefinitionsHeld } from '../scenarios/store.ts'

const RUNS_ON = new Error('the session was written, and runs on')

export type WritesWhileRunning = {
  /** What the session is given for its definitions. */
  readonly definitions: Definitions
  /** Writes it whole, over what was there. Where nothing passed in it since it was last written so, nothing is written. */
  write(session: Session): Promise<void>
}
/** For one session that runs, from when it starts or goes on until it rests. */
export const writesWhileRunning = (definitions: DefinitionsHeld): WritesWhileRunning => {
  let runsOn = false, last = ''
  /** The time and the number of the last line: nothing passed where both are as they were. */
  const now = ({ session, written }: Definition): string => `${session?.time} ${written?.at(-1)?.n}`
  return {
    definitions: {
      ...definitions,
      write: async definition => {
        if (!runsOn) return definitions.write(definition)
        runsOn = false
        if (now(definition) !== last) await definitions.write(definition), last = now(definition)
        throw RUNS_ON
      },
    },
    write: async session => {
      runsOn = true
      try { await session.rest() } catch (failure) { if (failure !== RUNS_ON) throw failure } finally { runsOn = false }
    },
  }
}
