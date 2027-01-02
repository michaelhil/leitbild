// Definitions on disk: the port of @leitbild/scenario over folders.
//
// What people write lies in the folders given, a definition per file, and its path is its name or the end of it: room/door is
// written in `<folder>/room/door.json`, or anywhere below as `…/definitions/room/door.json`. It is read once, when the store is made.
// What sessions and agents keep, and a session that rests, lies in the data folder, each with its number in the file's name:
//   definitions/agent/one/monday#2.json   what is there
//   held/pwr/pump#1.json                  what is found by its number only: named by something kept, and changed or taken away since (74)
//   numbers.json                          the last number of each name, so that no number is given twice

import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readFile, readdir, rename, rm, stat, utimes } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { CannotRead, type Definition, type Definitions, type Later, type Named, type NotAfter, checkDefinition, inOneText, isOfItself, namesIn, naming, readDefinitionName } from '@leitbild/scenario'
import { decimalsWrong } from '../views/display/decimals.ts'

/** The port, and what whoever holds sessions needs beside it. */
export type DefinitionsHeld = Omit<Definitions, 'find' | 'names'> & {
  /** The name with its number under which an agent finds a definition. Undefined: there is none, or it was taken away. */
  find(name: string): string | undefined
  /** The names, with numbers, of the definition `under` and of all that is filed under it, in order: the newest of each, or `every` number. "" is all. */
  names(under: string, every?: true): readonly string[]
  /** When a kept definition was written, in milliseconds since 1970. */
  writtenAt(name: string): Promise<number>
  /** What sessions kept of themselves and has to go, so that all of it together has at most so many bytes: the oldest first. */
  above(bytes: number): readonly string[]
  /** The names, with numbers, of what an agent took away under this name and is held yet: what lies in its bin. */
  inBin(under: string): readonly string[]
  /** Brings these back from the bin, each under the number it had. One that was written under the name since stays the newest. */
  bringBack(names: readonly string[]): Promise<void>
  /** The bytes these have on the disk, each named with its number, and when the last of them was written or taken away. With a session goes all that it kept. */
  sizeOf(names: readonly string[]): Promise<{ readonly bytes: number; readonly at: number }>
  /** The bytes of the file of this one alone. None: it is not there. */
  bytesOf(name: string): Promise<number>
  /** A session at rest counts as written at this time, in milliseconds since 1970. */
  touch(name: string, at: number): Promise<void>
  /** Clears away what is held, was put there more than so many seconds ago, and is named by nothing kept or resting any more. */
  clear(seconds: number): Promise<void>
  /** What the last clearing left as it is, by name and number, each with why: a file that cannot be read, or not be taken away. All else it cleared. */
  skipped(): ReadonlyMap<string, string>
}
type Last = { readonly number: number; readonly digest?: string }
/** What a session kept of itself, or of what was taken out of it: its bytes, when it was written, and the definitions it names, once they were read. */
type OfItself = { readonly bytes: number; readonly at: number; names?: readonly string[] }
type Where = 'definitions' | 'held'

const byPeople = (name: string): boolean => !/^(session|agent)(\/|$)/.test(name)
/** A session at rest: `session/` and its name, and nothing more. */
const isSession = (name: string): boolean => /^session\/[^/]+$/.test(name)
const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
/** What was read, and undefined where this release cannot read it: for a list or a count, which goes on without it. */
export const ifReadable = async <T>(read: Later<T>): Promise<T | undefined> => {
  try { return await read } catch (failure) { if (failure instanceof CannotRead) return undefined; throw failure }
}
const ifThere = (failure: unknown): undefined => { if ((failure as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw failure }

/** Reads what people wrote, by name. Every fault is told at once, each with its file. */
export const writtenByPeople = async (folders: readonly string[]): Promise<Map<string, Definition>> => {
  const all = new Map<string, Definition>(), files = new Map<string, string>(), faults: string[] = []
  for (const folder of folders) for await (const found of new Bun.Glob('**/*.{json,toml}').scan({ cwd: folder })) {
    const file = join(folder, found), path = found.replaceAll('\\', '/'), lies = path.replace(/^(?:.*\/)?definitions\//, '').replace(/\.(json|toml)$/, '')
    const fault = (why: string): void => void faults.push(`${file}: ${why}`)
    try {
      const raw = await readFile(file, 'utf8'), read = checkDefinition(path.endsWith('.toml') ? Bun.TOML.parse(raw) : JSON.parse(raw)), name = read.data?.name
      if (name === undefined) fault(inOneText(read.faults!, `\n  ${file}: `))
      else if (`/${name}`.endsWith(`/${lies}`) && byPeople(name) && !all.has(name)) all.set(name, read.data!), files.set(name, file)
      else fault(!byPeople(name) ? 'a file that people write says no "kept", and lies under no "session" and no "agent"' : all.has(name) ? `the definition ${name} is written in two files` : `it says it is ${name}, and lies at ${lies}`)
    } catch (failure) { fault(failure instanceof Error ? failure.message : String(failure)) }
  }
  // What the form leaves to a display is checked once all are read: that it is one is said by what it is of.
  for (const [name, one] of all) for (const wrong of decimalsWrong(one, of => all.get(of))) faults.push(`${files.get(name)}: ${wrong.in}: ${wrong.why}`)
  if (faults.length > 0) throw new Error(`definitions are refused:\n${faults.sort(inOrder).map(one => `  ${one}`).join('\n')}`)
  return all
}

/** The store over the data folder of a server and the folders in which people's definitions lie. `tell`: what whoever runs the server should read. A file
 *  of what was kept that this release cannot read holds up nothing else: it is told once, and it is not changed, moved or taken away for that. So it is with one of more
 *  bytes than `most`: reading it takes several times as much memory, and the server reads all of them when it starts. */
export const definitionsOnDisk = async (data: string, folders: readonly string[], tell: (words: string) => void = () => {}, most = Infinity): Promise<DefinitionsHeld> => {
  const people = await writtenByPeople(folders), numbersFile = join(data, 'numbers.json')
  const last = new Map(Object.entries(JSON.parse(await readFile(numbersFile, 'utf8').catch(ifThere) ?? '{}') as Named<Last>))
  /** The numbers of each name kept that are there, lowest first; and what is held, by name and number. */
  const kept = new Map<string, number[]>(), held = new Set<string>()
  const fileOf = (where: Where, full: string): string => join(data, where, `${full}.json`)

  /** Written beside its place and then put there: a server that fails here leaves the one before whole. */
  const put = async (file: string, x: unknown): Promise<number> => {
    await mkdir(dirname(file), { recursive: true })
    const bytes = await Bun.write(`${file}.new`, JSON.stringify(x))
    await rename(`${file}.new`, file)
    return bytes
  }
  for (const where of ['definitions', 'held'] as const) {
    await mkdir(join(data, where), { recursive: true })
    for await (const path of new Bun.Glob('**/*.json').scan({ cwd: join(data, where) })) {
      const full = path.replaceAll('\\', '/').slice(0, -'.json'.length), name = readDefinitionName(full)
      if (name?.number === undefined) { tell(`${join(data, where, path)} is not named as a definition with its number, and is left as it is`); continue }
      if (where === 'held') held.add(full)
      else kept.set(name.name, [...(kept.get(name.name) ?? []), name.number].sort((a, b) => a - b))
    }
  }

  /** In the order in which they were written. */
  const ofItself = new Map<string, OfItself>()
  for (const [full, { size, mtimeMs }] of (await Promise.all([...kept].flatMap(([name, numbers]) => (!isOfItself(name) ? [] : numbers.map(number => `${name}#${number}`)))
    .map(async full => [full, await stat(fileOf('definitions', full))] as const))).sort(([, a], [, b]) => a.mtimeMs - b.mtimeMs)) ofItself.set(full, { bytes: size, at: mtimeMs })

  // A definition gets the next number when it is written again (8). A file of people's also gets the next number when
  // a definition it is of, or that it contains, was written again: else one number would mean two things, and what was kept
  // would not start as it was kept (74).
  const digestOf = (name: string, around: readonly string[]): string => {
    const said = people.get(name)
    return said === undefined || around.includes(name) ? name
      : createHash('sha256').update(JSON.stringify([said, namesIn(said).map(one => digestOf(one.split('#')[0]!, [...around, name]))])).digest('hex')
  }
  let changed = false
  for (const name of people.keys()) {
    const digest = digestOf(name, []), before = last.get(name)
    if (before?.digest !== digest) last.set(name, { number: (before?.number ?? 0) + 1, digest }), changed = true
  }
  if (changed) await put(numbersFile, Object.fromEntries(last))

  const numberNow = (name: string): number | undefined => (byPeople(name) ? (people.has(name) ? last.get(name)!.number : undefined) : kept.get(name)?.at(-1))
  const isNow = (name: string, number: number): boolean => (byPeople(name) ? numberNow(name) === number : kept.get(name)?.includes(number) === true)
  /** The files that were told to be unreadable; what the last clearing skipped; and whether it waits for a file, which is told once too. */
  const toldOf = new Set<string>()
  let skipped: ReadonlyMap<string, string> = new Map(), isPaused = false
  const readFrom = async (where: Where, full: string): Promise<Definition> => {
    const file = fileOf(where, full)
    let why: string, large: string | undefined
    try {
      const { size } = await stat(file)
      if (size > most) throw new Error(large = `is too large to be read: it has ${size} bytes, and this server reads at most ${most}`)
      const checked = checkDefinition(JSON.parse(await readFile(file, 'utf8')))
      if (checked.faults === undefined) return checked.data
      why = inOneText(checked.faults)
    } catch (failure) {
      // Too many files open at once is no fault of this one, and is over in a moment.
      if (['EMFILE', 'ENFILE'].includes((failure as NodeJS.ErrnoException).code ?? '')) throw failure
      why = failure instanceof Error ? failure.message : String(failure)
    }
    if (!toldOf.has(file)) toldOf.add(file), tell(`${file} cannot be read, and is left as it is: ${why.slice(0, 500).replaceAll(/\p{Cc}+/gu, ' ')}`)
    throw new CannotRead(full, large)
  }
  /** What is held and stands by its name in a file that cannot be read: too much rather than too little. It is gone through in pieces, for it may be larger than is read.
   *  Undefined: the disk does not give it. */
  const standsIn = async (file: string): Promise<readonly string[] | undefined> => {
    const found = new Set<string>(), longest = Math.max(0, ...[...held].map(full => full.length)), decoder = new TextDecoder()
    let end = ''
    try {
      for await (const piece of createReadStream(file)) {
        const text = end + decoder.decode(piece as Uint8Array, { stream: true })
        for (const full of held) if (text.includes(full)) found.add(full)
        end = text.slice(-longest)
      }
    } catch (failure) { return (failure as NodeJS.ErrnoException).code === 'ENOENT' ? [] : undefined }
    return [...found]
  }
  const read = async (name: string): Promise<Definition | undefined> => {
    const asked = readDefinitionName(name), number = asked && (asked.number ?? numberNow(asked.name)), full = `${asked?.name}#${number}`
    if (asked === undefined || number === undefined) return undefined
    if (isNow(asked.name, number)) return byPeople(asked.name) ? { ...people.get(asked.name)!, name: full } : readFrom('definitions', full)
    return held.has(full) ? readFrom('held', full) : undefined
  }
  /** Holds what people wrote and something kept names, with everything it names itself: the file may be another tomorrow (74). */
  const hold = async (names: readonly string[]): Promise<void> => {
    for (const each of names) {
      const { name, number } = readDefinitionName(each)!, full = `${name}#${number ?? numberNow(name)}`, said = people.get(name)
      if (said === undefined || held.has(full) || full !== `${name}#${numberNow(name)}`) continue
      const inside = naming(said, one => (one.includes('#') || !people.has(one) ? one : `${one}#${numberNow(one)}`))
      held.add(full)
      await hold(namesIn(inside))
      await put(fileOf('held', full), { ...inside, name: full })
    }
  }
  const names: DefinitionsHeld['names'] = (under, every) =>
    [...people.keys(), ...kept.keys()].filter(name => under === '' || name === under || name.startsWith(`${under}/`)).sort(inOrder)
      .flatMap(name => (every && !byPeople(name) ? kept.get(name)! : [numberNow(name)!]).map(number => `${name}#${number}`))

  // Whatever writes comes after what was written before it: two that are written at once get two numbers.
  let before: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(does: () => Promise<T>): Promise<T> => { const mine = before.then(does); before = mine.catch(() => {}); return mine }

  // One that lies in both places was being moved when a server ended: it is there, and not in the bin.
  const inBin: DefinitionsHeld['inBin'] = under => [...held].filter(full => full.startsWith(`${under}/`) && full.startsWith('agent/') && !isNow(readDefinitionName(full)!.name, readDefinitionName(full)!.number!)).sort(inOrder)

  /** The last number that was given to a name kept, whether or not it is there still. */
  const given = (name: string): number => Math.max(last.get(name)?.number ?? 0, kept.get(name)?.at(-1) ?? 0)
  const writtenAt = async (full: string): Promise<number> => ofItself.get(full)?.at ?? (await stat(fileOf('definitions', full))).mtimeMs
  const writes = async (definition: Definition): Promise<string> => {
    const { name } = readDefinitionName(definition.name)!
    if (byPeople(name)) throw new Error(`${name} is a definition for all: people write it, and no session (10)`)
    const there = kept.get(name) ?? [], number = given(name) + 1, full = `${name}#${number}`
    await hold(namesIn(definition))
    const bytes = await put(fileOf('definitions', full), { ...definition, name: full })
    if (isOfItself(name)) ofItself.set(full, { bytes, at: Date.now(), names: [...new Set(namesIn(definition))] })
    // A session at rest is one session: when it is written again, nothing names how it rested before.
    kept.set(name, isSession(name) ? [number] : [...there, number])
    if (isSession(name)) for (const earlier of there) await rm(fileOf('definitions', `${name}#${earlier}`), { force: true })
    return full
  }
  const notAfter = async (name: string, begunFrom = 0): Promise<NotAfter | undefined> => {
    const number = kept.get(name)?.at(-1) ?? 0, newest = `${name}#${number}`
    return begunFrom > given(name) ? { never: true } : number > begunFrom ? { newest, at: await writtenAt(newest) } : undefined
  }

  return {
    read, names, writtenAt,
    write: definition => inTurn(() => writes(definition)),
    writeAfter: (definition, begunFrom) => inTurn(async () => await notAfter(definition.name, begunFrom) ?? writes(definition)),
    notAfter: (name, begunFrom) => inTurn(() => notAfter(name, begunFrom)),
    // With a number: that one. With none: every number, and everything filed under the name.
    takeAway: name => inTurn(async () => {
      const asked = readDefinitionName(name)
      if (asked === undefined || byPeople(name)) throw new Error(`${name} is no definition that a session or an agent kept`)
      for (const full of names(asked.name, true).filter(one => asked.number === undefined || one === name)) {
        const each = readDefinitionName(full)!, left = kept.get(each.name)!.filter(number => number !== each.number)
        // What an agent kept may still be named by something kept, or by a session that runs: it is held until it is cleared away.
        if (full.startsWith('agent/')) {
          last.set(each.name, { number: Math.max(last.get(each.name)?.number ?? 0, each.number!) })
          await put(numbersFile, Object.fromEntries(last))
          await put(fileOf('held', full), await readFrom('definitions', full))
          held.add(full)
        }
        if (left.length > 0) kept.set(each.name, left); else kept.delete(each.name)
        ofItself.delete(full)
        await rm(fileOf('definitions', full), { force: true })
      }
      // Only the whole session takes along what it kept for itself (80): one of its rests, by its number, does not.
      if (isSession(name) && asked.number === undefined) await rm(join(data, 'definitions', asked.name), { recursive: true, force: true })
    }),
    inBin,
    bringBack: which => inTurn(async () => {
      for (const full of which.filter(one => inBin(dirname(one)).includes(one))) {
        const { name, number } = readDefinitionName(full)!
        await put(fileOf('definitions', full), await readFrom('held', full))
        kept.set(name, [...kept.get(name) ?? [], number!].sort((a, b) => a - b))
        held.delete(full)
        await rm(fileOf('held', full), { force: true })
      }
    }),
    sizeOf: async which => {
      const files = await Promise.all(which.map(async full => {
        const { name, number } = readDefinitionName(full)!, own = fileOf(isNow(name, number!) ? 'definitions' : 'held', full)
        if (!isSession(name)) return [own]
        const folder = join(data, 'definitions', name), inside = await readdir(folder, { recursive: true }).catch(ifThere) ?? []
        return [own, ...inside.filter(file => file.endsWith('.json')).map(file => join(folder, file))]
      }))
      // One may be gone since its name was read: a session lets go of what it kept while it runs.
      const all = (await Promise.all(files.flat().map(file => stat(file).catch(ifThere)))).filter(one => one !== undefined)
      return { bytes: all.reduce((sum, one) => sum + one.size, 0), at: Math.max(0, ...all.map(one => one.mtimeMs)) }
    },
    bytesOf: async name => { const number = numberNow(name); return number === undefined ? 0 : stat(fileOf('definitions', `${name}#${number}`)).then(({ size }) => size, () => 0) },
    touch: (name, at) => inTurn(() => utimes(fileOf('definitions', `${name}#${numberNow(name)}`), new Date(at), new Date(at))),
    find: name => {
      const asked = readDefinitionName(name), number = asked && (asked.number ?? numberNow(asked.name))
      return asked !== undefined && number !== undefined && isNow(asked.name, number) ? `${asked.name}#${number}` : undefined
    },
    above: bytes => {
      let over = [...ofItself.values()].reduce((sum, one) => sum + one.bytes, 0) - bytes
      const go: string[] = []
      for (const [name, one] of ofItself) { if (over <= 0) break; go.push(name), over -= one.bytes }
      return go
    },
    clear: seconds => inTurn(async () => {
      const named = new Set<string>(), left = new Map<string, string>()
      let isAllRead = true
      const follow = async (where: Where, full: string): Promise<void> => {
        const its = ofItself.get(full)
        let names = its?.names
        if (names === undefined) try {
          names = [...new Set(namesIn(await readFrom(where, full)))]
          if (its !== undefined) its.names = names
        } catch (failure) {
          if (!(failure instanceof CannotRead)) throw failure
          // It is skipped, and the others are seen to. What it names stays for as long as it does.
          names = await standsIn(fileOf(where, full))
          left.set(full, names === undefined ? 'cannot be opened, and nothing is cleared away until it can be' : failure.why)
          if (names === undefined) { isAllRead = false; return }
        }
        for (const name of names) if (held.has(name) && !named.has(name)) named.add(name), await follow('held', name)
      }
      for (const [name, numbers] of kept) for (const number of numbers) await follow('definitions', `${name}#${number}`)
      // One that is gone from the disk, as where somebody took it away by hand, is over.
      const isOver = async (full: string): Promise<boolean> => { const its = await stat(fileOf('held', full)).catch(ifThere); return its === undefined || Date.now() - its.mtimeMs >= seconds * 1000 }
      // What lies in the bin comes back with all it is of and contains: that is held for as long as it lies there.
      for (const full of [...held]) if (full.startsWith('agent/') && !named.has(full) && !await isOver(full)) named.add(full), await follow('held', full)
      skipped = left
      // What one names that the disk does not give is not known: until it does, or the file is gone, nothing that is held is cleared away.
      if (!isAllRead) {
        if (!isPaused) tell('nothing that was taken away or changed is cleared away for now: a kept file cannot be opened, and what it needs is not known. Its name is in this log.')
        isPaused = true
        return
      }
      isPaused = false
      for (const full of [...held]) {
        if (named.has(full) || !await isOver(full)) continue
        const file = fileOf('held', full)
        try { await rm(file, { force: true }); held.delete(full) } catch (failure) {
          left.set(full, 'could not be taken from the disk')
          if (!toldOf.has(file)) toldOf.add(file), tell(`${file} could not be cleared away, and the others are: ${String(failure)}`)
        }
      }
    }),
    skipped: () => skipped,
  }
}
