// What an engine works out of its large files, once for every session. It depends on the files and on what is asked, and on nothing
// else: no session, no component, no time. An engine writes it in a file `from-files.ts` in its folder:
//
//   export const fromFiles = async ({ file }: Files) => {
//     const country = countryOf(await file('rails.json'))          // made once, and held
//     return ({ from, to }: Trip) => tripIn(country, from, to)     // plain data, or a refusal
//   }
//
// and asks with `await askFiles(read, fromFiles, { from, to })` when it starts, computes or carries out. The session server does it in one
// worker for all sessions (`session-server/on-files.ts`). With no server, as in a test, it is done here.

import { createHash } from 'node:crypto'
import type { Data, FileForm, Later, Named, Read, Refusal } from '@leitbild/scenario'

/** The files that the engine's definition names, and no others. */
export type Files = Pick<Read, 'files' | 'file'>
/** What is given back answers what is asked, with plain data: it comes out of a worker as a copy. */
export type FromFiles<Asks, Gives extends object> = (files: Files) => Later<(asked: Asks) => Later<Gives | Refusal>>

/** Where a server hangs its own way of asking on what an engine reads. */
export const BY_SERVER = Symbol.for('leitbild: asked of the files')
export type ByServer = { readonly [BY_SERVER]?: (asked: Named<Data>) => Promise<object> }

/** Each file with its checksum, as a definition names it. */
export const formsOf = ({ files, file }: Files): Promise<readonly FileForm[]> =>
  Promise.all(files.map(async name => ({ file: name, checksum: `sha256:${createHash('sha256').update(await file(name)).digest('hex')}` })))

type Held = { readonly edition: string; readonly answers: Promise<(asked: never) => Later<object>> }
/** What was made here, of the last edition of the files. */
const here = new WeakMap<object, Held>()

/** The answer, or the refusal that `fromFiles` gives; it fails where `fromFiles` fails. */
export const askFiles = async <Asks extends Named<Data>, Gives extends object>(read: Read, fromFiles: FromFiles<Asks, Gives>, asked: Asks): Promise<Gives | Refusal> => {
  const byServer = (read as ByServer)[BY_SERVER]
  if (byServer !== undefined) return await byServer(asked) as Gives | Refusal
  const edition = JSON.stringify(await formsOf(read))
  let held = here.get(fromFiles)
  if (held?.edition !== edition) {
    held = { edition, answers: (async () => fromFiles({ files: read.files, file: name => read.file(name) }))() }
    here.set(fromFiles, held)
  }
  const answers = await held.answers.catch((failure: unknown) => { here.delete(fromFiles); throw failure })
  // Copied, as it is on its way out of a worker: what is no plain data fails here too.
  return structuredClone(await answers(structuredClone(asked) as never)) as Gives | Refusal
}
