// Definitions on disk. People's lie in a list of folders and are read when the server starts; what sessions and agents keep, a
// session that rests, and every number of every definition lie in the data folder: `<data>/definitions/pwr/pump#3.json`, in the one form.
// Everything in the data folder has its number in its name, so an earlier number is there for whatever still names it (8, 74).

import { mkdir, readFile, rename, rm, stat, utimes } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { type Definition, type Definitions, checkDefinition, readDefinitionName } from '@leitbild/scenario'

/** The package's port, and what whoever holds sessions needs beside it: to find definitions. */
export type DefinitionsHeld = Definitions & {
  /** The name with its number under which an agent finds it. Undefined: no such definition, or it was taken away. */
  find(name: string): string | undefined
  /** The names, with numbers, of the definition `under` and of all that is filed under it, in order: the newest of each, or `every` number. "" is all. */
  names(under: string, every?: true): readonly string[]
  /** When a definition was last written, in milliseconds since 1970. */
  writtenAt(name: string): Promise<number>
  /** Clears away what was taken away more than so many seconds ago and nothing kept or resting names any more. */
  clear(seconds: number): Promise<void>
}

const GONE = '.gone'
const byPeople = (name: string): boolean => !/^(session|agent)(\/|$)/.test(name)
/** A session at rest: `session/` and its name, and nothing more. */
const isSession = (name: string): boolean => /^session\/[^/]+$/.test(name)
const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

export const definitionsOnDisk = async (data: string, folders: readonly string[]): Promise<DefinitionsHeld> => {
  const root = join(data, 'definitions'), pathOf = (full: string, gone = ''): string => join(root, `${full}${gone}.json`)
  /** The numbers of each name that are there, lowest first; those taken away and still held; and people's definitions as they are now. */
  const numbers = new Map<string, number[]>(), gone = new Set<string>(), now = new Set<string>(), read = new Map<string, Definition>()
  await mkdir(root, { recursive: true })
  for await (const path of new Bun.Glob('**/*.json').scan({ cwd: root })) {
    const full = path.replaceAll('\\', '/').slice(0, -'.json'.length), away = full.endsWith(GONE), name = readDefinitionName(away ? full.slice(0, -GONE.length) : full)
    if (name?.number === undefined) throw new Error(`${join(root, path)} is not named as a definition with its number`)
    if (away) gone.add(`${name.name}#${name.number}`)
    else numbers.set(name.name, [...(numbers.get(name.name) ?? []), name.number].sort((a, b) => a - b))
  }

  const newest = (name: string): number | undefined => (byPeople(name) && !now.has(name) ? undefined : numbers.get(name)?.at(-1))
  const load = async (full: string): Promise<Definition> => {
    const held = read.get(full)
    if (held !== undefined) return held
    const checked = checkDefinition(JSON.parse(await readFile(pathOf(full, gone.has(full) ? GONE : ''), 'utf8')))
    if (checked.faults !== undefined) throw new Error(`the definition ${full} on this server is refused: ${checked.faults.map(fault => `${fault.in}: ${fault.why}`).join('; ')}`)
    // What people wrote does not change under its number and is read often; what is kept may be large and is read seldom.
    if (byPeople(full)) read.set(full, checked.data)
    return checked.data
  }
  const write = async (definition: Definition): Promise<string> => {
    const name = readDefinitionName(definition.name)!.name, held = numbers.get(name) ?? []
    // MODEL: 8 gives what is written again the next number. A session at rest is written over: it is that session, and no earlier one is ever named.
    const last = Math.max(0, ...held, ...[...gone].flatMap(full => { const away = readDefinitionName(full)!; return away.name === name ? [away.number!] : [] }))
    const number = isSession(name) ? 1 : last + 1, full = `${name}#${number}`, path = pathOf(full)
    if (!held.includes(number)) numbers.set(name, [...held, number])
    await mkdir(dirname(path), { recursive: true })
    // Written beside it and then put in its place: a server that fails here leaves the one before whole.
    await Bun.write(`${path}.new`, JSON.stringify({ ...definition, name: full }))
    await rename(`${path}.new`, path)
    return full
  }
  const names: DefinitionsHeld['names'] = (under, every) =>
    [...numbers.keys()].filter(name => (under === '' || name === under || name.startsWith(`${under}/`)) && newest(name) !== undefined).sort(inOrder)
      .flatMap(name => (every ? numbers.get(name)! : [newest(name)!]).map(number => `${name}#${number}`))

  const faults: string[] = []
  for (const folder of folders) for await (const path of new Bun.Glob('**/*.{json,toml}').scan({ cwd: folder })) {
    const file = join(folder, path), raw = await readFile(file, 'utf8')
    let said: unknown
    try { said = path.endsWith('.toml') ? Bun.TOML.parse(raw) : JSON.parse(raw) } catch (failure) { faults.push(`${file}: ${String(failure)}`); continue }
    const { data: definition, faults: wrong } = checkDefinition(said)
    if (definition === undefined) { faults.push(...wrong.map(fault => `${file}: ${fault.in}: ${fault.why}`)); continue }
    const { name, number } = readDefinitionName(definition.name)!
    if (number !== undefined || !byPeople(name)) faults.push(`${file}: a file that people write says a name for all, with no number`)
    else if (now.has(name)) faults.push(`${file}: the definition ${name} is written in two files`)
    else {
      now.add(name)
      const before = numbers.get(name)?.at(-1), full = `${name}#${before}`
      if (before === undefined || JSON.stringify(await load(full)) !== JSON.stringify({ ...definition, name: full })) await write(definition)
    }
  }
  if (faults.length > 0) throw new Error(`definitions are refused:\n${faults.map(fault => `  ${fault}`).join('\n')}`)

  return {
    write, names,
    read: async name => {
      const asked = readDefinitionName(name), number = asked && (asked.number ?? newest(asked.name)), full = `${asked?.name}#${number}`
      return number !== undefined && (gone.has(full) || numbers.get(asked!.name)?.includes(number)) ? load(full) : undefined
    },
    find: name => {
      const asked = readDefinitionName(name), number = asked && (asked.number ?? newest(asked.name))
      return number !== undefined && newest(asked!.name) !== undefined && numbers.get(asked!.name)!.includes(number) ? `${asked!.name}#${number}` : undefined
    },
    // With a number: that one, as an agent takes it away; it is held for whatever still names it (88, 74). With none: every number and all
    // that is filed under it.
    takeAway: async name => {
      const asked = readDefinitionName(name)!
      if (byPeople(name)) throw new Error('no request takes away a definition for all')
      for (const full of asked.number === undefined ? names(asked.name, true) : [name]) {
        const each = readDefinitionName(full)!, left = (numbers.get(each.name) ?? []).filter(number => number !== each.number)
        if (left.length > 0) numbers.set(each.name, left); else numbers.delete(each.name)
        if (full.startsWith('session/')) { await rm(pathOf(full), { force: true }); continue }
        gone.add(full)
        await rename(pathOf(full), pathOf(full, GONE))
        await utimes(pathOf(full, GONE), new Date(), new Date())
      }
      if (isSession(name)) await rm(join(root, asked.name), { recursive: true, force: true })
    },
    writtenAt: async name => (await stat(pathOf(name))).mtimeMs,
    clear: async seconds => {
      const old: string[] = []
      for (const full of gone) if (Date.now() - (await stat(pathOf(full, GONE))).mtimeMs > seconds * 1000) old.push(full)
      if (old.length === 0) return
      const held = [...names('session', true), ...names('agent', true)].map(full => pathOf(full)).concat([...gone].map(full => pathOf(full, GONE)))
      const named = new Set<string>()
      for (const path of held) {
        const raw = await readFile(path, 'utf8').catch(() => '')
        for (const full of old) if (path !== pathOf(full, GONE) && raw.includes(`"${full}"`)) named.add(full)
      }
      for (const full of old) if (!named.has(full)) { await rm(pathOf(full, GONE), { force: true }); gone.delete(full) }
    },
  }
}
