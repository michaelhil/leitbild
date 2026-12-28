// The programs that do the work of engines (32): found in one folder, held to their checksums, started and ended here, and their memory
// read. The session says when; an engine's code never starts one itself. The main thread owns each, also of an engine in a worker.
//
// In that folder a program lies as its definition names it: `ld01/unit-12/edition.json` with `list` says under "files" the SHA-256 of every
// file of that folder that belongs to it, and one of them is run. On Linux it must be allowed to run. It runs in the folder of the file
// that is named, and is told nothing of this server. Its input ends when it is to end: then it has a second to do so by itself.
// What it says of its faults goes to the log of this server, the last few lines of it, and to no agent: it may name whoever made it.

import { readFileSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { expendableChild } from '@leitbild/module-runtime'
import type { FileForm, Named, ProgramRuns } from '@leitbild/scenario'
import { hashOf, once, readFilesOf } from './engine-code.ts'
import type { ServerLimits } from './limits.ts'

const ENDS_WITHIN = 1000, LONGEST_LINE = 500, LAST_LINES = 5
/** Words that are not ours, for the log of this server: in one line, and no longer than that. */
export const oneLine = (words: string): string => words.slice(0, LONGEST_LINE).replaceAll(/\p{Cc}+/gu, ' ').trim()
export const noProgram = (file: string): string => `This server has no program "${file}".`
const none = (file: string): Error => new Error(noProgram(file))

const MEMORY = /^VmRSS:\s+(\d+) kB$/m, OVER = /^State:\s+[ZX]/m
/** The bytes that Linux says one process has in use, from its `status`: one that has ended has none. Undefined: it does not say. */
export const inStatus = (status: string): number | undefined => {
  const kilobytes = MEMORY.exec(status)?.[1]
  return kilobytes !== undefined ? 1024 * Number(kilobytes) : OVER.test(status) ? 0 : undefined
}
/** The same of every process in a list: of `tasklist` on Windows, else of `ps`. */
export const inList = (list: string, windows: boolean): Map<number, number> => new Map(list.split(/\r?\n/).flatMap(line => {
  // "name","id","session","number","81.234 K": how a number is written is the system's.
  const parts = windows ? line.split('","') : line.trim().split(/\s+/), id = Number(parts[windows ? 1 : 0]), digits = parts.at(-1)!.replace(/\D/g, '')
  return parts.length > 1 && id > 0 && digits !== '' ? [[id, 1024 * Number(digits)] as const] : []
}))
/** What the system says of the memory these processes have in use, in bytes: one that is gone has none, and one of which it says nothing is left out. */
export const memoryOf = async (ids: readonly number[]): Promise<ReadonlyMap<number, number>> => {
  if (process.platform === 'linux') return new Map(ids.flatMap(id => {
    try { const has = inStatus(readFileSync(`/proc/${id}/status`, 'utf8')); return has === undefined ? [] : [[id, has] as const] }
    catch (failure) { return ['ENOENT', 'ESRCH'].includes((failure as { code?: string }).code ?? '') ? [[id, 0] as const] : [] }
  }))
  const windows = process.platform === 'win32'
  const asked = Bun.spawn(windows ? ['tasklist', '/FO', 'CSV', '/NH'] : ['ps', '-axo', 'pid=,rss='], { stdout: 'pipe', stderr: 'ignore', windowsHide: true })
  const all = inList(await new Response(asked.stdout).text(), windows)
  // A list that says something says every process there is.
  return await asked.exited !== 0 || all.size === 0 ? new Map() : new Map(ids.map(id => [id, all.get(id) ?? 0]))
}

/** Refuses a name that leads out of the folder of the list that says it, or may: with ".." in it, or from a root. */
const staysIn = (name: string, file: string): void => {
  if (name.split(/[\\/]/).includes('..') || isAbsolute(name) || /^(?:[\\/]|[a-z]:)/i.test(name)) throw new Error(`"${name}" leads out of the folder of the program "${file}", or may.`)
}

/** `folder`: where programs lie; left out, there are none. `tell`: writes into the log of this server.
 *  `asks`: how the memory of processes is asked for. */
export const programsIn = (folder: string | undefined, tell: (words: string) => void, { programFileBytes: largest, programStartingBytes: starting }: Pick<ServerLimits, 'programFileBytes' | 'programStartingBytes'>, asks = memoryOf) => {
  /** What was last read of the memory of one, whether it was told that nothing is said of it, and whether it has said anything yet. */
  const running = new Map<number, ReturnType<typeof spawn> & { read?: number; unsaid?: true; hasAnswered?: true }>(), hashed = once(hashOf), listed = once(readFilesOf)
  /** The path of a file that is there with this checksum. */
  const held = async (file: string, checksum: string): Promise<{ readonly path: string; readonly is: Awaited<ReturnType<typeof stat>> & { size: number; mtimeMs: number } }> => {
    const path = folder === undefined ? undefined : resolve(folder, file)
    if (path === undefined || !path.startsWith(resolve(folder!) + sep)) throw none(file)
    const is = await stat(path).catch(() => undefined)
    if (!is?.isFile()) throw none(file)
    const has = `sha256:${await hashed(path, path, is)}`
    if (has !== checksum) throw new Error(`The program "${file}" on this server is not the one the definition names: it has the checksum ${has}, and ${checksum} is named.`)
    return { path, is }
  }
  /** Where a program lies that is there whole: with every file its list says, each with its checksum. */
  const whole = async ({ file, checksum, list }: FileForm): Promise<{ readonly path: string; readonly files?: Named<string> }> => {
    const { path, is } = await held(file, checksum)
    if (!list) return { path }
    const files = await listed(path, file, is), within = file.slice(0, file.lastIndexOf('/') + 1)
    for (const name of Object.keys(files)) staysIn(name, file)
    await Promise.all(Object.entries(files).map(([name, hash]) => held(within + name, `sha256:${hash}`)))
    return { path, files }
  }
  const find = async (program: FileForm, which: string | undefined): Promise<string> => {
    const { path, files } = await whole(program), { file } = program
    if (files === undefined) {
      if (which !== undefined && which !== file) throw new Error(`The program "${file}" is one file, and has no "${which}".`)
      return path
    }
    if (which === undefined || !Object.hasOwn(files, which)) throw new Error(`The list "${file}" of a program says no file "${which ?? ''}".`)
    return join(dirname(path), which)
  }
  return {
    /** Why this server has not got a program whole, or not the one that is named; undefined: it has. Nothing is started for it. */
    hasNot: (program: FileForm): Promise<string | undefined> => whole(program).then(() => undefined, failure => (failure as Error).message),
    start: async (program: FileForm, which: string | undefined, sent: readonly string[]): Promise<ProgramRuns> => {
      const path = await find(program, which), cwd = dirname(resolve(folder!, program.file)), child = (() => {
        try { return spawn(path, sent, cwd) } catch (failure) { throw new Error(`The program "${program.file}" does not run on this server: ${(failure as { code?: string }).code ?? 'it is no program here'}.`) }
      })()
      const known: NonNullable<ReturnType<typeof running.get>> = child
      running.set(child.pid, known)
      const said = lastLinesOf(child.stderr), out = child.stdout.getReader()
      const ended = (async () => {
        const code = await child.exited
        running.delete(child.pid)
        // What it said of its faults may still be on its way; another process it left behind may hold that way open for ever.
        const isWhole = await Promise.race([said.whole, Bun.sleep(ENDS_WITHIN).then(() => false)])
        const how = child.signalCode ? `by the signal ${child.signalCode}` : `with exit code ${code}`, last = said.last()
        if (last.length > 0 || !isWhole) tell(`the program "${program.file}" ended ${how}, and said last${isWhole ? '' : ', as far as it could be read'}: ${last.join(' | ') || 'nothing'}`)
        return how
      })()
      return {
        ended,
        send: async bytes => {
          // Of one that has just ended both may fail, each by itself: neither is left with nobody waiting for it.
          try { await Promise.all([(async () => child.stdin.write(bytes))(), (async () => child.stdin.flush())()]) } catch (failure) { await Promise.race([ended, Bun.sleep(ENDS_WITHIN)]); throw failure }
        },
        next: async () => {
          const { value, done } = await out.read()
          if (!done) { known.hasAnswered = true; return value }
          await ended
          return undefined
        },
        end: async () => {
          try { await child.stdin.end() } catch { /* It has ended already. */ }
          if (await Promise.race([child.exited, Bun.sleep(ENDS_WITHIN).then(() => 'still there' as const)]) === 'still there') child.kill('SIGKILL')
          await child.exited
        },
      }
    },
    /** A file that the list of a program says, for its engine to read: the bytes themselves are held to the checksum, each time. They lie in
     *  the memory of the server, and count there. */
    read: async ({ file, checksum, list }: FileForm, name: string): Promise<Uint8Array> => {
      const { path, is } = await held(file, checksum), of = `of the program "${file}"`
      staysIn(name, file)
      const files = list ? await listed(path, file, is) : {}, hash = Object.hasOwn(files, name) ? files[name] : undefined
      if (hash === undefined) throw new Error(list ? `The list ${of} says no file "${name}".` : `The program "${file}" is one file, and has no "${name}".`)
      const at = join(dirname(path), name), there = await stat(at).catch(() => undefined)
      if (!there?.isFile()) throw new Error(`This server has no file "${name}" ${of}.`)
      if (there.size > largest) throw new Error(`The file "${name}" ${of} has ${there.size} bytes, and an engine reads one of at most ${largest}.`)
      const bytes = await readFile(at), has = new Bun.CryptoHasher('sha256').update(bytes).digest('hex')
      if (has !== hash) throw new Error(`The file "${name}" ${of} on this server is not the one its list says: it has the checksum sha256:${has}, and sha256:${hash} is said.`)
      return new Uint8Array(bytes)
    },
    /** The bytes of memory that all that run have in use. Read when it is asked for: on Linux from /proc, elsewhere from another program. One that
     *  has not answered yet has little and soon takes much: it counts with at least what is set for that. One of which nothing is said counts with
     *  what was last read of it, and whoever runs the server is told. */
    memory: async (): Promise<number> => {
      const all = [...running], said = all.length === 0 ? new Map<number, number>() : await asks(all.map(([id]) => id))
      return all.reduce((sum, [id, child]) => {
        if (!running.has(id)) return sum
        const has = said.get(id)
        if (has !== undefined) child.read = has
        else if (!child.unsaid) child.unsaid = true, tell(`the system does not say how much memory the program with the process ${id} has in use: once it has answered it counts with ${child.read === undefined ? 'nothing, for nothing was read of it before' : `the ${child.read} bytes that were read last`}`)
        return sum + Math.max(child.read ?? 0, child.hasAnswered ? 0 : starting)
      }, 0)
    },
    /** The server ends: none is left behind. */
    end: (): void => { for (const child of running.values()) child.kill('SIGKILL') },
  }
}

const spawn = (path: string, sent: readonly string[], cwd: string) => {
  // Neither the keys of this server nor where its data lie: only what a system needs to run a program at all.
  const env = Object.fromEntries(['PATH', 'SystemRoot', 'TEMP', 'TMPDIR'].flatMap(name => (process.env[name] === undefined ? [] : [[name, process.env[name]!]])))
  return Bun.spawn(expendableChild([path, ...sent]), { cwd, env, stdin: 'pipe', stdout: 'pipe', stderr: 'pipe', windowsHide: true })
}
/** Reads all of it, and holds the last lines that say something. `whole`: kept at its end, with whether all of it was read. */
const lastLinesOf = (stream: ReadableStream<Uint8Array>) => {
  let line = '', last: string[] = []
  const held = (lines: readonly string[]): string[] => [...last, ...lines.map(oneLine).filter(one => one !== '')].slice(-LAST_LINES)
  const decoder = new TextDecoder()
  const whole = (async () => {
    for await (const bytes of stream) {
      const lines = (line + decoder.decode(bytes, { stream: true })).split(/\r?\n/)
      line = lines.pop()!.slice(-LONGEST_LINE)
      last = held(lines)
    }
    return true
  })().catch(() => false)
  return { whole, last: (): readonly string[] => held([line]) }
}
