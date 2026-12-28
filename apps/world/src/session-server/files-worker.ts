// The other side of `on-files.ts`: it reads the files, holds what an engine's `from-files.ts` makes of them, and answers.

import { type Data, type Later, type Named, inList } from '@leitbild/scenario'
import type { FromFiles } from '../engines/ask-files.ts'
import { filesIn } from './engine-code.ts'
import type { FromFilesWorker, ToFilesWorker } from './on-files.ts'

type Answers = (asked: Named<Data>) => Later<object>
/** By the code and the files with their checksums; the one asked for last stands last. */
const all = new Map<string, Answers>()
const made = async ({ path, files, folders }: ToFilesWorker): Promise<Answers> => {
  const { fromFiles } = await import(path) as { readonly fromFiles?: FromFiles<Named<Data>, object> }
  if (fromFiles === undefined) throw new Error('its from-files.ts exports no "fromFiles"')
  const reads = filesIn(folders)
  return fromFiles({
    files: files.map(one => one.file),
    file: async (name, from, to) => {
      const named = files.find(one => one.file === name) ?? files.find(one => inList(one, name) !== undefined)
      if (named === undefined) throw new Error(`its definition names no file "${name}"`)
      const listed = inList(named, name)
      return reads(named, { ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }), ...(listed === undefined ? {} : { listed }) })
    },
  })
}
self.onmessage = async ({ data }: MessageEvent<ToFilesWorker>) => {
  const name = JSON.stringify([data.path, data.files])
  try {
    let answers = all.get(name)
    all.delete(name)
    if (answers === undefined) {
      // Room is made first: what goes does not lie beside what comes.
      while (all.size >= data.held) all.delete(all.keys().next().value!)
      answers = await made(data)
    }
    all.set(name, answers)
    postMessage({ gave: await answers(data.asked) } satisfies FromFilesWorker)
  } catch (failure) { postMessage({ failed: failure instanceof Error ? failure.message : String(failure) } satisfies FromFilesWorker) }
}
