// The programs that do the work of engines (32): found in one folder, held to their checksums, started and ended here, and their memory
// read. The session says when; an engine's code never starts one itself. The main thread owns each, also of an engine in a worker.
//
// In that folder a program lies as its definition names it: `ld01/unit-12/edition.json` with `list` says under "files" the SHA-256 of every
// file of that folder that belongs to it, and one of them is run. On Linux it must be allowed to run. It runs in the folder of the file
// that is named, and is told nothing of this server. Its input ends when it is to end: then it has a second to do so by itself.
// What it says of its faults goes to the log of this server, the last few lines of it, and to no agent: it may name whoever made it.

import { readFileSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { expendableChild } from '@leitbild/module-runtime'
import { type FileForm, type ProgramRuns } from '@leitbild/scenario'
import { hashOf, once, readFilesOf } from './engine-code.ts'

const ENDS_WITHIN = 1000, LONGEST_LINE = 500, LAST_LINES = 5
/** Words that are not ours, for the log of this server: in one line, and no longer than that. */
export const oneLine = (words: string): string => words.slice(0, LONGEST_LINE).replaceAll(/\p{Cc}+/gu, ' ').trim()
const none = (file: string): Error => new Error(`This server has no program "${file}".`)

/** What the system says of the memory these processes have in use, in bytes: one that is gone has none. */
const memoryOf = async (ids: readonly number[]): Promise<number> => {
  if (ids.length === 0) return 0
  if (process.platform === 'linux') return ids.reduce((sum, id) => {
    try { return sum + 1024 * Number(/^VmRSS:\s+(\d+) kB$/m.exec(readFileSync(`/proc/${id}/status`, 'utf8'))?.[1] ?? 0) } catch { return sum }
  }, 0)
  const windows = process.platform === 'win32'
  const said = await new Response(Bun.spawn(windows ? ['tasklist', '/FO', 'CSV', '/NH'] : ['ps', '-axo', 'pid=,rss='], { stdout: 'pipe', stderr: 'ignore', windowsHide: true }).stdout).text()
  return said.split(/\r?\n/).reduce((sum, line) => {
    // "name","id","session","number","81.234 K": how a number is written is the system's.
    const parts = windows ? line.split('","') : line.trim().split(/\s+/), id = Number(parts[windows ? 1 : 0])
    return ids.includes(id) ? sum + 1024 * Number(parts.at(-1)!.replace(/\D/g, '')) : sum
  }, 0)
}

/** `folder`: where programs lie; left out, there are none. `tell`: writes into the log of this server. */
export const programsIn = (folder: string | undefined, tell: (words: string) => void) => {
  const running = new Map<number, ReturnType<typeof spawn>>(), hashed = once(hashOf), listed = once(readFilesOf)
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
  const find = async ({ file, checksum, list }: FileForm, which: string | undefined): Promise<string> => {
    const { path, is } = await held(file, checksum)
    if (!list) {
      if (which !== undefined && which !== file) throw new Error(`The program "${file}" is one file, and has no "${which}".`)
      return path
    }
    const files = await listed(path, file, is), within = file.slice(0, file.lastIndexOf('/') + 1)
    if (which === undefined || !Object.hasOwn(files, which)) throw new Error(`The list "${file}" of a program says no file "${which ?? ''}".`)
    await Promise.all(Object.entries(files).map(([name, hash]) => held(within + name, `sha256:${hash}`)))
    return join(dirname(path), which)
  }
  return {
    start: async (program: FileForm, which: string | undefined, sent: readonly string[]): Promise<ProgramRuns> => {
      const path = await find(program, which), cwd = dirname(resolve(folder!, program.file)), child = (() => {
        try { return spawn(path, sent, cwd) } catch (failure) { throw new Error(`The program "${program.file}" does not run on this server: ${(failure as { code?: string }).code ?? 'it is no program here'}.`) }
      })()
      running.set(child.pid, child)
      const said = lastLinesOf(child.stderr), out = child.stdout.getReader()
      const ended = (async () => {
        const code = await child.exited
        running.delete(child.pid)
        // What it said of its faults may still be on its way; another process it left behind may hold that way open for ever.
        await Promise.race([said.whole, Bun.sleep(ENDS_WITHIN)])
        const how = child.signalCode ? `by the signal ${child.signalCode}` : `with exit code ${code}`, last = said.last()
        if (last.length > 0) tell(`the program "${program.file}" ended ${how}, and said last: ${last.join(' | ')}`)
        return how
      })()
      return {
        ended,
        send: async bytes => {
          try { child.stdin.write(bytes); await child.stdin.flush() } catch (failure) { await Promise.race([ended, Bun.sleep(ENDS_WITHIN)]); throw failure }
        },
        next: async () => {
          const { value, done } = await out.read()
          if (!done) return value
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
    /** The bytes of memory that all that run have in use. Read when it is asked for: on Linux from /proc, elsewhere from another program. */
    memory: (): Promise<number> => memoryOf([...running.keys()]),
    /** The server ends: none is left behind. */
    end: (): void => { for (const child of running.values()) child.kill('SIGKILL') },
  }
}

const spawn = (path: string, sent: readonly string[], cwd: string) => {
  // Neither the keys of this server nor where its data lie: only what a system needs to run a program at all.
  const env = Object.fromEntries(['PATH', 'SystemRoot', 'TEMP', 'TMPDIR'].flatMap(name => (process.env[name] === undefined ? [] : [[name, process.env[name]!]])))
  return Bun.spawn(expendableChild([path, ...sent]), { cwd, env, stdin: 'pipe', stdout: 'pipe', stderr: 'pipe', windowsHide: true })
}
/** Reads all of it, and holds the last lines that say something. */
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
  })().catch(() => undefined)
  return { whole, last: (): readonly string[] => held([line]) }
}
