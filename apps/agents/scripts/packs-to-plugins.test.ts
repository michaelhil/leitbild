import { afterAll, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { BUNDLED_ROOM_DEFINITIONS, roomDefinitionSchema } from '../src/core/definitions/room-definition-catalog.ts'
import { packsToPlugins } from './packs-to-plugins.ts'

const root = await mkdtemp(join(tmpdir(), 'packs-to-plugins-'))
afterAll(() => rm(root, { recursive: true, force: true }))

test('counts first; applied, it turns the stored names only, keeps the files as they were, and finds nothing left', async () => {
  const home = join(root, 'home'), copy = join(root, 'copy'), agents = 'workspaces/w1/agents'
  const said = { id: 'm1', toolTrace: [{ result: { packId: 'weather', activePacks: [] } }] }
  const rooms = { rooms: [{ profile: { id: 'r1' }, messages: [said], activePacks: ['pwr-ops'] }], pendingScrubs: [{ packId: 'gone', roomIds: ['r1'] }] }
  const { plugins, ...room } = BUNDLED_ROOM_DEFINITIONS[0]!.room
  const files: Record<string, unknown> = {
    [`${agents}/rooms/snapshot.json`]: rooms,
    [`${agents}/snapshot-commit.json`]: { rooms, agents: null },
    [`${agents}/definitions/revisions/revision-1.json`]: { id: 'revision-1', document: { ...BUNDLED_ROOM_DEFINITIONS[0]!, room: { ...room, packs: plugins } } },
  }
  for (const [file, value] of Object.entries(files)) {
    await mkdir(dirname(join(home, file)), { recursive: true })
    await writeFile(join(home, file), JSON.stringify(value))
  }
  const read = async (folder: string, file: string) => JSON.parse(await readFile(join(folder, file), 'utf8'))

  const counted = await packsToPlugins(home)
  expect(counted.map(({ names }) => names).sort()).toEqual([1, 2, 2])
  for (const [file, value] of Object.entries(files)) expect(await read(home, file)).toEqual(value)

  expect(await packsToPlugins(home, copy)).toEqual(counted)
  for (const [file, value] of Object.entries(files)) expect(await read(copy, file)).toEqual(value)
  const now = { rooms: [{ profile: { id: 'r1' }, messages: [said], activePlugins: ['pwr-ops'] }], pendingScrubs: [{ pluginId: 'gone', roomIds: ['r1'] }] }
  expect(await read(home, `${agents}/rooms/snapshot.json`)).toEqual(now)
  expect(await read(home, `${agents}/snapshot-commit.json`)).toEqual({ rooms: now, agents: null })
  expect(roomDefinitionSchema.parse((await read(home, `${agents}/definitions/revisions/revision-1.json`)).document)).toEqual(BUNDLED_ROOM_DEFINITIONS[0]!)
  expect(await packsToPlugins(home)).toEqual([])
})
