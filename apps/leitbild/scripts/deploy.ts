#!/usr/bin/env bun

import { chmod, copyFile, lstat, mkdir, mkdtemp, readlink, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, posix, relative, resolve } from 'node:path'
import { openedSince, validateKnowledgeSources } from '@leitbild/knowledge/publish'
import { cleanRevision, knowledgeRepositoryPath, withPreparedPlatform } from '../../../scripts/prepare-platform.ts'
import { everyScenarioStarts } from './start-scenarios.ts'
import type { KnowledgeSnapshot } from '@leitbild/knowledge'
import { unnamed } from '../../../scripts/commit-names.ts'
import { programDigest, type Ask } from './release-login-server.ts'
import { activeReleaseScript, APP_ID, PUBLIC_HEALTH_URL, releaseScript, REQUIRED_BUN_VERSION, STATE_ROOT } from './release-on-server.ts'

export { caddySnippetPreflight, moduleRoutingPreflight, releaseActivation } from './release-on-server.ts'

const SSH_HOST = process.env.LEITBILD_SSH_HOST ?? 'samsinn'
/** The login that can only release (deploy/README.md). */
const RELEASE_LOGIN = process.env.LEITBILD_RELEASE_LOGIN ?? 'leitbild-release'
const WORKSPACE_ROOT = resolve(import.meta.dir, '../../..')
export const PRODUCTION_DEPENDENCY_WORKSPACE_PATHS = [
  'packages/contracts',
  'packages/module-runtime',
  'packages/procmd',
  'packages/knowledge',
  'packages/components',
  'packages/street',
  'packages/map',
  'packages/sea',
  'packages/scenario',
  'packages/schedule',
  'packages/view',
  'packages/workplace',
] as const
/** Workspaces in the lockfile that Leitbild's release leaves out, manifest and all: apps released by themselves to a site of their own
 *  (Synergon: `bun run deploy` in apps/synergon). The frozen install takes the same packages without them (tried 20 December 2026: 328 either
 *  way; with Synergon's manifest 330 and 24 MB more). */
export const RELEASED_BY_THEMSELVES_WORKSPACE_PATHS = ['apps/synergon', 'apps/leitfaden'] as const
/** Workspaces in the lockfile that no production app uses: only their manifests go along, so the install matches the lockfile. */
export const INSTALL_MANIFEST_ONLY_WORKSPACE_PATHS = [
  'packages/integration-tests',
] as const
/**
 * The public repository a release must be built from. World's browser bundle
 * contains AGPL-3.0-only OpenBridge code, whose licence notice names this
 * repository as its corresponding source (apps/world/src/drawing/openbridge-notice.ts).
 */
export const PUBLIC_CODE_REPOSITORY = 'https://github.com/michaelhil/leitbild'

interface Options {
  readonly dryRun: boolean
  readonly yes: boolean
  readonly install: boolean
  readonly releaseLogin: boolean
  readonly forceCheck: ReadonlyArray<string>
}

interface ArtifactEntry {
  readonly source: string
  readonly target: string
}

interface DeploymentManifest {
  readonly schemaVersion: 1
  readonly app: typeof APP_ID
  readonly releaseId: string
  readonly createdAt: string
  readonly baseCommit: string
  readonly codeRepository: string
  readonly knowledgeRevision: string
  readonly branch: string
  readonly dirty: boolean
  readonly worktreeStatus: ReadonlyArray<string>
  readonly sourceDigest: string
  readonly dependencyPackagesDigest: string
  readonly fileCount: number
  readonly persistentRootsExcluded: ReadonlyArray<string>
}

const usage = (): string => `Usage: bun run deploy -- [--dry-run] [--yes] [--install | --release-login] [--force-check "<test>,<test>"]

  --dry-run  Package without contacting production
  --yes      Skip the interactive production confirmation
  --install  Install the service, state directory, environment, and Caddy topology
  --release-login  Go over the login that can only release, and not over the administrator's. Not with --install
  --force-check  Release although the whole check's last run failed: name exactly its failed tests, as the refusal prints them
`

export const parseDeployArgs = (args: ReadonlyArray<string>): Options => {
  let dryRun = false
  let yes = false
  let install = false
  let releaseLogin = false
  let forceCheck: ReadonlyArray<string> = []
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!
    if (arg === '--force-check') forceCheck = (args[++index] ?? '').split(',').map(name => name.trim()).filter(Boolean)
    else if (arg.startsWith('--force-check=')) forceCheck = arg.slice('--force-check='.length).split(',').map(name => name.trim()).filter(Boolean)
    else if (arg === '--dry-run') dryRun = true
    else if (arg === '--yes') yes = true
    else if (arg === '--install') install = true
    else if (arg === '--release-login') releaseLogin = true
    else if (arg === '--help' || arg === '-h') {
      console.log(usage())
      process.exit(0)
    } else throw new Error(`Unknown argument: ${arg}\n\n${usage()}`)
  }
  if (install && releaseLogin) throw new Error('--install changes the server itself: it goes over the administrator\'s login only')
  return { dryRun, yes, install, releaseLogin, forceCheck }
}

const run = async (label: string, command: ReadonlyArray<string>, cwd = WORKSPACE_ROOT): Promise<void> => {
  console.log(`\n→ ${label}`)
  const child = Bun.spawn([...command], { cwd, stdout: 'inherit', stderr: 'inherit' })
  const code = await child.exited
  if (code !== 0) throw new Error(`${label} failed with exit code ${code}`)
}

const capture = async (command: ReadonlyArray<string>, cwd = WORKSPACE_ROOT): Promise<string> => {
  const child = Bun.spawn([...command], { cwd, stdout: 'pipe', stderr: 'pipe' })
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  if (code !== 0) throw new Error(`${command.join(' ')} failed (${code}): ${stderr.trim()}`)
  return stdout
}

/** ssh and tar. On Windows Git's own, so that a release is the same one from PowerShell and from Git Bash: Windows' own tar cannot set file modes. */
export const unixProgram = async (name: 'ssh' | 'tar', platform: NodeJS.Platform = process.platform): Promise<string> => {
  if (platform !== 'win32') return name
  const path = resolve((await capture(['git', '--exec-path'])).trim(), '../../../usr/bin', `${name}.exe`)
  if (!await Bun.file(path).exists()) throw new Error(`Git for Windows is needed for its ${name}: not found at ${path}`)
  return path
}

/** What one login sends: the script, a zero byte and, right behind it, the bytes the script reads from its standard input. The script does not
 *  go into the command, which Git's programs on Windows cut off at 8 KB. The shell itself reads it, and no further than the zero byte: another
 *  program may read ahead and swallow what follows (macOS' head does). A script cut short on the way has no zero byte and does not run.
 *  The file is read here: as a part of a Blob, Bun 1.4.0 takes a file it has not read for an empty one, and says nothing. */
export const remoteInput = async (script: string, file?: string): Promise<{ readonly command: string; readonly stdin: Blob }> => ({
  command: `exec bash -c 'IFS= read -r -d "" script && exec bash -c "$script"'`,
  stdin: new Blob([script, '\0', ...(file === undefined ? [] : [await Bun.file(file).bytes()])]),
})

/** Every call is a login of its own. Several within seconds can look like an attack and get this machine shut out, so a release makes two:
 *  one before the build and one after it. */
const onHost = async (does: string | Ask, file?: string): Promise<string> => {
  // The login that can only release has its scripts on the server: it is told in one line what is asked, and the file follows that line.
  const [to, stdin] = typeof does === 'string' ? await remoteInput(does, file).then(({ command, stdin }) => [[SSH_HOST, command], stdin] as const)
    : [['-T', RELEASE_LOGIN], new Blob([`${JSON.stringify(does)}\n`, ...(file === undefined ? [] : [await Bun.file(file).bytes()])])] as const
  const child = Bun.spawn([await unixProgram('ssh'), ...to], { stdin, stdout: 'pipe', stderr: 'inherit' })
  const said: string[] = [], decoder = new TextDecoder()
  for await (const part of child.stdout) {
    const text = decoder.decode(part, { stream: true })
    said.push(text)
    if (file !== undefined) process.stdout.write(text)
  }
  const code = await child.exited
  if (code !== 0) throw new Error(`The command on ${typeof does === 'string' ? SSH_HOST : RELEASE_LOGIN} failed with exit code ${code}`)
  return said.join('')
}

const trackedFiles = async (root: string): Promise<string[]> => {
  const raw = await capture(['git', 'ls-files', '-z', '--cached'], root)
  return raw.split('\0').filter(Boolean).sort()
}

const isDevelopmentOnlyPath = (path: string): boolean =>
  /(?:^|\/)(?:tests?|fixtures|__fixtures__|__tests__|__snapshots__)(?:\/|$)/.test(path)
  || /\.(?:test|spec)(?:-d)?\.[cm]?[jt]sx?$/.test(path)

export const isProductionSourcePath = (workspace: 'host' | 'world' | 'agents' | 'planning' | 'package', path: string): boolean => {
  if (isDevelopmentOnlyPath(path)) return false
  if (workspace === 'host') {
    return path === 'package.json'
      || path.startsWith('src/')
      || path.startsWith('scripts/')
      // The agents' manual, served at /llms.txt.
      || path === 'manual/llms.txt'
      || path === 'deploy/Caddyfile'
      || path === 'deploy/sites/leitbild.caddy'
      || /^deploy\/leitbild-(?:host|world|agents|planning|sessions)\.service$/.test(path)
      || path.startsWith('deploy/retired/')
  }
  // World reads the reports of its plant model checks from docs/assets while running (credibility-query.ts).
  if (workspace === 'world') return path === 'package.json' || path.startsWith('src/') || path.startsWith('docs/assets/')
  if (workspace === 'agents') {
    return path === 'package.json'
      || path.startsWith('src/')
      || path.startsWith('examples/scripts/')
      || path.startsWith('skills/')
      || path.startsWith('tools/')
  }
  // packages/view imports its lists of levers, keys and sticks from input/, beside its src/.
  return path === 'package.json' || path.startsWith('src/') || path.startsWith('input/')
}

export const isProductKnowledgePath = (path: string): boolean =>
  path === 'README.md'
  || path === 'CONTEXT-MAP.md'
  || path.startsWith('docs/')
  || path.startsWith('contexts/')
  || (/^apps\/[^/]+\/README\.md$/.test(path) && !RELEASED_BY_THEMSELVES_WORKSPACE_PATHS.some(app => path.startsWith(`${app}/`)))
  || /^packages\/[^/]+\/README\.md$/.test(path)

/** A Git remote URL in one form, so an SSH and an HTTPS remote of the same repository compare equal. */
export const normalizedRepositoryUrl = (url: string): string => url.trim()
  .replace(/^git@([^:]+):/, 'https://$1/')
  .replace(/^ssh:\/\/git@([^/]+)\//, 'https://$1/')
  .replace(/\.git$/, '')
  .replace(/\/$/, '')

/** Why the base commit's source is not public, or null: origin is not the public repository, or no branch of it contains the commit. */
export const publicSourceRefusal = (input: {
  readonly publicRepository: string
  readonly codeRepository: string
  readonly baseCommit: string
  /** The branches of origin, as last fetched, that contain the base commit. */
  readonly containingRefs: ReadonlyArray<string>
}): string | null => {
  if (normalizedRepositoryUrl(input.codeRepository) !== normalizedRepositoryUrl(input.publicRepository)) {
    return `Refusing to deploy: origin is ${input.codeRepository}, not the public repository ${input.publicRepository} that World's AGPL notice names as the corresponding source.`
  }
  if (input.containingRefs.length === 0) {
    return `Refusing to deploy: base commit ${input.baseCommit} is on no branch of the public origin ${input.publicRepository}, so the AGPL corresponding source of World's bundle would not be public. Push it first.`
  }
  return null
}

const publicSourceRefs = async (root: string, publicRepository: string, baseCommit: string): Promise<ReadonlyArray<string>> => {
  const codeRepository = (await capture(['git', 'remote', 'get-url', 'origin'], root)).trim()
  await capture(['git', 'fetch', '--quiet', '--prune', 'origin'], root)
  const containingRefs = (await capture(['git', 'for-each-ref', `--contains=${baseCommit}`, '--format=%(refname)', 'refs/remotes/origin/'], root))
    .split('\n').filter(ref => ref !== '' && ref !== 'refs/remotes/origin/HEAD')
  const sourceRefusal = publicSourceRefusal({ publicRepository, codeRepository, baseCommit, containingRefs })
  if (sourceRefusal !== null) throw new Error(sourceRefusal)
  return containingRefs
}

/** Only a clean release with public corresponding source may ship the World bundle. */
export const assertPublicWorldSource = async (root: string, publicRepository: string): Promise<{ readonly baseCommit: string; readonly containingRefs: ReadonlyArray<string> }> => {
  const baseCommit = await cleanRevision(root)
  return { baseCommit, containingRefs: await publicSourceRefs(root, publicRepository, baseCommit) }
}

const directoryFiles = async (root: string, child: string): Promise<string[]> => {
  const files: string[] = []
  const visit = async (directory: string): Promise<void> => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) await visit(path)
      else files.push(relative(root, path).replaceAll('\\', '/'))
    }
  }
  await visit(join(root, child))
  return files
}

const entriesFor = async (
  root: string,
  targetRoot: string,
  workspace: 'host' | 'world' | 'agents' | 'planning' | 'package',
  extra: ReadonlyArray<string> = [],
): Promise<ArtifactEntry[]> => {
  const entries: ArtifactEntry[] = []
  for (const path of [...new Set([...await trackedFiles(root), ...extra])].sort()) {
    if (path.startsWith('/') || path.split('/').includes('..')) throw new Error(`Unsafe source path: ${path}`)
    if (!isProductionSourcePath(workspace, path)) continue
    const source = join(root, path)
    const stat = await lstat(source).catch(error => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    })
    if (stat === null) continue
    if (stat.isFile() || stat.isSymbolicLink()) entries.push({ source, target: posix.join(targetRoot, path) })
  }
  return entries
}

const digestEntries = async (entries: ReadonlyArray<ArtifactEntry>): Promise<string> => {
  const hasher = new Bun.CryptoHasher('sha256')
  for (const entry of [...entries].sort((left, right) => left.target.localeCompare(right.target))) {
    const stat = await lstat(entry.source)
    hasher.update(entry.target)
    hasher.update('\0')
    if (stat.isSymbolicLink()) hasher.update(await readlink(entry.source))
    else hasher.update(await Bun.file(entry.source).arrayBuffer())
    hasher.update('\0')
  }
  return hasher.digest('hex')
}

const sha256File = async (path: string): Promise<string> => {
  const hasher = new Bun.CryptoHasher('sha256')
  hasher.update(await Bun.file(path).arrayBuffer())
  return hasher.digest('hex')
}

const copyEntries = async (entries: ReadonlyArray<ArtifactEntry>, stageRoot: string): Promise<void> => {
  for (const entry of entries) {
    const target = join(stageRoot, entry.target)
    const stat = await lstat(entry.source)
    await mkdir(dirname(target), { recursive: true })
    if (stat.isSymbolicLink()) await symlink(await readlink(entry.source), target)
    else {
      await copyFile(entry.source, target)
      await chmod(target, stat.mode & 0o777)
    }
  }
}

export const referencedInspectionEntries = async (
  root: string, knowledge: KnowledgeSnapshot, existing: ReadonlyArray<ArtifactEntry>,
): Promise<ReadonlyArray<ArtifactEntry>> => {
  const paths = await validateKnowledgeSources(knowledge, root)
  const tracked = new Set((await capture(['git', 'ls-files', '-z', '--cached'], root)).split('\0'))
  const byTarget = new Map(existing.map(entry => [entry.target, entry]))
  const additions: ArtifactEntry[] = []
  for (const path of paths) {
    if (!tracked.has(path)) throw new Error(`Wiki inspection source must be tracked in Git: ${path}`)
    const source = join(root, path), prior = byTarget.get(path)
    if (prior && resolve(prior.source) !== resolve(source)) throw new Error(`Conflicting inspection artifact target: ${path}`)
    if (!prior) additions.push({ source, target: path })
  }
  return additions
}

/** Darwin's tar needs its flags to exclude host metadata. Windows keeps no Unix modes and tar guesses them there, so they are stated: files
 *  0644, folders 0755, as on the other platforms, where no released file is executable; --force-local, or "C:" would name another computer. */
export const artifactTarArguments = (archivePath: string, stageRoot: string, platform: NodeJS.Platform = process.platform): string[] =>
  [...(platform === 'darwin' ? ['--no-mac-metadata', '--no-xattrs'] : platform === 'win32' ? ['--force-local', '--mode=a-x,u=rwX,go=rX'] : []),
    '-czf', archivePath, '-C', stageRoot, '.']

export const createArtifact = async (root: string, baseCommit: string, branch: string, knowledge: KnowledgeSnapshot) => {
  const tempRoot = await mkdtemp(join(tmpdir(), 'leitbild-release-'))
  try {
    const stageRoot = join(tempRoot, 'stage')
    const archivePath = join(tempRoot, 'release.tgz')
    await mkdir(stageRoot)
    const hostRoot = join(root, 'apps/leitbild')
    const worldRoot = join(root, 'apps/world')
    const agentsRoot = join(root, 'apps/agents')
    const planningRoot = join(root, 'apps/planning')
    const hostEntries = await entriesFor(hostRoot, 'apps/leitbild', 'host', [...await directoryFiles(hostRoot, 'src/ui/dist'), ...await directoryFiles(hostRoot, 'src/scenario-page/dist')])
    const worldEntries = await entriesFor(worldRoot, 'apps/world', 'world', [...await directoryFiles(worldRoot, 'src/ui/dist'), ...await directoryFiles(worldRoot, 'src/views/dist')])
    const agentsEntries = await entriesFor(agentsRoot, 'apps/agents', 'agents', [
      'src/ui/dist.css',
      ...await directoryFiles(agentsRoot, 'src/ui/dist'),
    ])
    const planningEntries = await entriesFor(planningRoot, 'apps/planning', 'planning', await directoryFiles(planningRoot, 'src/ui/dist'))
    const rootEntries: ArtifactEntry[] = ['package.json', 'bun.lock', 'LICENSE', 'NOTICE.md', 'knowledge/snapshot.json'].map(path => ({ source: join(root, path), target: path }))
    const productKnowledgeEntries: ArtifactEntry[] = (await trackedFiles(root))
      .filter(path => isProductKnowledgePath(path) && !isDevelopmentOnlyPath(path))
      .map(path => ({ source: join(root, path), target: path }))
    const installManifestEntries: ArtifactEntry[] = INSTALL_MANIFEST_ONLY_WORKSPACE_PATHS.map(path => ({
      source: join(root, path, 'package.json'),
      target: posix.join(path, 'package.json'),
    }))
    const dependencyPackageEntries = (await Promise.all(
      PRODUCTION_DEPENDENCY_WORKSPACE_PATHS.map(path => entriesFor(join(root, path), path, 'package')),
    )).flat()
    const entries = [
      ...rootEntries,
      ...productKnowledgeEntries,
      ...hostEntries,
      ...worldEntries,
      ...agentsEntries,
      ...planningEntries,
      ...dependencyPackageEntries,
      ...installManifestEntries,
    ]
    // A wiki may inspect a research/build script without making its directory a
    // production dependency. Ship exactly its allowed, validated code references.
    entries.push(...await referencedInspectionEntries(root, knowledge, entries))
    const sourceDigest = await digestEntries(entries)
    const dependencyPackagesDigest = await digestEntries(dependencyPackageEntries)
    const createdAt = new Date().toISOString()
    if ((await capture(['git', 'status', '--porcelain', '--untracked-files=no'], root)).trim()) throw new Error('Validation modified committed release inputs')
    const manifest: DeploymentManifest = {
      schemaVersion: 1,
      app: APP_ID,
      releaseId: `${createdAt.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}-${baseCommit.slice(0, 10)}-${sourceDigest.slice(0, 10)}`,
      createdAt,
      baseCommit,
      codeRepository: PUBLIC_CODE_REPOSITORY,
      knowledgeRevision: knowledge.revision,
      branch,
      dirty: false,
      worktreeStatus: [],
      sourceDigest,
      dependencyPackagesDigest,
      fileCount: entries.length,
      persistentRootsExcluded: [STATE_ROOT],
    }
    await copyEntries(entries, stageRoot)
    await validateKnowledgeSources(knowledge, stageRoot)
    await writeFile(join(stageRoot, 'DEPLOYMENT.json'), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o644 })
    await run('Create immutable Leitbild artifact', [await unixProgram('tar'), ...artifactTarArguments(archivePath, stageRoot)])
    // The archive is made: what is installed beside its files now is not in it.
    console.log('\n→ Start every scenario from the packed files')
    await everyScenarioStarts(stageRoot)
    return {
      archivePath,
      archiveChecksum: await sha256File(archivePath),
      lockChecksum: await sha256File(join(root, 'bun.lock')),
      manifest,
      cleanup: () => rm(tempRoot, { recursive: true, force: true }),
    }
  } catch (error) {
    await rm(tempRoot, { recursive: true, force: true })
    throw error
  }
}

type Artifact = Pick<Awaited<ReturnType<typeof createArtifact>>, 'manifest' | 'lockChecksum' | 'archiveChecksum'>
const onServer = ({ manifest, lockChecksum, archiveChecksum }: Artifact) => ({
  releaseId: manifest.releaseId, knowledgeRevision: manifest.knowledgeRevision, dependencyPackagesDigest: manifest.dependencyPackagesDigest, lockChecksum, archiveChecksum,
  packages: PRODUCTION_DEPENDENCY_WORKSPACE_PATHS, manifestsOnly: INSTALL_MANIFEST_ONLY_WORKSPACE_PATHS,
})
export const remoteDeploy = (artifact: Artifact, remoteArchive: string, install: boolean, expectedActiveRelease: string | null): string =>
  releaseScript({ ...onServer(artifact), expectedActiveRelease }, remoteArchive, install)
const releaseAsk = async (artifact: Artifact, expectedActiveRelease: string): Promise<Ask> =>
  ({ do: 'release', program: await programDigest(import.meta.dir), release: { ...onServer(artifact), expectedActiveRelease } })

const confirmMutation = (id: string, yes: boolean): void => {
  if (yes) return
  if (!process.stdin.isTTY) throw new Error('Refusing production mutation without --yes')
  if (prompt(`Deploy Leitbild ${id} to production? Type "deploy" to continue:`) !== 'deploy') throw new Error('Deployment cancelled')
}

const observeActiveRelease = async (baseCommit: string, install: boolean, releaseLogin: boolean) => {
  const output = await onHost(releaseLogin ? { do: 'look', program: await programDigest(import.meta.dir) } : activeReleaseScript)
  const active = JSON.parse(output) as { releaseId?: string; baseCommit?: string; knowledgeRevision?: string; dirty?: boolean } | null
  if (active === null && install) return null
  if (active?.dirty !== false || !active.releaseId || !active.baseCommit || !active.knowledgeRevision
    || !/^[a-f0-9]{40}$/.test(active.baseCommit) || !/^[a-f0-9]{40}$/.test(active.knowledgeRevision)) {
    throw new Error('Active release lacks clean code and knowledge identities')
  }
  await capture(['git', 'merge-base', '--is-ancestor', active.baseCommit, baseCommit]).catch(error => {
    throw new Error(`Active release ${active.releaseId} is not an ancestor of the candidate`, { cause: error })
  })
  return { releaseId: active.releaseId, knowledgeRevision: active.knowledgeRevision }
}

/** The wiki that the live site serves, as anybody may read it: a dry run goes over no login. */
const publicKnowledgeRevision = async (): Promise<string> => {
  const answer = await fetch(new URL('/api/knowledge/index', PUBLIC_HEALTH_URL), { signal: AbortSignal.timeout(20_000) })
  if (!answer.ok) throw new Error(`the live site answered ${answer.status}`)
  const { revision } = await answer.json() as { readonly revision?: string }
  if (!/^[a-f0-9]{40}$/.test(revision ?? '')) throw new Error('the live site says no revision of its wiki')
  return revision!
}
/** What the owner is to know before the yes: what a release opens to everybody stays known, also when it is closed again. */
export const openedInWords = (opened: Awaited<ReturnType<typeof openedSince>>): string => {
  const list = (was: (typeof opened)[number]['was'], words: string): string[] => {
    const paths = opened.filter(page => page.was === was).map(({ path }) => `  ${path}`)
    return paths.length === 0 ? [] : [`${words} (${paths.length}):`, ...paths]
  }
  return opened.length === 0 ? 'This release opens no page of the wiki to everybody that was not open before'
    : [...list('closed', 'CLOSED UNTIL NOW, and open to everybody with this release'), ...list('not there', 'New pages of the wiki, open to everybody')].join('\n')
}

const main = async (): Promise<void> => {
  const options = parseDeployArgs(process.argv.slice(2))
  if (Bun.version !== REQUIRED_BUN_VERSION) throw new Error(`Bun ${REQUIRED_BUN_VERSION} required; found ${Bun.version}`)
  // Before anything is built: a release whose World bundle would lack public corresponding source is refused, a dry run too.
  const { baseCommit } = await assertPublicWorldSource(WORKSPACE_ROOT, PUBLIC_CODE_REPOSITORY)
  // Said, and no reason to stop: the place to refuse is the short check, before a commit is on main.
  const nameless = await unnamed(WORKSPACE_ROOT, baseCommit)
  if (nameless !== null) console.log(nameless)
  const activeRelease = options.dryRun ? null : await observeActiveRelease(baseCommit, options.install, options.releaseLogin)
  const branch = (await capture(['git', 'branch', '--show-current'])).trim() || '(detached)'
  const knowledgeRoot = knowledgeRepositoryPath(WORKSPACE_ROOT)
  const artifact = await withPreparedPlatform({
    codeRoot: WORKSPACE_ROOT, knowledgeRoot, codeRevision: baseCommit, release: true, forceCheck: options.forceCheck,
  }, async (root, revision, knowledge) => {
    if (activeRelease !== null) {
      await capture(['git', 'merge-base', '--is-ancestor', activeRelease.knowledgeRevision, knowledge.revision], knowledgeRoot).catch(error => {
        throw new Error(`Active knowledge ${activeRelease.knowledgeRevision} is not an ancestor of the candidate`, { cause: error })
      })
    }
    // A first installation has nothing to compare with. A dry run says so where the live site does not answer, and goes on.
    if (activeRelease !== null) console.log(openedInWords(await openedSince(knowledgeRoot, activeRelease.knowledgeRevision, knowledge)))
    else if (options.dryRun) console.log(await publicKnowledgeRevision().then(async live => openedInWords(await openedSince(knowledgeRoot, live, knowledge)))
      .catch(error => `NOT KNOWN which pages of the wiki this release opens to everybody: ${error instanceof Error ? error.message : String(error)}`))
    await publicSourceRefs(WORKSPACE_ROOT, PUBLIC_CODE_REPOSITORY, revision)
    return await createArtifact(root, revision, branch, knowledge)
  })
  try {
    console.log(`\nRelease: ${artifact.manifest.releaseId}`)
    console.log(`Dirty worktree: ${artifact.manifest.dirty ? 'yes' : 'no'}`)
    console.log(`Files: ${artifact.manifest.fileCount}`)
    if (options.dryRun) return console.log('\n✓ Dry run complete; production was not changed')
    confirmMutation(artifact.manifest.releaseId, options.yes)
    const remoteArchive = `/tmp/leitbild-${artifact.manifest.releaseId}.tgz`
    console.log('\n→ Check production, upload and activate the Leitbild release')
    await onHost(options.releaseLogin && activeRelease !== null ? await releaseAsk(artifact, activeRelease.releaseId)
      : remoteDeploy(artifact, remoteArchive, options.install, activeRelease?.releaseId ?? null), artifact.archivePath)
    console.log(`✓ Release activation and ${PUBLIC_HEALTH_URL} verified on the host`)
  } finally {
    await artifact.cleanup()
  }
}

if (import.meta.main) await main()
