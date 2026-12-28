// The code of engines, found by the name of its folder, and the files engines read.
// `engines/sea/engine.ts` is the code "sea", and what it exports as `engine` is the engine's code. No list says which there are.

import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type Engine, type EngineCode, type FileForm, type Named, type Read, isPart, isRefusal } from '@leitbild/scenario'
import { codeInWorker } from './in-worker.ts'
import { type OnFiles, askingOn } from './on-files.ts'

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
const reading = (engine: Engine, reads: (read: Read) => Read): Engine => ({
  ...engine, compute: (to, read) => engine.compute(to, reads(read)),
  ...(engine.carryOut && { carryOut: (request, read) => engine.carryOut!(request, reads(read)) }),
  ...(engine.carries && { carries: read => engine.carries!(reads(read)) }),
})

/** The code by its name; `work` does what it works out of its large files. It is loaded when a session first starts an engine with it; code that cannot be loaded has failed, and that engine stands (37). */
export const engineCodeIn = async (folder: string, engineHas: number, tell: (words: string) => void, work: OnFiles): Promise<Named<EngineCode>> => {
  const found: { [name: string]: EngineCode } = {}
  for await (const path of new Bun.Glob('*/engine.ts').scan({ cwd: folder })) {
    const name = path.split(/[\\/]/)[0]!
    if (!isPart(name)) throw new Error(`the folder ${name} in ${folder} is no name of code: small letters, digits, and inside it single spaces and hyphens`)
    const large = resolve(folder, name, 'from-files.ts'), asking = askingOn(work, existsSync(large) ? pathToFileURL(large).href : undefined)
    if (existsSync(join(folder, name, 'in-a-worker.md'))) { found[name] = codeInWorker(pathToFileURL(resolve(folder, path)).href, engineHas, asking); continue }
    const watches = watched(name, tell)
    found[name] = async read => {
      const { engine } = await import(pathToFileURL(resolve(folder, path)).href) as { readonly engine?: EngineCode }
      if (engine === undefined) throw new Error(`${name}/engine.ts exports no "engine"`)
      const reads = asking(), started = await engine(reads(read))
      return isRefusal(started) ? started : watches(reading(started, reads))
    }
  }
  return found
}

/** Where the definitions lie: those of each engine in its folder, and the scenarios beside the engines. A folder that is not there has none. */
export const definitionsBeside = (source: string, code: Named<EngineCode>): string[] =>
  [...Object.keys(code).map(name => join(source, 'engines', name, 'definitions')), join(source, 'scenarios')].filter(folder => existsSync(folder))

/** Reads a file that an engine's definition names, from the first folder that has it with this checksum. Any other edition is not given (29, 112). */
export const filesIn = (folders: readonly string[]) => async ({ file, checksum }: FileForm): Promise<Uint8Array> => {
  let there = false
  for (const folder of folders) {
    const path = resolve(folder, file)
    if (!path.startsWith(resolve(folder) + sep)) throw new Error(`"${file}" leads out of the folder of files`)
    const bytes = await readFile(path).catch(() => undefined)
    if (bytes === undefined) continue
    there = true
    if (`sha256:${createHash('sha256').update(bytes).digest('hex')}` === checksum) return bytes
  }
  throw new Error(there ? `the file "${file}" is there with another checksum than ${checksum}` : `there is no file "${file}"`)
}
