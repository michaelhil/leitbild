// The code of engines, found by the name of its folder, and the files engines read.
// `engines/sea/engine.ts` is the code "sea", and what it exports as `engine` is the engine's code. No list says which there are.

import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { open, readFile, stat } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type Engine, type EngineCode, type FileForm, type Named, type PartOfFile, type Read, isPart, isRefusal, partOf } from '@leitbild/scenario'
import { OWN_PROGRAMS } from '../engines/own-programs.ts'
import { type Reads, type Room, codeInOneWorker, codeInWorker } from './in-worker.ts'
import type { ServerLimits } from './limits.ts'
import { type OnFiles, askingOn, heldTo } from './on-files.ts'
import type { OwnProgramsHere } from './own-programs.ts'

/** From how many real seconds on, and how often at most, it is told that an engine worked and let nothing else run. */
const HELD = 0.25, TOLD_EVERY = 60
/** All sessions are computed by one processor. An engine in a worker of its own holds up only its own session, and so does one whose work
 *  another program does. One that works here holds up every session and every look, and nothing can stop it meanwhile: whoever runs the server is told. */
const watched = (name: string, tell: (words: string) => void): ((engine: Engine) => Engine) => {
  let told = -Infinity
  return engine => ({
    ...engine,
    compute: (to, read) => {
      const began = performance.now()
      try { return engine.compute(to, read) } finally {
        const now = performance.now(), took = (now - began) / 1000
        if (took >= HELD && now - told >= TOLD_EVERY * 1000) told = now, tell(`the engine ${read.engine} with the code "${name}" worked for ${took.toFixed(1)} seconds without a pause, and held up every session; a file in-a-worker.md in its folder gives it a worker of its own`)
      }
    },
  })
}

/** The engine, with what it reads as `reads` makes it. */
const reading = (engine: Engine, reads: Reads): Engine => ({
  ...engine, compute: (to, read) => engine.compute(to, reads(read)),
  ...(engine.carryOut && { carryOut: (request, read) => engine.carryOut!(request, reads(read)) }),
  ...(engine.carries && { carries: read => engine.carries!(reads(read)) }),
  end: async () => { try { await engine.end?.() } finally { reads.gone?.() } },
})

/** The code by its name; `work` does what it works out of its large files, and `own` holds the programs that code starts by itself to the server's numbers. It is loaded when a session first starts an engine with it; code that cannot be loaded has failed, and that engine stands (37). */
export const engineCodeIn = async (folder: string, limits: Pick<ServerLimits, 'engineHas' | 'engineHasToBegin'>, tell: (words: string) => void, work: OnFiles, own: OwnProgramsHere): Promise<Named<EngineCode>> => {
  const found: { [name: string]: EngineCode } = {}, common: Room = {}
  for await (const path of new Bun.Glob('*/engine.ts').scan({ cwd: folder })) {
    const name = path.split(/[\\/]/)[0]!
    if (!isPart(name)) throw new Error(`the folder ${name} in ${folder} is no name of code: small letters, digits, and inside it single spaces and hyphens`)
    const large = resolve(folder, name, 'from-files.ts'), ofFiles = askingOn(work, existsSync(large) ? pathToFileURL(large).href : undefined)
    const asking = (): Reads => {
      const files = ofFiles(), its = own.forOne()
      return Object.assign((read: Read) => Object.defineProperty(files(read), OWN_PROGRAMS, { value: its, enumerable: true }), { gone: its.gone })
    }
    // Less than an engine has: a session is told in time that its engine is started again.
    const isWithOthers = existsSync(join(folder, name, 'with-others-in-one-worker.md'))
    if (isWithOthers || existsSync(join(folder, name, 'one-for-all-sessions.md'))) { found[name] = codeInOneWorker(pathToFileURL(resolve(folder, path)).href, limits.engineHas * 0.8, asking, limits.engineHasToBegin, isWithOthers ? common : undefined); continue }
    if (existsSync(join(folder, name, 'in-a-worker.md'))) { found[name] = codeInWorker(pathToFileURL(resolve(folder, path)).href, limits.engineHas, asking, limits.engineHasToBegin); continue }
    const watches = watched(name, tell)
    let isRead = false
    const loads = async (): Promise<boolean> => {
      if (isRead) return false
      await import(pathToFileURL(resolve(folder, path)).href).catch(() => undefined)
      return isRead = true
    }
    found[name] = Object.assign(async (read: Read) => {
      const { engine } = await import(pathToFileURL(resolve(folder, path)).href) as { readonly engine?: EngineCode }
      if (engine === undefined) throw new Error(`${name}/engine.ts exports no "engine"`)
      const reads = asking(), started = await engine(reads(read))
      return isRefusal(started) ? started : watches(reading(started, reads))
    }, { loads })
  }
  return found
}

/** Where the definitions lie: those of each engine in its folder, and the scenarios beside the engines. A folder that is not there has none. */
export const definitionsBeside = (source: string, code: Named<EngineCode>): string[] =>
  [...Object.keys(code).map(name => join(source, 'engines', name, 'definitions')), join(source, 'scenarios')].filter(folder => existsSync(folder))

const inFolder = (folder: string, file: string, whose: string): string => {
  const path = resolve(folder, file)
  if (!path.startsWith(resolve(folder) + sep)) throw new Error(`"${file}" leads out of ${whose}`)
  return path
}
/** The SHA-256 of a file in hex. It goes through in pieces: no file is held whole for it. */
export const hashOf = async (path: string): Promise<string> => {
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(path)) hash.update(bytes as Uint8Array)
  return hash.digest('hex')
}
/** The files a list says, by name, with the SHA-256 of each in hex. */
export const readFilesOf = async (path: string, list: string): Promise<Named<string>> => {
  let files: unknown
  try { files = (JSON.parse(await readFile(path, 'utf8')) as { files?: unknown } | null)?.files } catch { throw new Error(`the list "${list}" is no JSON`) }
  if (typeof files !== 'object' || files === null || Array.isArray(files) || !Object.values(files).every(hash => typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash)))
    throw new Error(`the list "${list}" does not say under "files" the SHA-256 of each file by its name, in 64 small hex digits`)
  return files as Named<string>
}
/** The same, and every one of them must be there. */
const readList = async (path: string, list: string): Promise<Named<string>> => {
  const files = await readFilesOf(path, list)
  await Promise.all(Object.keys(files).map(async name => {
    const at = inFolder(dirname(path), name, `the folder of the list "${list}"`)
    if (at === path) throw new Error(`the list "${list}" names itself`)
    if (!(await stat(at).catch(() => undefined))?.isFile()) throw new Error(`the list "${list}" says the file "${name}", and it is not there`)
  }))
  return files
}
/** Does what costs much once for each file as long as it lies there unchanged, and again after it failed. */
export const once = <T>(does: (path: string, name: string) => Promise<T>) => {
  const held = new Map<string, { readonly size: number; readonly time: number; readonly made: Promise<T> }>()
  return async (path: string, name: string, { size, mtimeMs: time }: { readonly size: number; readonly mtimeMs: number }): Promise<T> => {
    let one = held.get(path)
    if (one === undefined || one.size !== size || one.time !== time) {
      const now = one = { size, time, made: does(path, name) }
      held.set(path, now)
      now.made.catch(() => { if (held.get(path) === now) held.delete(path) })
    }
    return one.made
  }
}

/** Reads a file that an engine's definition names, from the first folder that has it with this checksum, or one of those that a list says.
 *  Any other edition is not given (29, 112). A file is held to its checksum whole before the first part of it is given, once in a server's run. */
export const filesIn = (folders: readonly string[]) => {
  const hashed = once(hashOf), listed = once(readList)
  type There = { readonly path: string; readonly is: { readonly size: number; readonly mtimeMs: number } }
  const thereAt = async (path: string, checksum: string): Promise<There | 'another' | undefined> => {
    const is = await stat(path).catch(() => undefined)
    return !is?.isFile() ? undefined : `sha256:${await hashed(path, path, is)}` === checksum ? { path, is } : 'another'
  }
  const not = (file: string, checksum: string, there: boolean): Error =>
    new Error(there ? `the file "${file}" is there with another checksum than ${checksum}` : `there is no file "${file}"`)
  const find = async ({ file, checksum }: FileForm): Promise<There> => {
    let another = false
    for (const folder of folders) {
      const there = await thereAt(inFolder(folder, file, 'the folder of files'), checksum)
      if (there === 'another') another = true
      else if (there !== undefined) return there
    }
    throw not(file, checksum, another)
  }
  return async (named: FileForm, { from, to, listed: name }: PartOfFile = {}): Promise<Uint8Array> => {
    let there = await find(named), { file } = named
    const files = named.list ? await listed(there.path, file, there.is) : undefined
    if (name !== undefined) {
      const hash = files !== undefined && Object.hasOwn(files, name) ? files[name] : undefined, path = join(dirname(there.path), name)
      if (hash === undefined) throw new Error(`the list "${file}" says no file "${name}"`)
      const one = await thereAt(path, `sha256:${hash}`)
      file = `${file.slice(0, file.lastIndexOf('/') + 1)}${name}`
      if (one === undefined || one === 'another') throw not(file, `sha256:${hash}`, one === 'another')
      there = one
    }
    const [first, end] = partOf(file, there.is.size, from, to), bytes = new Uint8Array(end - first), opened = await open(there.path)
    try {
      for (let at = 0; at < bytes.length;) {
        const { bytesRead } = await opened.read(bytes, at, bytes.length - at, first + at)
        if (bytesRead === 0) throw new Error(`the file "${file}" became shorter while it was read`)
        at += bytesRead
      }
    } finally { await opened.close() }
    if (name === undefined) heldTo.set(bytes, named)
    return bytes
  }
}
