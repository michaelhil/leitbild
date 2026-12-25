// Apps of this repository with a whole check and a release of their own: Synergon (apps/synergon, `bun run check` and `bun run deploy`
// there) and Leitfaden (apps/leitfaden, `bun run check` and `bun run release` there). Leitbild's checks leave them to it, and its receipt and its clean-tree rule are for the rest of the repository: a change there
// neither voids a Leitbild receipt nor stops a Leitbild release. A change to a package or a root file is in both.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const OWN_CHECK: ReadonlyArray<string> = ['apps/synergon', 'apps/leitfaden']
export const hasOwnCheck = (path: string): boolean => OWN_CHECK.some(folder => path === folder || path.startsWith(`${folder}/`))
/** For git: every path but those apps. */
export const leitbildPaths: ReadonlyArray<string> = ['.', ...OWN_CHECK.map(folder => `:(exclude)${folder}`)]

const run = async (cwd: string, env: Record<string, string>, ...args: string[]): Promise<string> => {
  const child = Bun.spawn(['git', ...args], { cwd, env: { ...process.env, ...env }, stdout: 'pipe', stderr: 'pipe' })
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  if (code !== 0) throw new Error(`git ${args[0]} failed in ${cwd}: ${stderr.trim()}`)
  return stdout.trim()
}
/** The tree of a commit without those apps: what a Leitbild receipt is for. */
export const leitbildTree = async (root: string, commit: string): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'leitbild-tree-')), env = { GIT_INDEX_FILE: join(dir, 'index') }
  try {
    await run(root, env, 'read-tree', commit)
    // -f: this index is a file of its own, and without it git refuses a commit whose files the folder has since changed.
    await run(root, env, 'rm', '-r', '-q', '-f', '--cached', '--ignore-unmatch', '--', ...OWN_CHECK)
    return await run(root, env, 'write-tree')
  } finally { await rm(dir, { recursive: true, force: true }) }
}
