import { afterEach, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { oldWorkspaces, wipe, wipeText } from './wipe-old-runs.ts'

const folders: string[] = []
afterEach(async () => { for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true }) })

const ws = '3b7d4c2a-1e5f-4a6b-9c8d-0e1f2a3b4c5d', quiet = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'
/** A data folder as an older release left it, made here only: two Runs, a library with three scenarios, a scene of the new kind. */
const oldData = async (): Promise<{ readonly world: string; readonly agents: string }> => {
  const root = await mkdtemp(join(tmpdir(), 'wipe-old-runs-'))
  folders.push(root)
  const world = join(root, 'world'), agents = join(root, 'agents'), mine = join(world, 'workspaces', ws, 'world')
  for (const run of ['run-a', 'run-b']) {
    await mkdir(join(mine, 'simulation-runs', run), { recursive: true })
    await writeFile(join(mine, 'simulation-runs', run, 'manifest.json'), '{"x":1}')
  }
  await mkdir(join(mine, 'scenarios', 'revisions'), { recursive: true })
  await writeFile(join(mine, 'scenarios', 'catalog.json'), JSON.stringify({ workspaceId: ws, definitions: [
    { id: 'supply-run', title: 'Supply run', currentRevisionId: 'r1', revisionIds: ['r1'], seedRevisionId: 'r1' },
    { id: 'halden-emergency', title: 'Halden emergency', currentRevisionId: 'r3', revisionIds: ['r2', 'r3'], seedRevisionId: 'r2' },
    { id: 'scenario-mine', title: 'Mine', currentRevisionId: 'r4', revisionIds: ['r4'] },
  ] }))
  await mkdir(join(mine, 'scenes', 'run-new'), { recursive: true })
  await writeFile(join(mine, 'scenes', 'run-new', 'scene.json'), '{}')
  await writeFile(join(mine, 'workspace.json'), '{}')
  await mkdir(join(world, 'workspaces', quiet, 'world'), { recursive: true })
  await mkdir(join(agents, 'workspaces', ws, 'agents', 'rooms'), { recursive: true })
  await writeFile(join(agents, 'workspaces', ws, 'agents', 'rooms', 'snapshot.json'), JSON.stringify({ rooms: [
    { profile: { id: 'room-1', name: 'About run A', scope: { kind: 'resource', resource: { workspaceId: ws, moduleId: 'world', type: 'world.simulation-run', id: 'run-a' } } } },
    { profile: { id: 'room-2', name: 'Workspace', scope: { kind: 'workspace' } } },
  ] }))
  return { world, agents }
}

test('the dry run lists each Workspace\'s old Runs, hand-made scenarios, bytes and the Rooms scoped to a Run, and removes nothing', async () => {
  const { world, agents } = await oldData()
  const found = await oldWorkspaces(world, agents)
  expect(found.map(w => w.workspaceId)).toEqual([ws])
  expect(found[0]).toMatchObject({ runs: ['run-a', 'run-b'], rooms: [{ id: 'room-1', name: 'About run A', scope: 'world.simulation-run run-a' }] })
  expect(found[0]!.scenarios.map(s => [s.id, s.kind])).toEqual([['supply-run', 'prepared'], ['halden-emergency', 'prepared, edited'], ['scenario-mine', 'written by hand']])
  expect(found[0]!.bytes).toBeGreaterThan(0)
  const text = wipeText(found, false)
  expect(text).toContain(`Workspace ${ws}: 2 Runs, 2 scenarios written or edited by hand`)
  expect(text).toContain('scenario scenario-mine "Mine" (written by hand)')
  expect(text).toContain('room room-1 "About run A" is scoped to world.simulation-run run-a; it stays and points at nothing')
  expect(text).toContain('Nothing was removed')
  expect((await readdir(join(world, 'workspaces', ws, 'world'))).sort()).toEqual(['scenarios', 'scenes', 'simulation-runs', 'workspace.json'])
})

test('applied, it removes the two old folders of each Workspace and nothing else', async () => {
  const { world, agents } = await oldData()
  await wipe(await oldWorkspaces(world, agents))
  expect((await readdir(join(world, 'workspaces', ws, 'world'))).sort()).toEqual(['scenes', 'workspace.json'])
  expect(await readdir(join(agents, 'workspaces', ws, 'agents', 'rooms'))).toEqual(['snapshot.json'])
  expect(wipeText(await oldWorkspaces(world, agents), false)).toBe('Nothing to remove: no Workspace holds old Runs or a Scenario Library.')
})
