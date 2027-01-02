// The people who signed in, in one file of the Host: a name, what they call themselves, the ways by which they sign in, and which of their
// sign-ins stand. A way is the number that a service has for them, or the number of a passkey with its public key and the day it was made. Nothing else
// is kept: no e-mail, no picture, no name that the service gives, not which browser or device it was.
//
// A passkey is one more row in the table of the services, and its key stands in a small table beside it. So a release from before passkeys still opens the
// file; and where that one deletes an account, the key goes with the row it belongs to.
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
/** A way by which somebody signs in: the service, and its number for them. Of a passkey: PASSKEY, and the passkey's own number. */
export type WayIn = { readonly service: string; readonly number: string }
export const PASSKEY = 'passkey'
/** A sign-in that stands now. */
export type SignedIn = { readonly name: string; readonly signed: string; readonly isNew: boolean }
export const isSameWay = (one: WayIn, other: WayIn): boolean => one.service === other.service && one.number === other.number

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
      db.exec(`
        CREATE TABLE IF NOT EXISTS administers (person TEXT PRIMARY KEY REFERENCES person, until INTEGER) STRICT;
        CREATE TABLE IF NOT EXISTS passkey (service TEXT NOT NULL CHECK (service = '${PASSKEY}'), number TEXT NOT NULL, key TEXT NOT NULL, made INTEGER NOT NULL,
          PRIMARY KEY (service, number), FOREIGN KEY (service, number) REFERENCES service ON DELETE CASCADE) STRICT`)
    }).immediate()
  } catch (failure) { db.close(); throw failure }

  type Row = { readonly called: string; readonly stopped: number | null; readonly gone: number | null }
  const row = db.query<Row, [string]>('SELECT called, stopped, gone FROM person WHERE name = ?')
  const ofService = db.query<{ person: string }, [string, string]>('SELECT person FROM service WHERE service = ? AND number = ?')
  const signedBy = db.query<{ until: number }, [string, string]>('SELECT until FROM signed WHERE id = ? AND person = ?')
  const looksAfter = db.query<{ until: number | null }, [string, number]>('SELECT until FROM administers WHERE person = ? AND (until IS NULL OR until > ?)')
  let isBroken = false
  const endsAll = (name: string): void => { db.query('DELETE FROM signed WHERE person = ?').run(name) }
  const whose = ({ service, number }: WayIn): string | undefined => ofService.get(service, number)?.person
  const signs = (name: string, until: number, isNew: boolean): SignedIn => { const signed = crypto.randomUUID(); db.query('INSERT INTO signed VALUES (?, ?, ?)').run(signed, name, until); return { name, signed, isNew } }
  const begins = (name: string, called: string): void => { db.query('INSERT INTO person (name, called, made) VALUES (?, ?, ?)').run(name, called, now()) }
  /** `key`: of a passkey. */
  const writes = ({ service, number }: WayIn, name: string, key?: string): void => {
    db.query('INSERT INTO service VALUES (?, ?, ?)').run(service, number, name)
    if (key !== undefined) db.query('INSERT INTO passkey VALUES (?, ?, ?, ?)').run(service, number, key, now())
  }
  /** Whether this sign-in of theirs stands, and this way is still one of theirs. */
  const stands = (name: string, signed: string, by: WayIn): boolean => (signedBy.get(signed, name)?.until ?? 0) > now() && whose(by) === name
  const withPasskeysAlone = (): number => db.query<{ many: number }, [string, string]>('SELECT count(DISTINCT person) AS many FROM service WHERE service = ? AND person NOT IN (SELECT person FROM service WHERE service <> ?)').get(PASSKEY, PASSKEY)!.many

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
    signIn: db.transaction(({ service, number, until, had, called = '' }: SignIn): SignedIn | 'stopped' => {
      const known = whose({ service, number }), name = known ?? (had !== undefined && row.get(had) === null ? had : visitorName())
      if (known === undefined) { begins(name, called); writes({ service, number }, name) }
      else if (row.get(name)!.stopped !== null) return 'stopped'
      return signs(name, until, known === undefined)
    }),
    /** Whose a passkey is, and its public key. */
    passkey: (number: string): { readonly person: string; readonly key: string } | undefined =>
      db.query<{ person: string; key: string }, [string, string]>('SELECT person, key FROM service JOIN passkey USING (service, number) WHERE service = ? AND number = ?').get(PASSKEY, number) ?? undefined,
    /** With a passkey that is known, and no other: unlike a service, it never begins an account by itself. */
    signInWithPasskey: db.transaction((number: string, until: number): SignedIn | 'stopped' | 'unknown' => {
      const name = whose({ service: PASSKEY, number })
      return name === undefined ? 'unknown' : row.get(name)!.stopped !== null ? 'stopped' : signs(name, until, false)
    }),
    /** An account that begins with a passkey. The device holds the name already, so it is this name or none. `most`: how many accounts there may be that only a passkey opens. */
    beginsWithPasskey: db.transaction(({ name, called, number, key, until, most }: { readonly name: string; readonly called: string; readonly number: string; readonly key: string; readonly until: number; readonly most: number | 'off' }): SignedIn | 'known' | 'name taken' | 'full' => {
      if (whose({ service: PASSKEY, number }) !== undefined) return 'known'
      if (row.get(name) !== null) return 'name taken'
      if (most !== 'off' && withPasskeysAlone() >= most) return 'full'
      begins(name, called); writes({ service: PASSKEY, number }, name, key)
      return signs(name, until, true)
    }),
    withPasskeysAlone, whose, stands,
    /** The ways by which somebody signs in; `made`: when a passkey was made here. */
    waysOf: (name: string): readonly (WayIn & { readonly made: number | null })[] =>
      db.query<WayIn & { made: number | null }, [string]>('SELECT service, number, made FROM service LEFT JOIN passkey USING (service, number) WHERE person = ? ORDER BY made, service, number').all(name),
    /** One more way for somebody who signed in again with the way `by`. Two accounts are never joined: a way that is another's stays theirs. */
    adds: db.transaction((name: string, signed: string, by: WayIn, way: WayIn, key?: string): 'added' | 'there already' | 'of another' | 'not again' => {
      if (!stands(name, signed, by)) return 'not again'
      const its = whose(way)
      if (its !== undefined) return its === name ? 'there already' : 'of another'
      writes(way, name, key)
      return 'added'
    }),
    /** Takes a way off, never the one just used: so one is always left, and one that works, also where two browsers each take off the way of the other. Every
     *  sign-in of theirs ends, for somebody else may have one; this browser gets a new one. */
    takesOff: db.transaction((name: string, signed: string, by: WayIn, way: WayIn, until: number): SignedIn | 'just used' | 'not there' | 'not again' => {
      if (!stands(name, signed, by)) return 'not again'
      if (isSameWay(way, by)) return 'just used'
      if (whose(way) !== name) return 'not there'
      db.query('DELETE FROM service WHERE service = ? AND number = ?').run(way.service, way.number)
      endsAll(name)
      return signs(name, until, false)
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
