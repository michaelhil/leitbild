// The lines of the logs of one session: the package's port for them (`LogLines`), with what is old on disk where a log holds many.
// The newest lines of each log are in memory. Older ones lie in files of a thousand, a line of the forms on each line of the file, and
// one such file at a time is held as it was read last. These files are only of a session that runs: how a session is written, at rest
// or while it runs, has every line in it, so a server that starts finds nothing here that it needs.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Line, LogLines } from '@leitbild/scenario'

/** How many lines one file has. A log has at most twice as many in memory, and one file as it was read. */
const FILE = 1000

/** Lines are counted from 0 as they are added, and keep that place: file `f` has those from `f * FILE` on. */
type Log = {
  readonly folder: string
  /** The place of the first line that was not cut, and of the first that is in memory. */
  first: number; newFrom: number
  readonly newest: Line[]
  /** Of each file: the number of its first line. */
  readonly files: Map<number, number>
  read?: { readonly file: number; readonly lines: readonly Line[] }
}

export const logLinesOnDisk = (folder: string, tell: (words: string) => void): LogLines => {
  const logs = new Map<string, Log>()
  let made = 0, failed = false
  const endOf = (log: Log): number => log.newFrom + log.newest.length
  const pathOf = (log: Log, file: number): string => join(log.folder, `${file}.jsonl`)

  const lineAt = (log: Log, place: number): Line => {
    if (place >= log.newFrom) return log.newest[place - log.newFrom]!
    const file = Math.floor(place / FILE)
    if (log.read?.file !== file) log.read = { file, lines: readFileSync(pathOf(log, file), 'utf8').trimEnd().split('\n').map(line => JSON.parse(line) as Line) }
    return log.read.lines[place % FILE]!
  }
  /** The lines from one place up to another, as a list that reads each when it is asked for: a log asks for its first and its last
   *  at every step, and a session that is written for all of them, once. */
  const listed = (log: Log, from: number, to: number): readonly Line[] => {
    const isPlace = (name: string | symbol): name is string => typeof name === 'string' && /^\d+$/.test(name)
    return new Proxy<Line[]>([], {
      get: (list, name) => (name === 'length' ? to - from : !isPlace(name) ? Reflect.get(list, name) : Number(name) < to - from ? lineAt(log, from + Number(name)) : undefined),
      has: (list, name) => (isPlace(name) ? Number(name) < to - from : Reflect.has(list, name)),
    })
  }
  /** What is old goes to disk. Where the disk takes nothing the lines stay in memory, and it is tried again with the next. */
  const putAway = (log: Log): void => {
    while (log.newest.length >= 2 * FILE) {
      const file = log.newFrom / FILE
      if (log.first < log.newFrom + FILE) {
        try {
          mkdirSync(log.folder, { recursive: true })
          writeFileSync(pathOf(log, file), log.newest.slice(0, FILE).map(line => `${JSON.stringify(line)}\n`).join(''))
          failed = false
        } catch (failure) {
          if (!failed) tell(`lines of a log could not be written to ${log.folder}, and stay in memory: ${String(failure)}`)
          failed = true
          return
        }
        log.files.set(file, log.newest[0]!.n)
      }
      log.newest.splice(0, FILE)
      log.newFrom += FILE
    }
  }
  /** The files of which every line was cut go. */
  const clear = (log: Log): void => {
    for (const file of log.files.keys()) {
      if ((file + 1) * FILE > log.first) return
      log.files.delete(file)
      rmSync(pathOf(log, file), { force: true })
    }
  }
  /** The place of the first line with a number above `n`. */
  const after = (log: Log, n: number): number => {
    let least = log.first, most = endOf(log)
    if (log.newest.length > 0 && log.newest[0]!.n <= n) least = Math.max(least, log.newFrom)
    else {
      most = least
      for (const [file, first] of log.files) if (first <= n) least = Math.max(log.first, file * FILE), most = (file + 1) * FILE
    }
    while (least < most) { const middle = (least + most) >> 1; if (lineAt(log, middle).n > n) most = middle; else least = middle + 1 }
    return least
  }
  const count = (): number => [...logs.values()].reduce((sum, log) => sum + endOf(log) - log.first, 0)

  return {
    add: (name, lines) => {
      let log = logs.get(name)
      if (log === undefined) logs.set(name, log = { folder: join(folder, String(made += 1)), first: 0, newFrom: 0, newest: [], files: new Map() })
      for (const line of lines) log.newest.push(line)
      putAway(log)
    },
    read: (name, since) => {
      const log = logs.get(name)
      return log === undefined ? [] : listed(log, since === undefined ? log.first : after(log, since), endOf(log))
    },
    cut: (name, before) => {
      const log = logs.get(name)
      if (log === undefined) return
      while (log.first < endOf(log) && lineAt(log, log.first).time < before) log.first += 1
      clear(log)
    },
    cutTo: most => {
      for (let over = count() - most; over > 0; over -= 1) {
        let oldest: Log | undefined
        for (const log of logs.values()) if (log.first < endOf(log) && (oldest === undefined || lineAt(log, log.first).n < lineAt(oldest, oldest.first).n)) oldest = log
        oldest!.first += 1
      }
      for (const log of logs.values()) clear(log)
    },
    count,
    drop: name => {
      if (name === undefined) { logs.clear(); rmSync(folder, { recursive: true, force: true }); return }
      const log = logs.get(name)
      logs.delete(name)
      if (log !== undefined) rmSync(log.folder, { recursive: true, force: true })
    },
  }
}
