// What the release that says "plugin" turns in the saved chats: a Room's `activePacks` and an unfinished removal's `packId`
// (the Room snapshot and the record of its last save), and a Room Definition's `room.packs`. Only these names change; messages and
// what tools once answered stay as they were said. By default it only counts; `--apply` first copies each file it changes into
// the folder `--copy` names. Run it while the server is stopped.
//
// Used once: it stays only until the owner's yes and its run on the server; then this script and its test are deleted, and the copy
// once the release is proven.
//
//   bun apps/agents/scripts/packs-to-plugins.ts --home <LEITBILD_HOME> [--apply --copy <folder>]
import { cp, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'

type Table = Record<string, unknown>
const isTable = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value)
const tables = (value: unknown): Table[] => Array.isArray(value) ? value.filter(isTable) : []

/** Gives one field its new name where it stands; says how many were turned. */
const turn = (table: unknown, from: string, to: string): number => {
  if (!isTable(table) || !(from in table)) return 0
  if (to in table) throw new Error(`both ${from} and ${to} are there`)
  const entries = Object.entries(table).map(([key, value]) => [key === from ? to : key, value] as const)
  for (const key of Object.keys(table)) delete table[key]
  Object.assign(table, Object.fromEntries(entries))
  return 1
}
const turnRooms = (rooms: unknown): number => !isTable(rooms) ? 0
  : tables(rooms.rooms).reduce((sum, room) => sum + turn(room, 'activePacks', 'activePlugins'), 0)
    + tables(rooms.pendingScrubs).reduce((sum, scrub) => sum + turn(scrub, 'packId', 'pluginId'), 0)

const namesIn = async (folder: string): Promise<string[]> => {
  try { return (await readdir(folder)).sort() } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error }
}

export interface Turned { readonly file: string; readonly names: number }

export const packsToPlugins = async (home: string, copy?: string): Promise<ReadonlyArray<Turned>> => {
  const turned: { file: string; names: number; text: string }[] = []
  const look = async (file: string, turnIn: (value: unknown) => number): Promise<void> => {
    let text: string
    try { text = await readFile(file, 'utf8') } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error }
    const value = JSON.parse(text) as unknown
    let names: number
    try { names = turnIn(value) } catch (error) { throw new Error(`${file}: ${(error as Error).message}`) }
    if (names > 0) turned.push({ file, names, text: text.includes('\n  ') ? `${JSON.stringify(value, null, 2)}\n` : JSON.stringify(value) })
  }
  for (const workspace of await namesIn(join(home, 'workspaces'))) {
    const agents = join(home, 'workspaces', workspace, 'agents'), revisions = join(agents, 'definitions', 'revisions')
    await look(join(agents, 'rooms', 'snapshot.json'), turnRooms)
    await look(join(agents, 'snapshot-commit.json'), value => isTable(value) ? turnRooms(value.rooms) : 0)
    for (const name of await namesIn(revisions)) if (name.endsWith('.json')) await look(join(revisions, name), value => isTable(value) && isTable(value.document) ? turn(value.document.room, 'packs', 'plugins') : 0)
  }
  // Every file is read and understood before the first is changed.
  if (copy !== undefined) {
    for (const { file } of turned) {
      const kept = join(copy, relative(home, file))
      await mkdir(dirname(kept), { recursive: true })
      await cp(file, kept, { errorOnExist: true, force: false })
    }
    for (const { file, text } of turned) { await writeFile(`${file}.turning`, text); await rename(`${file}.turning`, file) }
  }
  return turned.map(({ file, names }) => ({ file: relative(home, file), names }))
}

if (import.meta.main) {
  const given = (name: string): string | undefined => { const at = process.argv.indexOf(name); return at < 0 ? undefined : process.argv[at + 1] }
  const home = given('--home'), copy = given('--copy'), apply = process.argv.includes('--apply')
  if (home === undefined || apply !== (copy !== undefined)) throw new Error('usage: --home <LEITBILD_HOME> [--apply --copy <folder>]')
  const turned = await packsToPlugins(home, copy), installed = await namesIn(join(home, 'packs'))
  for (const { file, names } of turned) console.log(`  ${file}: ${names}`)
  console.log(`${turned.reduce((sum, { names }) => sum + names, 0)} names in ${turned.length} files ${apply ? `turned; the files as they were are in ${copy}` : 'would turn; nothing is changed'}.`)
  console.log(installed.length === 0 ? 'No chat plugin is installed.' : `Installed chat plugins, to be moved by hand from packs/ to plugins/: ${installed.join(', ')}`)
}
