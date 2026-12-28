// Where conversations are kept: one file for each, in a folder for each person. A conversation that has ended is gone.

import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isPart } from '@leitbild/scenario'
import type { Conversation } from './form.ts'

export type Kept = {
  /** One that cannot be read is told to whoever runs the program and left out here. */
  all(person: string): Promise<readonly Conversation[]>
  one(person: string, name: string): Promise<Conversation | undefined>
  put(conversation: Conversation): Promise<void>
  away(person: string, name: string): Promise<void>
}
/** The name of a conversation: eight small letters and digits. Nothing else is ever looked for on disk. */
const NAME = /^[a-z0-9]{8}$/
export const newName = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => '0123456789abcdefghjkmnpqrstvwxyz'[byte & 31]).join('')

const isMissing = (x: unknown): boolean => (x as { readonly code?: string }).code === 'ENOENT'

export const keptIn = (folder: string, tell: (words: string) => void): Kept => {
  const ofPerson = (person: string): string => {
    if (!isPart(person)) throw new Error('the name of a person is one part of a name')
    return join(folder, person)
  }
  const read = async (person: string, name: string): Promise<Conversation | undefined> => {
    try {
      const it = JSON.parse(await readFile(join(ofPerson(person), `${name}.json`), 'utf8')) as Conversation
      if (it?.name !== name || it.person !== person || !Array.isArray(it.said)) throw new Error('it is no conversation')
      return it
    } catch (x) { if (isMissing(x)) return undefined; throw x }
  }
  /** One thing at a time with one conversation: Windows does not let a file be replaced while it is being read. */
  const last = new Map<string, Promise<unknown>>()
  const inTurn = <T>(name: string, does: () => Promise<T>): Promise<T> => {
    const now = (last.get(name) ?? Promise.resolve()).then(does), quiet = now.catch(() => undefined).then(() => { if (last.get(name) === quiet) last.delete(name) })
    last.set(name, quiet)
    return now
  }
  return {
    all: async person => {
      let files: string[]
      try { files = await readdir(ofPerson(person)) } catch (x) { if (isMissing(x)) return []; throw x }
      const names = files.filter(file => file.endsWith('.json')).map(file => file.slice(0, -5)).filter(name => NAME.test(name))
      const found = await Promise.all(names.map(name => inTurn(name, () => read(person, name)).catch(x => { tell(`the conversation ${name} cannot be read, and is left as it is: ${String(x)}`); return undefined })))
      return found.filter(one => one !== undefined)
    },
    one: async (person, name) => (NAME.test(name) ? inTurn(name, () => read(person, name)) : undefined),
    put: conversation => inTurn(conversation.name, async () => {
      const of = ofPerson(conversation.person), file = join(of, `${conversation.name}.json`)
      await mkdir(of, { recursive: true })
      await writeFile(`${file}.new`, `${JSON.stringify(conversation, null, 1)}\n`, { mode: 0o600 })
      await rename(`${file}.new`, file)
    }),
    away: async (person, name) => { if (NAME.test(name)) await inTurn(name, () => rm(join(ofPerson(person), `${name}.json`), { force: true })) },
  }
}
