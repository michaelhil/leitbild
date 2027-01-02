// Who may come to what, on disk: <data>/rights/session/<name>.json, one file for each session whose rights are not the ordinary ones, or that lies in the
// bin; <data>/rights/agent/<person>/<name>.json for what somebody kept and others may use, in all its numbers together; and <data>/rights/group/<name>.json for each
// group, with what it is called and what those call themselves who came into it by a link. The file lies under the full name of what it is for. They lie apart from what the package writes: a running session is written once a minute, and a right holds from the moment it is given.
//
// What was kept and has no file is for whoever keeps it alone.
// A session with no file is open to everybody who has its name, and whoever started it is in charge. A release that does not know these files
// takes every session for such a one: going back to it opens what was closed, brings back what somebody laid in the bin, and deletes for good what
// rested for more than 7 days, also in the bin and before the time at which it opens.

import { mkdir, readdir, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { type Named, type Right, groupIn, isGroupName, isWord, readDefinitionName } from '@leitbild/scenario'

const FORM = 'rights/1'
/** A session in the bin: since when, and the agent that laid it there, as it is written. With none: it had rested for too long. */
export type InBin = { readonly at: string; readonly by?: string }
/** What a group is called; and what those call themselves who came into it by a link, by the names of these persons. */
export type Called = { readonly called: string; readonly names?: Named<string> }
type Held = { readonly rights?: readonly Right[] | undefined; readonly bin?: InBin | undefined } & Partial<Called>
/** Each by the full name of what it is for: `session/one`. */
export type RightsHeld = {
  /** Undefined: the ordinary ones. `unread`: its file is there and cannot be read, so only whoever started it comes in. */
  of(name: string): readonly Right[] | 'unread' | undefined
  /** Once this comes back they are on disk; if it fails, those before hold. Who is in a group is never written with a right of it: the group's own rights say that. `called`: of a
   *  group alone. */
  write(name: string, rights: readonly Right[], called?: Called): Promise<void>
  /** Of a group. Undefined: there is none, or its file cannot be read. */
  calledOf(name: string): Called | undefined
  /** Undefined: it does not lie in the bin. */
  binOf(name: string): InBin | undefined
  /** Lays it in the bin, or takes it out again. It fails where its file cannot be read: what stands there would be lost. */
  lay(name: string, bin: InBin | undefined): Promise<void>
  drop(name: string): Promise<void>
  names(): readonly string[]
}

const isText = (x: unknown): boolean => typeof x === 'string' && x !== ''
const isTime = (x: unknown): boolean => x === undefined || (typeof x === 'string' && !Number.isNaN(Date.parse(x)))
/** A right that is not whole would let in too many or too few: then none of the file counts. */
const isRight = (x: unknown): x is Right => {
  if (typeof x !== 'object' || x === null) return false
  const { who, may, of, from, until, many, came, closed, by, at, called, signed, ...more } = x as { readonly [name: string]: unknown }
  return [who, may, by].every(isText) && (isWord(may as string) ? of === undefined : isText(of)) && isText(at) && [from, until, at].every(isTime) && (many === undefined || (Number.isInteger(many) && (many as number) > 0))
    && (came === undefined || (Array.isArray(came) && came.every(isText))) && [closed, signed].every(each => each === undefined || each === true) && (called === undefined || isText(called)) && Object.keys(more).length === 0
}
const isNames = (x: unknown): x is Named<string> => typeof x === 'object' && x !== null && !Array.isArray(x) && Object.values(x).every(isText)
const isBin = (x: unknown): x is InBin => {
  if (typeof x !== 'object' || x === null) return false
  const { at, by, ...more } = x as { readonly [name: string]: unknown }
  return isText(at) && isTime(at) && (by === undefined || isText(by)) && Object.keys(more).length === 0
}
const read = (text: string, isGroup: boolean): Held => {
  const { form, rights, bin, called, names, ...more } = JSON.parse(text) as { readonly [name: string]: unknown }
  const isWhole = form === FORM && (rights === undefined || (Array.isArray(rights) && rights.every(isRight))) && (bin === undefined || isBin(bin)) && (rights ?? bin) !== undefined && Object.keys(more).length === 0
    && (isGroup ? isText(called) && rights !== undefined && (names === undefined || isNames(names)) : called === undefined && names === undefined)
  if (!isWhole) throw new Error(`it is not as "${FORM}" says`)
  return { rights: rights as readonly Right[] | undefined, bin: bin as InBin | undefined, ...(isGroup ? { called: called as string, ...(names === undefined ? {} : { names: names as Named<string> }) } : {}) }
}

export const rightsOnDisk = async (data: string, tell: (words: string) => void): Promise<RightsHeld> => {
  const folder = join(data, 'rights'), held = new Map<string, Held | 'unread'>(), fileOf = (name: string): string => join(folder, `${name}.json`)
  await mkdir(folder, { recursive: true })
  for (const file of await readdir(folder, { recursive: true })) {
    const name = file.replaceAll('\\', '/').slice(0, -'.json'.length)
    if (!file.endsWith('.json') || readDefinitionName(name)?.name !== name) continue
    try { held.set(name, read(await readFile(join(folder, file), 'utf8'), isGroupName(name))) }
    catch (failure) { held.set(name, 'unread'); tell(`the rights of ${name} cannot be read, and ${isGroupName(name) ? 'nobody is in it until they can' : 'only whoever started or keeps it has it'}: ${String(failure)}`) }
  }
  const readable = (name: string): Held | undefined => { const its = held.get(name); return its === 'unread' ? undefined : its }
  const drop = async (name: string): Promise<void> => { if (held.delete(name)) await rm(fileOf(name), { force: true }) }
  const put = async (name: string, its: Held): Promise<void> => {
    // With nothing to say there is no file: so it is again as it was before.
    if (its.rights === undefined && its.bin === undefined) return drop(name)
    await Bun.write(`${fileOf(name)}.new`, JSON.stringify({ form: FORM, ...its }))
    await rename(`${fileOf(name)}.new`, fileOf(name))
    held.set(name, its)
  }
  return {
    of: name => (held.get(name) === 'unread' ? 'unread' : readable(name)?.rights),
    write: (name, rights, called) => put(name, { ...readable(name), rights: rights.map(right => { if (groupIn(right.who) === undefined) return right; const { came: _now, ...rest } = right; return rest }), ...called }),
    calledOf: name => { const its = readable(name); return its?.called === undefined ? undefined : { called: its.called, ...(its.names === undefined ? {} : { names: its.names }) } },
    binOf: name => readable(name)?.bin,
    lay: async (name, bin) => {
      if (held.get(name) === 'unread') throw new Error(`the rights of ${name} cannot be read, and are left as they are`)
      await put(name, { ...readable(name), bin })
    },
    drop,
    names: () => [...held.keys()],
  }
}
