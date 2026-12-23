// Turns the saved chats once, for the release whose chats say "plugin" and whose Rooms have no scope on a family of Runs:
//   - a Room's `activePacks` and a Room Definition's `room.packs` get their new names; every such list is empty, and one that is not is refused;
//   - a Room scoped to a family of Runs is scoped to that one reference. The wipe of the same release removes what it names, so the
//     Room points at nothing, as after a Delete.
// What was said stays as it was said, recorded tool calls too. By default it only counts, and says which saved chats the new release
// could not open, read with the release's own schemas; it also counts Planning's saved plans. `--apply` first copies each file it
// changes into the folder `--copy` names, and changes nothing if a chat could not be opened. Run it while the server is stopped.
//
// Used once: it stays only until the owner's yes and its run on the server; then this script and its test are deleted, and the copy
// once the release is proven.
//
//   bun apps/agents/scripts/packs-to-plugins.ts --home <LEITBILD_HOME> --planning <Planning's data folder> [--apply --copy <folder>]
import { cp, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join, relative as pathBetween } from 'node:path'
import { z } from 'zod'
import { roomDefinitionSchema } from '../src/core/definitions/room-definition-catalog.ts'
import { committedSnapshotSchema } from '../src/core/storage/module-snapshots.ts'

const relative = (from: string, to: string): string => pathBetween(from, to).replaceAll('\\', '/')

type Table = Record<string, unknown>
const isTable = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value)
const tables = (value: unknown): Table[] => Array.isArray(value) ? value.filter(isTable) : []

const ifThere = async <T>(reading: Promise<T>, otherwise: T): Promise<T> => {
  try { return await reading } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return otherwise; throw error }
}
const namesIn = async (folder: string): Promise<string[]> => (await ifThere(readdir(folder), [])).sort()

/** Gives an empty list its new name where it stands. */
const turnList = (table: Table, from: string, to: string): Table => {
  const list = table[from]
  if (list === undefined) return table
  if (!Array.isArray(list) || list.length > 0) throw new Error(`${from} is not an empty list`)
  return Object.fromEntries(Object.entries(table).map(([key, value]) => [key === from ? to : key, value]))
}
const turnScope = (room: Table): Table => {
  const { profile } = room
  return !isTable(profile) || !isTable(profile.scope) || profile.scope.kind !== 'collection' ? room
    : { ...room, profile: { ...profile, scope: { kind: 'resource', resource: profile.scope.collection } } }
}

export interface Count {
  /** Rooms and Room Definitions whose empty list gets its new name, and Rooms scoped to a family of Runs. */
  readonly lists: number
  readonly scopes: number
  readonly files: ReadonlyArray<string>
  /** What the release could not open, each with the place and the reason, never what is said there. */
  readonly closed: ReadonlyArray<string>
}

export const packsToPlugins = async (home: string, copy?: string): Promise<Count> => {
  const turned: { file: string; text: string }[] = [], closed: string[] = []
  let lists = 0, scopes = 0
  const read = async (file: string): Promise<unknown> => {
    const text = await ifThere(readFile(file, 'utf8'), undefined)
    return text === undefined ? null : JSON.parse(text) as unknown
  }
  const opens = (what: string, schema: z.ZodType, value: unknown): void => {
    const issue = schema.safeParse(value).error?.issues[0]
    if (issue !== undefined) closed.push(`${relative(home, what)}: ${issue.path.join('.')} (${issue.code})`)
  }
  const turn = (file: string, was: unknown, now: unknown): void => {
    if (JSON.stringify(was) !== JSON.stringify(now)) turned.push({ file, text: `${JSON.stringify(now, null, 2)}\n` })
  }
  const turnRooms = (file: string, rooms: unknown): unknown => !isTable(rooms) ? rooms : { ...rooms, rooms: tables(rooms.rooms).map((room, at) => {
    try {
      const named = turnList(room, 'activePacks', 'activePlugins'), scoped = turnScope(named)
      if (named !== room) lists++
      if (scoped !== named) scopes++
      return scoped
    } catch (error) { throw new Error(`${relative(home, file)}: room ${at}: ${(error as Error).message}`) }
  }) }

  for (const workspace of await namesIn(join(home, 'workspaces'))) {
    const agents = join(home, 'workspaces', workspace, 'agents'), revisions = join(agents, 'definitions', 'revisions')
    // The record of an unfinished save stands for the three files it was to write (readSnapshots).
    const record = join(agents, 'snapshot-commit.json'), committed = await read(record), roomsFile = join(agents, 'rooms', 'snapshot.json')
    if (isTable(committed)) {
      const now = { ...committed, rooms: turnRooms(record, committed.rooms) }
      turn(record, committed, now); opens(record, committedSnapshotSchema, now)
    } else {
      const was = await read(roomsFile), rooms = turnRooms(roomsFile, was)
      turn(roomsFile, was, rooms)
      opens(agents, committedSnapshotSchema, { rooms, agents: await read(join(agents, 'snapshot.json')), inspections: await read(join(agents, 'generation-inspections.json')) })
    }
    for (const name of await namesIn(revisions)) {
      const file = join(revisions, name), was = await read(file)
      if (!isTable(was) || !isTable(was.document) || !isTable(was.document.room)) { closed.push(`${relative(home, file)}: no Room Definition`); continue }
      let room: Table
      try { room = turnList(was.document.room, 'packs', 'plugins') } catch (error) { throw new Error(`${relative(home, file)}: ${(error as Error).message}`) }
      if (room !== was.document.room) lists++
      const document = { ...was.document, room }
      turn(file, was, { ...was, document }); opens(file, roomDefinitionSchema, document)
    }
  }
  if (copy !== undefined) {
    if (closed.length > 0) throw new Error(`nothing is changed: the release could not open\n  ${closed.join('\n  ')}`)
    for (const { file } of turned) {
      const kept = join(copy, relative(home, file))
      await mkdir(dirname(kept), { recursive: true })
      await cp(file, kept, { errorOnExist: true, force: false })
    }
    for (const { file, text } of turned) { await writeFile(`${file}.turning`, text); await rename(`${file}.turning`, file) }
  }
  return { lists, scopes, files: turned.map(({ file }) => relative(home, file)), closed }
}

export const savedPlans = async (planning: string): Promise<number> => {
  let plans = 0
  for (const workspace of await namesIn(join(planning, 'workspaces'))) plans += (await namesIn(join(planning, 'workspaces', workspace, 'planning', 'plans'))).length
  return plans
}

if (import.meta.main) {
  const given = (name: string): string | undefined => { const at = process.argv.indexOf(name); return at < 0 ? undefined : process.argv[at + 1] }
  const home = given('--home'), planning = given('--planning'), copy = given('--copy'), apply = process.argv.includes('--apply')
  if (home === undefined || planning === undefined || apply !== (copy !== undefined)) throw new Error('usage: --home <LEITBILD_HOME> --planning <folder> [--apply --copy <folder>]')
  const { lists, scopes, files, closed } = await packsToPlugins(home, copy)
  for (const file of files) console.log(`  ${file}`)
  console.log(`${lists} lists renamed and ${scopes} Rooms scoped anew in ${files.length} files: ${apply ? `done; the files as they were are in ${copy}` : 'counted only, nothing is changed'}.`)
  console.log(`The release could not open: ${closed.length}`); for (const what of closed) console.log(`  ${what}`)
  console.log(`Saved plans: ${await savedPlans(planning)}`)
}
