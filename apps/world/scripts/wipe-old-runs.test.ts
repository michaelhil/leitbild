import { afterEach, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { oldWorkspaces, wipe, wipeText } from './wipe-old-runs.ts'

const folders: string[] = []
afterEach(async () => { for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true }) })

const ws = '3b7d4c2a-1e5f-4a6b-9c8d-0e1f2a3b4c5d', quiet = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d', comparison = '5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f'
/** A data folder as an older release left it, made here only: two Runs, a library with three scenarios, a saved engineering comparison, a scene of the new kind. */
const oldData = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'wipe-old-runs-'))
  folders.push(root)
  const world = join(root, 'world'), mine = join(world, 'workspaces', ws, 'world')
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
  await mkdir(join(mine, 'engineering', comparison), { recursive: true })
  await writeFile(join(mine, 'engineering', comparison, 'record.json'), '{}')
  await mkdir(join(mine, 'scenes', 'run-new'), { recursive: true })
  await writeFile(join(mine, 'scenes', 'run-new', 'scene.json'), '{}')
  await writeFile(join(mine, 'workspace.json'), '{}')
  await mkdir(join(world, 'workspaces', quiet, 'world'), { recursive: true })
  return world
}

test('the dry run lists each Workspace\'s old Runs, hand-made scenarios, engineering comparisons and bytes, and removes nothing', async () => {
  const world = await oldData()
  const found = await oldWorkspaces(world)
  expect(found.map(w => w.workspaceId)).toEqual([ws])
  expect(found[0]).toMatchObject({ runs: ['run-a', 'run-b'], comparisons: [comparison] })
  expect(found[0]!.scenarios.map(s => [s.id, s.kind])).toEqual([['supply-run', 'prepared'], ['halden-emergency', 'prepared, edited'], ['scenario-mine', 'written by hand']])
  expect(found[0]!.bytes).toBeGreaterThan(0)
  const text = wipeText(found, false)
  expect(text).toContain(`Workspace ${ws}: 2 Runs, 2 scenarios written or edited by hand, 1 engineering comparisons`)
  expect(text).toContain('scenario scenario-mine "Mine" (written by hand)')
  expect(text).toContain('An assistant room scoped to one of these Runs stays, and points at nothing.')
  expect(text).toContain('Nothing was removed')
  expect((await readdir(join(world, 'workspaces', ws, 'world'))).sort()).toEqual(['engineering', 'scenarios', 'scenes', 'simulation-runs', 'workspace.json'])
})

test('applied, it removes the three old folders of each Workspace and nothing else', async () => {
  const world = await oldData()
  await wipe(await oldWorkspaces(world))
  expect((await readdir(join(world, 'workspaces', ws, 'world'))).sort()).toEqual(['scenes', 'workspace.json'])
  expect(wipeText(await oldWorkspaces(world), false)).toBe('Nothing to remove: no Workspace holds old Runs, a Scenario Library or saved engineering comparisons.')
})
