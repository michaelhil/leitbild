// The one wipe of the release that keeps scenes: World no longer reads what older releases kept for each Workspace,
// its Simulation Runs (`world/simulation-runs/`), its Scenario Library (`world/scenarios/`) and the engineering
// comparisons saved from those Runs (`world/engineering/`). Nothing is converted. By default it only says what it
// would remove; `--apply` removes those three folders per Workspace and nothing else. An assistant room scoped to one
// of those Runs stays, and points at nothing after it, as after a Delete.
//
// Used once: it stays only until the owner's yes and its run on the server; then this script and its test are
// deleted (commit "wipe done"). No tool is kept for a store that no longer exists.
//
//   bun apps/world/scripts/wipe-old-runs.ts --world <LEITBILD_DATA_DIR> [--apply]
import { lstat, readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'

export interface OldScenario { readonly id: string; readonly title?: string; readonly kind: 'written by hand' | 'prepared, edited' | 'prepared' }
export interface OldWorkspace {
  readonly workspaceId: string
  readonly runs: ReadonlyArray<string>
  readonly scenarios: ReadonlyArray<OldScenario>
  readonly comparisons: ReadonlyArray<string>
  readonly bytes: number
  readonly folders: ReadonlyArray<string>
}

const exists = async (path: string): Promise<boolean> => {
  try { await lstat(path); return true } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error }
}
const folderNames = async (path: string): Promise<string[]> =>
  (await exists(path)) ? (await readdir(path, { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name).sort() : []
const bytesOf = async (path: string): Promise<number> => {
  const stat = await lstat(path)
  if (!stat.isDirectory()) return stat.size
  let total = 0
  for (const entry of await readdir(path)) total += await bytesOf(join(path, entry))
  return total
}
const readJson = async (path: string): Promise<unknown> => (await exists(path)) ? JSON.parse(await readFile(path, 'utf8')) as unknown : undefined
const isTable = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** The old Scenario Library's definitions: written by hand (no seed), a prepared one edited, or a prepared one as shipped. */
const scenariosIn = async (library: string): Promise<OldScenario[]> => {
  const catalog = await readJson(join(library, 'catalog.json'))
  const definitions = isTable(catalog) && Array.isArray(catalog.definitions) ? catalog.definitions.filter(isTable) : []
  return definitions.map(definition => ({
    id: String(definition.id),
    ...(typeof definition.title === 'string' ? { title: definition.title } : {}),
    kind: definition.seedRevisionId === undefined ? 'written by hand' as const
      : definition.seedRevisionId !== definition.currentRevisionId ? 'prepared, edited' as const : 'prepared' as const,
  }))
}

/** What the wipe would remove in each Workspace under World's data folder. */
export const oldWorkspaces = async (worldData: string): Promise<OldWorkspace[]> => {
  const found: OldWorkspace[] = []
  for (const workspaceId of await folderNames(join(worldData, 'workspaces'))) {
    const root = join(worldData, 'workspaces', workspaceId, 'world')
    const folders = [join(root, 'simulation-runs'), join(root, 'scenarios'), join(root, 'engineering')]
    const there: string[] = []
    for (const folder of folders) if (await exists(folder)) there.push(folder)
    if (there.length === 0) continue
    let bytes = 0
    for (const folder of there) bytes += await bytesOf(folder)
    found.push({
      workspaceId,
      runs: await folderNames(folders[0]!),
      scenarios: await scenariosIn(folders[1]!),
      comparisons: await folderNames(folders[2]!),
      bytes,
      folders: there,
    })
  }
  return found
}

export const wipeText = (workspaces: ReadonlyArray<OldWorkspace>, applied: boolean): string => {
  if (workspaces.length === 0) return 'Nothing to remove: no Workspace holds old Runs, a Scenario Library or saved engineering comparisons.'
  const lines = workspaces.flatMap(w => [
    `Workspace ${w.workspaceId}: ${w.runs.length} Runs, ${w.scenarios.filter(s => s.kind !== 'prepared').length} scenarios written or edited by hand, ${w.comparisons.length} engineering comparisons, ${w.bytes} bytes`,
    ...w.runs.map(id => `  run ${id}`),
    ...w.scenarios.filter(s => s.kind !== 'prepared').map(s => `  scenario ${s.id}${s.title === undefined ? '' : ` "${s.title}"`} (${s.kind})`),
    ...w.comparisons.map(id => `  engineering comparison ${id}`),
    ...w.folders.map(folder => `  ${applied ? 'removed' : 'would remove'} ${folder}`),
  ])
  const bytes = workspaces.reduce((sum, w) => sum + w.bytes, 0)
  return [
    ...lines,
    `${applied ? 'Removed' : 'Would remove'} ${bytes} bytes in ${workspaces.length} Workspaces.${applied ? '' : ' Nothing was removed (dry run; --apply removes).'}`,
    'An assistant room scoped to one of these Runs stays, and points at nothing.',
  ].join('\n')
}

/** Removes the old folders listed (only `world/simulation-runs/`, `world/scenarios/` and `world/engineering/` of each Workspace). */
export const wipe = async (workspaces: ReadonlyArray<OldWorkspace>): Promise<void> => {
  for (const w of workspaces) for (const folder of w.folders) await rm(folder, { recursive: true, force: true })
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const value = (flag: string): string | undefined => { const at = args.indexOf(flag); return at < 0 ? undefined : args[at + 1] }
  const worldData = value('--world'), apply = args.includes('--apply')
  if (worldData === undefined) throw new Error('usage: bun apps/world/scripts/wipe-old-runs.ts --world <LEITBILD_DATA_DIR> [--apply]')
  const workspaces = await oldWorkspaces(worldData)
  if (apply) await wipe(workspaces)
  console.log(wipeText(workspaces, apply))
}
