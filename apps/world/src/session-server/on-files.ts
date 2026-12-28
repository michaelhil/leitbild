// One worker for the whole server, in which an engine's code works on its large files once for all sessions (`engines/ask-files.ts`).
// It starts when somebody first asks, does one thing after the other, and is ended when nobody has asked for a time. What it made of the
// files goes with it, and is made again when it is asked for again.

import type { Data, FileForm, Named, Read } from '@leitbild/scenario'
import { BY_SERVER, type ByServer } from '../engines/ask-files.ts'

/** `path`: the engine's `from-files.ts`. `files`: those its definition names, each with its checksum. */
export type AskedOfFiles = { readonly path: string; readonly files: readonly FileForm[]; readonly asked: Named<Data> }
/** `folders`: where files lie. `held`: how many things made of files are held at once. */
export type ToFilesWorker = AskedOfFiles & { readonly folders: readonly string[]; readonly held: number }
export type FromFilesWorker = { readonly gave: object } | { readonly failed: string }

/** `has`: real seconds for one answer, from when its turn comes. `letGo`: real seconds after which, with nobody asking, the worker ends. */
export type OnFilesGiven = { readonly folders: readonly string[]; readonly has: number; readonly held: number; readonly letGo: number; readonly tell: (words: string) => void }
type Waits = { readonly of: AskedOfFiles; readonly told: (gave: object) => void; readonly failed: (failure: Error) => void }

export const onFiles = ({ folders, has, held, letGo, tell }: OnFilesGiven) => {
  const row: Waits[] = []
  let worker: Worker | undefined, now: Waits | undefined, clock: ReturnType<typeof setTimeout> | undefined
  const end = (): void => { clearTimeout(clock); const was = worker; worker = undefined; was?.terminate() }
  /** It is ended for the one it works for, who is told why. Those that wait get a new one. */
  const stop = (why: string): void => {
    const was = now
    end(); now = undefined
    tell(`the worker that works on files was stopped${was === undefined ? '' : ` at ${was.of.path}`}: ${why}`)
    was?.failed(new Error(why))
    next()
  }
  const opened = (): Worker => {
    const own = new Worker(new URL('./files-worker.ts', import.meta.url).href)
    // What a worker says that was ended meanwhile is of nobody any more.
    own.onmessage = ({ data }: MessageEvent<FromFilesWorker>) => {
      if (own !== worker || now === undefined) return
      const was = now
      now = undefined
      if ('failed' in data) was.failed(new Error(data.failed)); else was.told(data.gave)
      next()
    }
    own.onerror = failure => { if (own === worker) stop(`it failed: ${failure.message}`) }
    own.addEventListener('close', () => { if (own === worker) stop('it ended by itself') })
    return own
  }
  const next = (): void => {
    if (now !== undefined) return
    clearTimeout(clock)
    now = row.shift()
    if (now !== undefined) {
      worker ??= opened()
      clock = setTimeout(() => stop(`what it works out of its files was not done within ${has} seconds`), has * 1000)
      worker.postMessage({ ...now.of, folders, held } satisfies ToFilesWorker)
    } else if (worker !== undefined) {
      clock = setTimeout(end, letGo * 1000)
      clock.unref()
    }
  }
  return {
    /** Fails where the code fails, is not done in time, or takes the worker with it. */
    ask: async (of: AskedOfFiles): Promise<object> => {
      const copy = structuredClone(of)
      return new Promise<object>((told, failed) => { row.push({ of: copy, told, failed }); next() })
    },
    /** Whether the worker is there, and holds what it made. */
    get runs(): boolean { return worker !== undefined },
    /** The server stops: nobody is answered any more. */
    end: (): void => {
      end()
      for (const one of [...(now === undefined ? [] : [now]), ...row.splice(0)]) one.failed(new Error('the server stops'))
      now = undefined
    },
  }
}
export type OnFiles = ReturnType<typeof onFiles>

/** Of what was read of a file: how the definition names that file, and so to which checksum it was held. Whoever reads files writes it. */
export const heldTo = new WeakMap<Uint8Array, FileForm>()
/** The files of an engine as its definition names them. Of each no byte is read, which holds it to its checksum all the same. */
const formsOf = ({ files, file }: Read): Promise<readonly FileForm[]> => Promise.all(files.map(async name => {
  const form = heldTo.get(await file(name, 0, 0))
  if (form === undefined) throw new Error(`whoever read the file "${name}" does not say to which checksum it was held`)
  return form
}))

/** What one engine reads, and on it the way to ask the worker. `path`: its `from-files.ts`; left out: its folder has none. Its files
 *  are asked for here once, for their checksums: they are those of its definition as long as it runs. */
export const askingOn = (work: OnFiles, path: string | undefined) => (): ((read: Read) => Read) => {
  let forms: ReturnType<typeof formsOf> | undefined
  return read => {
    const ask = async (asked: Named<Data>): Promise<object> => {
      if (path === undefined) throw new Error('it asks of its files, and its folder has no from-files.ts')
      forms ??= formsOf(read)
      const files = await forms.catch((failure: unknown) => { forms = undefined; throw failure })
      return work.ask({ path, files, asked })
    }
    // Copied as it is described: some of what is read is worked out only when it is read.
    return Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(read), [BY_SERVER]: { value: ask, enumerable: true } }) as Read & ByServer
  }
}
