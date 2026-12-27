// Which AI has which role in which session, and for whom: written on disk, so that a program that ended hard knows, started anew, which
// roles are still taken by AIs nobody runs. No proof is written: to let such a role go, the AI is let in anew.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export type Taken = { readonly session: string; readonly role: string; readonly name: string; readonly for: string }
export type WrittenDown = {
  /** What was written when the program started. */
  readonly before: readonly Taken[]
  /** Written when this is done: before the role is taken, so that nothing is taken that is not written. */
  put(taken: Taken): Promise<void>
  /** The role is free, or was never taken. */
  away(taken: Taken): Promise<void>
}
export const isSame = (a: Taken, b: Taken): boolean => a.session === b.session && a.role === b.role && a.name === b.name

const NAMES = ['session', 'role', 'name', 'for'] as const
const read = async (path: string): Promise<readonly Taken[]> => {
  let text: string
  try { text = await readFile(path, 'utf8') } catch (x) { if ((x as { readonly code?: string }).code === 'ENOENT') return []; throw x }
  const all: unknown = JSON.parse(text)
  if (!Array.isArray(all) || !all.every(one => typeof one === 'object' && one !== null && NAMES.every(name => typeof one[name] === 'string'))) throw new Error(`${path} does not say which AIs have roles; it is left as it is`)
  return all as Taken[]
}
/** In a file of its own. A file that cannot be read is an error, and it is left as it is. */
export const writtenIn = async (path: string): Promise<WrittenDown> => {
  const before = await read(path)
  let now = before, last: Promise<void> = Promise.resolve()
  const write = (next: readonly Taken[]): Promise<void> => {
    now = next
    const does = async (): Promise<void> => {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(`${path}.new`, `${JSON.stringify(next, null, 1)}\n`, { mode: 0o600 })
      await rename(`${path}.new`, path)
    }
    const done = last.then(does)
    last = done.catch(() => undefined)
    return done
  }
  return {
    before,
    put: taken => write([...now.filter(one => !isSame(one, taken)), taken]),
    away: taken => (now.some(one => isSame(one, taken)) ? write(now.filter(one => !isSame(one, taken))) : last),
  }
}
