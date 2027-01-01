// The people who signed in, in one file of the Host: a name, what they call themselves, the number a service has for them, and which of their
// sign-ins stand. Nothing else is kept: no e-mail, no picture, no name that the service gives, not which browser it was.
//
// A person has the name of the visitor they were before, so all that the visitor made is theirs, and nothing is moved. From then on a proof of that
// name counts only where it says a sign-in that stands. Who looks after the site stands here too, by name; nobody does until the script on the server says so. A row stays when its person is gone, with the name alone: else old proofs would count again.

import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Administers, Proven } from '@leitbild/scenario'
import { visitorName } from './visitor.ts'

const FORM = 1, DAY = 24 * 60 * 60 * 1000
/** How long the file may be held by the script (look-after-people.ts), in milliseconds, before this one gives up. */
const WAITS = 1000

export type SignIn = { readonly service: string; readonly number: string; readonly until: number
  /** The name this browser had until now. Somebody new takes it over, if nobody has it. */
  readonly had?: string | undefined; readonly called?: string | undefined }
export type People = ReturnType<typeof openPeople>

/** It fails where the file cannot be read, or has a form this program does not know. */
export const openPeople = (file: string, now: () => number = Date.now, tell: (words: string) => void = () => undefined) => {
  mkdirSync(dirname(file), { recursive: true })
  const db = new Database(file, { create: true, strict: true })
  try {
    db.exec(`PRAGMA busy_timeout = ${WAITS}; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON`)
    db.transaction(() => {
      const { user_version: is } = db.query<{ user_version: number }, []>('PRAGMA user_version').get()!
      if (is === 0) db.exec(`
        CREATE TABLE person (name TEXT PRIMARY KEY, called TEXT NOT NULL, made INTEGER NOT NULL, stopped INTEGER, gone INTEGER) STRICT;
        CREATE TABLE service (service TEXT NOT NULL, number TEXT NOT NULL, person TEXT NOT NULL REFERENCES person, PRIMARY KEY (service, number)) STRICT;
        CREATE TABLE signed (id TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES person, until INTEGER NOT NULL) STRICT;
        PRAGMA user_version = ${FORM}`)
      else if (is !== FORM) throw new Error(`it has the form ${is}, and this program reads ${FORM}`)
      db.exec('CREATE TABLE IF NOT EXISTS administers (person TEXT PRIMARY KEY REFERENCES person, until INTEGER) STRICT')
    }).immediate()
  } catch (failure) { db.close(); throw failure }

  type Row = { readonly called: string; readonly stopped: number | null; readonly gone: number | null }
  const row = db.query<Row, [string]>('SELECT called, stopped, gone FROM person WHERE name = ?')
  const ofService = db.query<{ person: string }, [string, string]>('SELECT person FROM service WHERE service = ? AND number = ?')
  const signedBy = db.query<{ until: number }, [string, string]>('SELECT until FROM signed WHERE id = ? AND person = ?')
  const looksAfter = db.query<{ until: number | null }, [string, number]>('SELECT until FROM administers WHERE person = ? AND (until IS NULL OR until > ?)')
  let isBroken = false
  const endsAll = (name: string): void => { db.query('DELETE FROM signed WHERE person = ?').run(name) }

  return {
    /** Who a good proof is of, with what they call themselves now; undefined: it counts no longer. An AI stands and falls with the sign-in of its person.
     *  Where the file fails, only a proof that says no sign-in is good: visitors go on. */
    knows: (agent: Proven): Proven | undefined => {
      const { signed } = agent
      try {
        const whose = agent.for ?? agent.name, its = row.get(whose)
        isBroken = false
        if (signed === undefined) return its === null ? agent : undefined
        if (its === null || its.stopped !== null || its.gone !== null || (signedBy.get(signed, whose)?.until ?? 0) <= now()) return undefined
        return agent.sort === 'person' ? { ...agent, called: its.called } : agent
      } catch (failure) {
        if (!isBroken) tell(`the file of people cannot be read, and nobody who signed in is let in: ${String(failure)}`)
        isBroken = true
        return signed === undefined ? agent : undefined
      }
    },
    /** Whether this person looks after the site. Where the file fails, nobody does. */
    administers: (name: string): Administers | undefined => {
      try { const its = looksAfter.get(name, now()); return its === null ? undefined : its.until === null ? 'always' : 'for a time' } catch { return undefined }
    },
    /** Whether there is such a person. `until`: null, for good; undefined, no more. */
    putsInCharge: db.transaction((name: string, until: number | null | undefined): boolean => {
      db.query('DELETE FROM administers WHERE person = ?').run(name)
      const is = row.get(name)
      if (is === null || is.gone !== null) return false
      if (until !== undefined) db.query('INSERT INTO administers VALUES (?, ?)').run(name, until)
      return true
    }),
    signIn: db.transaction(({ service, number, until, had, called = '' }: SignIn): { readonly name: string; readonly signed: string; readonly isNew: boolean } | 'stopped' => {
      const known = ofService.get(service, number)?.person, name = known ?? (had !== undefined && row.get(had) === null ? had : visitorName()), signed = crypto.randomUUID()
      if (known === undefined) {
        db.query('INSERT INTO person (name, called, made) VALUES (?, ?, ?)').run(name, called, now())
        db.query('INSERT INTO service VALUES (?, ?, ?)').run(service, number, name)
      } else if (row.get(name)!.stopped !== null) return 'stopped'
      db.query('INSERT INTO signed VALUES (?, ?, ?)').run(signed, name, until)
      return { name, signed, isNew: known === undefined }
    }),
    /** Somebody was here again: their sign-in stands for longer. Written at most once a day, and a disk that takes nothing keeps nobody out. */
    stays: (signed: string, until: number): void => {
      try { db.query('UPDATE signed SET until = $until WHERE id = $signed AND until < $until - $day').run({ until, signed, day: DAY }) }
      catch (failure) { tell(`that a sign-in stands for longer could not be written: ${String(failure)}`) }
    },
    ends: (signed: string): void => { db.query('DELETE FROM signed WHERE id = ?').run(signed) },
    endsAll,
    call: (name: string, called: string): void => { db.query('UPDATE person SET called = ? WHERE name = ?').run(called, name) },
    /** The person is gone, and nobody gets the name again. Whoever comes from the service with that number is somebody new. */
    forgets: db.transaction((name: string): void => {
      endsAll(name)
      db.query('DELETE FROM service WHERE person = ?').run(name)
      db.query('DELETE FROM administers WHERE person = ?').run(name)
      db.query("UPDATE person SET called = '', made = 0, stopped = NULL, gone = ? WHERE name = ?").run(now(), name)
    }),
    /** Whether there is such a person. Stopped, they come no more, nor do their AIs; what is theirs stays. */
    stops: db.transaction((name: string, stopped: boolean): boolean => {
      if (stopped) endsAll(name)
      return db.query('UPDATE person SET stopped = ? WHERE name = ? AND gone IS NULL').run(stopped ? now() : null, name).changes > 0
    }),
    all: () => db.query<{ name: string; called: string; made: number; stopped: number | null; signed: number; administers: number; until: number | null }, [number]>(
      'SELECT name, called, made, stopped, (SELECT count(*) FROM signed WHERE person = name AND until > ?) AS signed, administers.person IS NOT NULL AS administers, administers.until AS until FROM person LEFT JOIN administers ON administers.person = name WHERE gone IS NULL ORDER BY made').all(now()),
    /** Everybody signs in anew: as after a copy was brought back, which knows nothing of who signed out since. */
    endsEverySignIn: (): void => { db.query('DELETE FROM signed').run() },
    /** A whole copy, which is another file by itself. It must not be there yet. */
    copyTo: (copy: string): void => { db.query('VACUUM INTO ?').run(copy) },
    sweep: (): void => { db.query('DELETE FROM signed WHERE until <= ?').run(now()) },
    close: (): void => db.close(),
  }
}
