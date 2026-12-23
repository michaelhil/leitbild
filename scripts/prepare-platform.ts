import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { KnowledgeSnapshot } from '../packages/knowledge/src/index.ts'
import { git } from './git.ts'
import { leitbildPaths } from './own-check.ts'
import { requireReceipt } from './receipt.ts'

const repository = resolve(import.meta.dir, '..')

export const knowledgeRepositoryPath = (codeRoot: string): string =>
  resolve(process.env.LEITBILD_KNOWLEDGE_REPOSITORY ?? join(codeRoot, '../Leitbild-wiki'))

export const cleanRevision = async (root: string): Promise<string> => {
  if (await git(root, 'status', '--porcelain', '--untracked-files=all', '--', ...leitbildPaths)) {
    throw new Error(`Commit or move outstanding files before preparing a release: ${root}`)
  }
  return await git(root, 'rev-parse', '--verify', 'HEAD^{commit}')
}

const run = async (cwd: string, ...args: string[]): Promise<void> => {
  const child = Bun.spawn([process.execPath, '--no-env-file', ...args], { cwd, stdout: 'inherit', stderr: 'inherit' })
  const code = await child.exited
  if (code !== 0) throw new Error(`bun ${args.join(' ')} failed with exit code ${code}`)
}

export const publicationIn = (root: string): Promise<string> => Bun.file(join(root, 'knowledge/snapshot.json')).text()

interface CleanInputs {
  readonly codeRoot: string
  readonly knowledgeRoot: string
  readonly codeRevision?: string
  readonly knowledgeRevision?: string
}

/** Runs `consume` in a temporary checkout that holds only committed code, the frozen dependencies and the wiki's publication. */
export const withCleanCopy = async <T>(options: CleanInputs, consume: (root: string, codeRevision: string, knowledge: KnowledgeSnapshot) => Promise<T>): Promise<T> => {
  const { codeRoot, knowledgeRoot } = options
  const [codeRevision, knowledgeRevision] = await Promise.all([cleanRevision(codeRoot), cleanRevision(knowledgeRoot)])
  if (options.codeRevision !== undefined && options.codeRevision !== codeRevision) throw new Error('Code revision changed after release preflight')
  if (options.knowledgeRevision !== undefined && options.knowledgeRevision !== knowledgeRevision) throw new Error('Knowledge revision changed after release preflight')
  console.log(`Preparing code ${codeRevision} with knowledge ${knowledgeRevision}`)

  const directory = await mkdtemp(join(tmpdir(), 'leitbild-prepare-'))
  const root = join(directory, 'code')
  try {
    // Only committed inputs enter this checkout. In particular, an ignored
    // snapshot, build output or local configuration cannot enter the release.
    // The files are exactly those committed: Git for Windows would give them Windows' line endings.
    await git(directory, 'clone', '--config', 'core.autocrlf=false', '--quiet', '--shared', '--no-checkout', codeRoot, root)
    await git(root, 'checkout', '--quiet', '--detach', codeRevision)
    const expectedBun = (await Bun.file(join(root, '.bun-version')).text()).trim()
    if (Bun.version !== expectedBun) throw new Error(`Bun ${expectedBun} required; found ${Bun.version}`)
    await run(root, 'install', '--frozen-lockfile')
    await run(root, 'run', 'knowledge:publish', knowledgeRoot)
    const knowledge = JSON.parse(await publicationIn(root)) as KnowledgeSnapshot
    if (knowledge.revision !== knowledgeRevision) throw new Error('Knowledge revision changed after release preflight')
    return await consume(root, codeRevision, knowledge)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

/** Builds a clean copy and starts it once. A release (`release`) is prepared only from files that passed the whole check (validate.ts). */
export const withPreparedPlatform = async <T>(options: CleanInputs & { readonly release: boolean; readonly forceCheck?: ReadonlyArray<string> }, consume: (root: string, codeRevision: string, knowledge: KnowledgeSnapshot) => Promise<T>): Promise<T> => {
  // Pinned before the receipt is read: the pair that is built is the pair the receipt is for.
  const codeRevision = options.codeRevision ?? await cleanRevision(options.codeRoot), knowledgeRevision = await cleanRevision(options.knowledgeRoot)
  if (options.release) await requireReceipt(options.codeRoot, codeRevision, knowledgeRevision, options.forceCheck)
  return await withCleanCopy({ ...options, codeRevision, knowledgeRevision }, async (root, codeRevision, knowledge) => {
    const publication = await publicationIn(root)
    await run(root, 'run', 'build')
    await run(root, 'run', 'dev:smoke', `--knowledge-revision=${knowledge.revision}`)
    if (await publicationIn(root) !== publication) throw new Error('The build or the smoke modified the prepared publication')
    return await consume(root, codeRevision, knowledge)
  })
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  if (args.length > 1) throw new Error('Usage: bun run verify [path/to/Leitbild-wiki]')
  await withPreparedPlatform({ codeRoot: repository, knowledgeRoot: args[0] ? resolve(args[0]) : knowledgeRepositoryPath(repository), release: false },
    async () => console.log('Pinned platform verification passed'))
}
