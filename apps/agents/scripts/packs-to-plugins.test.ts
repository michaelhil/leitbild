import { afterAll, beforeEach, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import { BUNDLED_ROOM_DEFINITIONS } from '../src/core/definitions/room-definition-catalog.ts'
import { packsToPlugins, savedPlans } from './packs-to-plugins.ts'

const root = await mkdtemp(join(tmpdir(), 'packs-to-plugins-'))
afterAll(() => rm(root, { recursive: true, force: true }))

const workspaceId = newWorkspaceId(), agents = `workspaces/${workspaceId}/agents`, rooms = `${agents}/rooms/snapshot.json`, revision = `${agents}/definitions/revisions/revision-1.json`
const ref = (type: string, id: string) => ({ workspaceId, moduleId: 'world', type, id })
const family = ref('world.run-family', 'run-1')
const said = { id: 'm1', senderId: 'a1', content: '{"packId":"weather","activePacks":["weather"]}', timestamp: 1, type: 'chat', roomId: 'r1' }
const room = (id: string, scope: unknown, rest: object) => ({
  profile: { scope, scopeRevision: 0, id, name: id, createdBy: 'system', createdAt: 1 }, messages: [said], members: [], deliveryMode: 'broadcast', paused: false, muted: [], ...rest,
})
const savedRooms = (rest: object, scoped: unknown) => ({
  schemaVersion: 3, savedAt: '2026-12-20T08:00:00.000Z', humanActors: [], bookmarks: [], rooms: [room('r1', { kind: 'workspace' }, rest), room('r2', scoped, rest)],
})
const bundled = BUNDLED_ROOM_DEFINITIONS[0]!, { plugins: _, ...setup } = bundled.room
const old = {
  [rooms]: savedRooms({ activePacks: [] }, { kind: 'collection', collection: family, members: { mode: 'all', except: [] } }),
  [revision]: { id: 'revision-1', document: { ...bundled, room: { ...setup, packs: [] } } },
}
let home = '', copy = ''
const write = async (files: Record<string, unknown>) => {
  for (const [file, value] of Object.entries(files)) { await mkdir(dirname(join(home, file)), { recursive: true }); await writeFile(join(home, file), JSON.stringify(value)) }
}
const read = async (folder: string, file: string) => JSON.parse(await readFile(join(folder, file), 'utf8'))
beforeEach(async () => { home = await mkdtemp(join(root, 'home-')); copy = join(home, '..', `copy-${crypto.randomUUID()}`); await write(old) })

test('counts and changes nothing; applied, it turns only the stored names and scopes, keeps the files as they were, and finds nothing left', async () => {
  const counted = await packsToPlugins(home)
  expect(counted).toEqual({ lists: 3, scopes: 1, files: [rooms, revision], closed: [] })
  for (const [file, value] of Object.entries(old)) expect(await read(home, file)).toEqual(value)

  expect(await packsToPlugins(home, copy)).toEqual(counted)
  for (const [file, value] of Object.entries(old)) expect(await read(copy, file)).toEqual(value)
  expect(await read(home, rooms)).toEqual(savedRooms({ activePlugins: [] }, { kind: 'resource', resource: family }))
  expect(await read(home, revision)).toEqual({ id: 'revision-1', document: bundled })
  expect(await packsToPlugins(home)).toEqual({ lists: 0, scopes: 0, files: [], closed: [] })
})

test('an unfinished save is turned in its record, which stands for the files', async () => {
  const record = `${agents}/snapshot-commit.json`
  await write({ [record]: { rooms: old[rooms], agents: null, inspections: null } })
  expect((await packsToPlugins(home, copy)).files).toEqual([record, revision])
  expect((await read(home, record)).rooms.rooms[1].profile.scope).toEqual({ kind: 'resource', resource: family })
})

test('a list that is not empty is refused, and so is applying where a chat could not be opened; nothing changes then', async () => {
  await write({ [rooms]: savedRooms({ activePacks: ['weather'] }, { kind: 'workspace' }) })
  await expect(packsToPlugins(home, copy)).rejects.toThrow('room 0: activePacks is not an empty list')
  await write({ [rooms]: savedRooms({ activePacks: [], perspective: 'old' }, { kind: 'workspace' }) })
  expect((await packsToPlugins(home)).closed).toEqual([`${agents}: rooms.rooms.0 (unrecognized_keys)`])
  await expect(packsToPlugins(home, copy)).rejects.toThrow('nothing is changed')
  expect(await read(home, revision)).toEqual(old[revision])
})

test("counts Planning's saved plans", async () => {
  expect(await savedPlans(join(home, 'planning'))).toBe(0)
  await write({ [`planning/workspaces/${workspaceId}/planning/plans/p1.json`]: {} })
  expect(await savedPlans(join(home, 'planning'))).toBe(1)
})
