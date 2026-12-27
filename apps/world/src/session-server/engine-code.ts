// The code of engines, found by the name of its folder, and the files engines read.
// `engines/sea/engine.ts` is the code "sea", and what it exports as `engine` is the engine's code. No list says which there are.

import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type EngineCode, type FileForm, type Named, isPart } from '@leitbild/scenario'

/** The code by its name. It is loaded when a session first starts an engine with it; code that cannot be loaded has failed, and that engine stands (37). */
export const engineCodeIn = async (folder: string): Promise<Named<EngineCode>> => {
  const found: { [name: string]: EngineCode } = {}
  for await (const path of new Bun.Glob('*/engine.ts').scan({ cwd: folder })) {
    const name = path.split(/[\\/]/)[0]!
    if (!isPart(name)) throw new Error(`the folder ${name} in ${folder} is no name of code: small letters, digits, and inside it single spaces and hyphens`)
    found[name] = async read => {
      const { engine } = await import(pathToFileURL(resolve(folder, path)).href) as { readonly engine?: EngineCode }
      if (engine === undefined) throw new Error(`${name}/engine.ts exports no "engine"`)
      return engine(read)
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
