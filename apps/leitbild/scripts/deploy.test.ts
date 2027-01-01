import { expect, test } from 'bun:test'
import { dirname, relative, resolve } from 'node:path'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { processPlantCatalog } from '../../world/src/plugins/process-plant/catalog-contributions.ts'
import {
  INSTALL_MANIFEST_ONLY_WORKSPACE_PATHS,
  RELEASED_BY_THEMSELVES_WORKSPACE_PATHS,
  isProductKnowledgePath,
  isProductionSourcePath,
  PRODUCTION_DEPENDENCY_WORKSPACE_PATHS,
  moduleRoutingPreflight,
  caddySnippetPreflight,
  referencedInspectionEntries,
  artifactTarArguments,
  releaseActivation,
  openedInWords,
  parseDeployArgs,
  remoteInput,
  unixProgram,
} from './deploy.ts'
import { releaseScript } from './release-on-server.ts'

const workspaceRoot = resolve(import.meta.dir, '../../..')
// On Windows Git's own shell, by its path: by name alone Windows may start another program that is called bash.
const bash = process.platform === 'win32' ? resolve(dirname(await unixProgram('ssh')), '../../bin/bash.exe') : 'bash'
const productionAppPaths = ['apps/leitbild', 'apps/world', 'apps/agents', 'apps/planning'] as const

test('artifact tar excludes macOS metadata, states the modes on Windows and is plain on Linux', () => {
  expect(artifactTarArguments('/tmp/release.tgz', '/tmp/stage', 'darwin')).toEqual(['--no-mac-metadata', '--no-xattrs', '-czf', '/tmp/release.tgz', '-C', '/tmp/stage', '.'])
  expect(artifactTarArguments('/tmp/release.tgz', '/tmp/stage', 'linux')).toEqual(['-czf', '/tmp/release.tgz', '-C', '/tmp/stage', '.'])
  expect(artifactTarArguments('C:/r.tgz', 'C:/stage', 'win32')).toEqual(['--force-local', '--mode=a-x,u=rwX,go=rX', '-czf', 'C:/r.tgz', '-C', 'C:/stage', '.'])
})

test('the archive holds files as 0644 and folders as 0755, whatever this machine keeps of modes', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'leitbild-modes-'))
  try {
    await mkdir(resolve(root, 'stage/src'), { recursive: true })
    await writeFile(resolve(root, 'stage/src/run.ts'), '#!/usr/bin/env bun\n', { mode: 0o644 })
    const tar = await unixProgram('tar'), archive = resolve(root, 'r.tgz')
    expect(await Bun.spawn([tar, ...artifactTarArguments(archive, resolve(root, 'stage'))], { stderr: 'inherit' }).exited).toBe(0)
    const list = await new Response(Bun.spawn([tar, ...(process.platform === 'win32' ? ['--force-local'] : []), '-tvzf', archive]).stdout).text()
    expect(list).toMatch(/^drwxr-xr-x .*\.\/src\/$/m)
    expect(list).toMatch(/^-rw-r--r-- .*\.\/src\/run\.ts$/m)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('wiki inspection supplements only tracked referenced files and never overwrites another artifact source', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'leitbild-inspection-artifact-'))
  try {
    const git = async (...args: string[]) => {
      const p = Bun.spawn(['git', '-C', root, ...args], { stdout: 'pipe', stderr: 'pipe' })
      expect(await p.exited).toBe(0)
    }
    await git('init')
    const path = 'apps/world/scripts/calculation.ts'
    await Bun.write(resolve(root, path), 'export const result = 1\n')
    await Bun.write(resolve(root, 'apps/world/scripts/unrelated.ts'), 'export const unrelated = true\n')
    const knowledge = { revision: 'a'.repeat(40), documents: [{ path: 'index.md', content: `[Calculation](source:${path})` }] }
    await expect(referencedInspectionEntries(root, knowledge, [])).rejects.toThrow('tracked in Git')
    await git('add', path)
    const expected = { source: resolve(root, path), target: path }
    expect(await referencedInspectionEntries(root, knowledge, [])).toEqual([expected])
    expect(await referencedInspectionEntries(root, knowledge, [expected])).toEqual([])
    await expect(referencedInspectionEntries(root, knowledge, [{ target: path, source: resolve(root, 'other.ts') }])).rejects.toThrow('Conflicting')
  } finally { await rm(root, { recursive: true, force: true }) }
})

interface PackageJson {
  readonly name: string
  readonly dependencies?: Readonly<Record<string, string>>
}

test('production artifact includes every local workspace dependency', async () => {
  const includedPaths = [...productionAppPaths, ...PRODUCTION_DEPENDENCY_WORKSPACE_PATHS]
  const packages = await Promise.all(includedPaths.map(async path =>
    await Bun.file(resolve(workspaceRoot, path, 'package.json')).json() as PackageJson))
  const includedNames = new Set(packages.map(packageJson => packageJson.name))

  for (const packageJson of packages) {
    for (const [dependency, version] of Object.entries(packageJson.dependencies ?? {})) {
      if (version.startsWith('workspace:')) expect(includedNames.has(dependency)).toBe(true)
    }
  }
})

test('production install includes manifests for development-only lockfile workspaces', () => {
  expect(INSTALL_MANIFEST_ONLY_WORKSPACE_PATHS).toEqual(['packages/integration-tests'])
  const included = new Set<string>([...productionAppPaths, ...PRODUCTION_DEPENDENCY_WORKSPACE_PATHS, ...INSTALL_MANIFEST_ONLY_WORKSPACE_PATHS, ...RELEASED_BY_THEMSELVES_WORKSPACE_PATHS])
  for (const pattern of ['apps/*/package.json', 'packages/*/package.json']) {
    for (const path of new Bun.Glob(pattern).scanSync({ cwd: workspaceRoot })) expect(included.has(path.replaceAll('\\', '/').slice(0, -'/package.json'.length))).toBe(true)
  }
})

test('Module routing has one production owner and cannot be overridden by provider environment files', async () => {
  for (const module of ['world', 'agents']) {
    const unit = await Bun.file(resolve(workspaceRoot, `apps/leitbild/deploy/leitbild-${module}.service`)).text()
    const example = await Bun.file(resolve(workspaceRoot, `apps/leitbild/deploy/${module}.env.example`)).text()
    expect(unit).toContain('Environment=WORKSPACE_HOST_URL=http://127.0.0.1:3100')
    expect(example).not.toMatch(/^WORKSPACE_HOST_URL=/m)
  }
  expect(moduleRoutingPreflight()).toContain('for module in world agents')
  expect(moduleRoutingPreflight()).toContain('exit 1')
  expect(moduleRoutingPreflight()).toContain('grep -Eq') // Never prints credential-file content.
  const directory = await mkdtemp(resolve(tmpdir(), 'leitbild-routing-test-'))
  try {
    const check = async () => {
      const proc = Bun.spawn([bash, '-euc', moduleRoutingPreflight().replaceAll('/etc/leitbild', directory)], { stdout: 'pipe', stderr: 'pipe' })
      return { code: await proc.exited, error: await new Response(proc.stderr).text() }
    }
    await writeFile(resolve(directory, 'agents.env'), '# WORKSPACE_HOST_URL is service-owned\nOPENAI_API_KEY=test-secret-marker\n')
    expect((await check()).code).toBe(0)
    for (const module of ['world', 'agents']) {
      await writeFile(resolve(directory, `${module}.env`), 'WORKSPACE_HOST_URL=https://retired.invalid\nOPENAI_API_KEY=test-secret-marker\n')
      const result = await check()
      expect(result.code).toBe(1)
      expect(result.error).toContain('Remove WORKSPACE_HOST_URL')
      expect(result.error).not.toContain('test-secret-marker')
      expect(result.error).not.toContain('retired.invalid')
      await rm(resolve(directory, `${module}.env`))
    }
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test('production artifact excludes development-only files', () => {
  expect(isProductionSourcePath('agents', 'src/main.ts')).toBe(true)
  expect(isProductionSourcePath('agents', 'examples/scripts/demo.md')).toBe(true)
  expect(isProductionSourcePath('agents', 'src/api/server.test.ts')).toBe(false)
  expect(isProductionSourcePath('agents', 'src/plugins/example/fixtures/input.json')).toBe(false)
  expect(isProductionSourcePath('agents', 'src/api/__fixtures__/stub-gateway.ts')).toBe(false)
  expect(isProductionSourcePath('agents', 'docs/plugins.md')).toBe(false)
  expect(isProductionSourcePath('world', 'tests/api.test.ts')).toBe(false)
  expect(isProductionSourcePath('host', 'deploy/Caddyfile')).toBe(true)
  expect(isProductionSourcePath('host', 'manual/llms.txt')).toBe(true)
  expect(isProductionSourcePath('host', 'deploy/leitbild-planning.service')).toBe(true)
  expect(isProductionSourcePath('host', 'deploy/leitbild-sessions.service')).toBe(true)
  expect(isProductionSourcePath('host', 'src/scenario-page/dist/index.html')).toBe(true)
  expect(isProductionSourcePath('world', 'src/views/dist/scenario/index.html')).toBe(true)
  expect(isProductionSourcePath('world', 'src/session-server/main.ts')).toBe(true)
  expect(isProductionSourcePath('planning', 'src/index.ts')).toBe(true)
  expect(isProductionSourcePath('planning', 'src/ui/dist/index.html')).toBe(true)
  expect(isProductionSourcePath('planning', 'src/ui/dist/assets/planning/index.js')).toBe(true)
  expect(isProductionSourcePath('planning', 'src/service.test.ts')).toBe(false)
  expect(isProductionSourcePath('host', 'deploy/sites/leitbild.caddy')).toBe(true)
  expect(isProductionSourcePath('host', 'deploy/sites/optifuel.caddy')).toBe(false)
  expect(isProductKnowledgePath('docs/adr/0015-leitbild-assistant-uses-an-ordinary-room.md')).toBe(true)
  expect(isProductKnowledgePath('contexts/agents/CONTEXT.md')).toBe(true)
  expect(isProductKnowledgePath('apps/world/README.md')).toBe(true)
  expect(isProductKnowledgePath('apps/synergon/README.md')).toBe(false)
  expect(isProductKnowledgePath('.env')).toBe(false)
})

test('every file that a released program imports by its path is released too', async () => {
  // Release 28 left packages/view/input behind, and every engine that imports it stood: the checks run in a whole checkout, where it lies.
  const folders = [['apps/leitbild', 'host'], ['apps/world', 'world'], ['apps/agents', 'agents'], ['apps/planning', 'planning'], ...PRODUCTION_DEPENDENCY_WORKSPACE_PATHS.map(path => [path, 'package'] as const)] as const
  const left: string[] = [], read = { ts: new Bun.Transpiler({ loader: 'ts' }), tsx: new Bun.Transpiler({ loader: 'tsx' }) }; let imports = 0
  for (const [folder, kind] of folders) for (const path of ['src', 'tools', 'skills', 'examples', 'scripts', 'input'].flatMap(part => [...new Bun.Glob(`${part}/**/*.{ts,tsx}`).scanSync({ cwd: resolve(workspaceRoot, folder) })])) {
    const from = path.replaceAll('\\', '/')
    // What is run by hand in a checkout only: the release's own program and the workshops' tools.
    const byHand = from === 'scripts/deploy.ts' || /^src\/.*\/tools\//.test(from)
    if (byHand || from.endsWith('.d.ts') || from.includes('/dist/') || !isProductionSourcePath(kind, from)) continue
    const words = (await Bun.file(resolve(workspaceRoot, folder, from)).text()).replace(/^#!.*/, '')
    for (const { path: to } of read[from.endsWith('.tsx') ? 'tsx' : 'ts'].scanImports(words)) {
      if (!to.startsWith('.')) continue
      imports++
      const target = relative(resolve(workspaceRoot, folder), resolve(workspaceRoot, folder, dirname(from), to)).replaceAll('\\', '/')
      if (!isProductionSourcePath(kind, target)) left.push(`${folder}/${from} imports ${target}`)
    }
  }
  expect(imports).toBeGreaterThan(1_000)
  expect(left).toEqual([])
}, 30_000)

test('every credibility report the plant window offers is in the repository and in the release', async () => {
  const paths = [...processPlantCatalog.credibilityEvidenceById.values()].flatMap(evidence => evidence.artifacts.map(artifact => artifact.path))
  expect(paths.length).toBeGreaterThan(0)
  for (const path of paths) {
    expect(await Bun.file(resolve(workspaceRoot, 'apps/world', path)).exists()).toBe(true)
    expect({ path, shipped: isProductionSourcePath('world', path) }).toEqual({ path, shipped: true })
  }
})

test('a release logs in twice, and a script and the file behind it arrive whole through one login', async () => {
  const source = await readFile(resolve(import.meta.dir, 'deploy.ts'), 'utf8')
  expect(source.match(/unixProgram\('ssh'\)/g)).toHaveLength(1)
  expect(source.match(/await onHost\(/g)).toHaveLength(2)
  // The release sends its archive the way this test does: by its path.
  expect(source).toContain('?? null), artifact.archivePath)')
  // Longer than Git's programs on Windows take in a command, with letters of two bytes; and a file of bytes that are no text, longer than a pipe holds.
  const script = `${'# æøå "quoted" \\ $HOME\n'.repeat(1000)}echo begin; cat | od -An -v -tu1 | tr -s ' \\n' ' '; echo end`
  const root = await mkdtemp(resolve(tmpdir(), 'leitbild-sent-')), file = resolve(root, 'archive')
  try {
    const bytes = Uint8Array.from({ length: 300_000 }, (_, index) => index % 251), numbers = ` ${[...bytes].join(' ')} `
    await writeFile(file, bytes)
    const { command, stdin } = await remoteInput(script, file)
    const child = Bun.spawn([bash, '-c', command], { stdin, stdout: 'pipe' })
    const came = await new Response(child.stdout).text()
    expect(came.length).toBe(`begin\n${numbers}end\n`.length)
    expect(came === `begin\n${numbers}end\n`).toBe(true)
    expect(await child.exited).toBe(0)
  } finally { await rm(root, { recursive: true, force: true }) }
  const { command } = await remoteInput('')
  const cut = Bun.spawn([bash, '-c', command], { stdin: new Blob(['echo ran']), stdout: 'pipe' })
  expect(await new Response(cut.stdout).text()).toBe('')
  expect(await cut.exited).not.toBe(0)
})

test('a release names the pages of the wiki that it opens to everybody, those that were closed first', () => {
  expect(openedInWords([])).toBe('This release opens no page of the wiki to everybody that was not open before')
  expect(openedInWords([{ path: 'a/new.md', was: 'not there' }, { path: 'b/plan.md', was: 'closed' }])).toBe([
    'CLOSED UNTIL NOW, and open to everybody with this release (1):', '  b/plan.md', 'New pages of the wiki, open to everybody (1):', '  a/new.md',
  ].join('\n'))
})

test('the login that can only release goes without --install, and its script takes no file of Caddy', async () => {
  expect(parseDeployArgs(['--yes', '--release-login'])).toMatchObject({ yes: true, releaseLogin: true, install: false })
  expect(() => parseDeployArgs(['--install', '--release-login'])).toThrow('administrator')
  const release = { releaseId: 'one', knowledgeRevision: 'a'.repeat(40), dependencyPackagesDigest: 'b', lockChecksum: 'c', archiveChecksum: 'd', expectedActiveRelease: 'before', packages: PRODUCTION_DEPENDENCY_WORKSPACE_PATHS, manifestsOnly: INSTALL_MANIFEST_ONLY_WORKSPACE_PATHS }
  for (const [install, login] of [[false, false], [true, false], [false, true]] as const) {
    const script = releaseScript(release, '/tmp/one.tgz', install, login)
    expect(script.includes('which this login may not')).toBe(login)
    const shell = Bun.spawn([bash, '-n'], { stdin: new Blob([script]), stderr: 'pipe' })
    expect(await new Response(shell.stderr).text()).toBe('')
    expect(await shell.exited).toBe(0)
  }
})

test('the Host has a user of its own, and the scripts for the server can be read by the shell', async () => {
  const unit = (name: string) => Bun.file(resolve(workspaceRoot, `apps/leitbild/deploy/leitbild-${name}.service`)).text()
  expect(await unit('host')).toMatch(/^User=leitbild-host\nGroup=leitbild-host$/m)
  for (const name of ['world', 'agents', 'planning', 'sessions']) expect(await unit(name)).toMatch(/^User=leitbild\nGroup=leitbild$/m)
  for (const name of ['host-own-user.sh', 'release-login.sh']) {
    const shell = Bun.spawn([bash, '-n'], { stdin: Bun.file(resolve(workspaceRoot, 'apps/leitbild/deploy', name)), stderr: 'pipe' })
    expect(await new Response(shell.stderr).text()).toBe('')
    expect(await shell.exited).toBe(0)
  }
})

test('host-own-user.sh takes the unit of a server that was set up before, and no unit in which anything else differs', async () => {
  const directory = await mkdtemp(resolve(tmpdir(), 'leitbild-own-user-')), deploy = resolve(workspaceRoot, 'apps/leitbild/deploy')
  try {
    const carried = await readFile(resolve(deploy, 'leitbild-host.service'), 'utf8'), script = await readFile(resolve(deploy, 'host-own-user.sh'), 'utf8')
    const before = carried.replace(/^#.*\n/gm, '').replace('User=leitbild-host\nGroup=leitbild-host', 'User=leitbild\nGroup=leitbild')
    await mkdir(resolve(directory, 'apps/leitbild/deploy'), { recursive: true })
    await writeFile(resolve(directory, 'apps/leitbild/deploy/leitbild-host.service'), carried)
    await writeFile(resolve(directory, 'functions.sh'), script.slice(0, script.indexOf('case "${1:-}" in')))
    for (const [unit, code] of [[before, 0], [before.replace(/^MemoryMax=.*$/m, 'MemoryMax=9G'), 1]] as const) {
      await writeFile(resolve(directory, 'unit'), unit)
      const shell = Bun.spawn([bash, '-c', 'at=$PWD; . ./functions.sh; CURRENT=$at UNIT=$at/unit; cd "$at"; live_carries_it'], { cwd: directory, stdout: 'pipe', stderr: 'pipe' })
      expect(await new Response(shell.stderr).text()).toMatch(code === 0 ? /^$/ : /nothing was changed/)
      expect(await shell.exited).toBe(code)
    }
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test('Planning service keeps its writer and internal routing boundaries explicit', async () => {
  const read = (path: string) => Bun.file(resolve(workspaceRoot, 'apps/leitbild/deploy', path)).text()
  const unit = await read('leitbild-planning.service')
  expect(unit).toContain('Environment=PORT=3102')
  expect(unit).toContain('Environment=BIND_HOST=127.0.0.1')
  expect(unit).toContain('Environment=WORKSPACE_HOST_URL=http://127.0.0.1:3100')
  expect(unit).toContain('Environment=LEITBILD_PLANNING_HOME=/var/lib/leitbild/planning')
  expect(unit).toContain('ReadWritePaths=/var/lib/leitbild/planning')
  expect(unit).not.toContain('EnvironmentFile=')
  expect(await read('leitbild-host.service')).toMatch(/^Requires=.*leitbild-planning.service/m)
})

test('what the server of the sessions, the Host and Agents read for the scenario model is shipped, and nothing of the old needs it', async () => {
  // Of a package only its src goes along: the guide, which the Host reads as it starts, lies there.
  expect(await Bun.file(resolve(workspaceRoot, 'packages/scenario/src/guide.md')).exists()).toBe(true)
  expect(isProductionSourcePath('package', 'src/guide.md')).toBe(true)
  const read = (name: string) => Bun.file(resolve(workspaceRoot, 'apps/leitbild/deploy', name)).text()
  const [unit, host, agents, front] = await Promise.all(['leitbild-sessions.service', 'leitbild-host.service', 'leitbild-agents.service', 'sites/leitbild.caddy'].map(read))
  expect(unit).toContain('src/session-server/main.ts --data /var/lib/leitbild/sessions --port 4583')
  expect(unit).toContain('ReadWritePaths=/var/lib/leitbild/sessions')
  // Not installed or not running, it holds up neither of the two; and without its file of keys the Host starts as before.
  expect(host).not.toMatch(/^(Requires|After|Wants)=.*sessions/m)
  // What the machine lacks, the sessions lack first and not the site as it was.
  expect(unit).toMatch(/^OOMScoreAdjust=500$/m)
  expect(unit).toMatch(/^CPUWeight=50$/m)
  expect(host).not.toMatch(/^(OOMScoreAdjust|CPUWeight)=/m)
  // Each has its own most of memory, and its own start again: what fills the one never stops the other.
  for (const text of [unit, host]) { expect(text).toMatch(/^MemoryMax=/m); expect(text).toMatch(/^Restart=/m); expect(text).not.toMatch(/^(Slice|PartOf|BindsTo)=/m) }
  expect(host).toContain('EnvironmentFile=-/etc/leitbild/host.env')
  for (const text of [host, agents]) expect(text).toContain('Environment=SESSION_SERVER=http://127.0.0.1:4583')
  for (const name of ['host', 'sessions', 'agents']) expect(await read(`${name}.env.example`)).not.toMatch(/^(LETTING_IN_|ASK_)/m)
  // That an AI may be asked in costs the use of a model: no unit says it, only the owner's own files on the server.
  for (const text of [unit, host, agents, await read('sessions.env.example')]) expect(text).not.toMatch(/ASK_(AIS_IN|THE_ASSISTANT)/)
  // The front gives the new addresses to the Host, as it does with all that it does not name.
  const named = [...front!.matchAll(/^\s*@(world|agents|planning) path_regexp \1 (.+)$/gm)].map(match => new RegExp(match[2]!))
  expect(named).toHaveLength(3)
  for (const path of ['/messages', '/letting-in', '/ais', '/conversations', '/scenarios/', '/scenarios/guide', '/views/scenario/', '/views/map/style.json']) expect(named.some(pattern => pattern.test(path))).toBe(false)
})

test('a release leaves the server of the sessions out until it is installed, and its script can be read by the shell', async () => {
  for (const install of [false, true]) {
    const script = releaseActivation(install, 'a'.repeat(40))
    expect(script).toContain(`{ test ${install ? 1 : 0} -eq 1 && test -f /etc/leitbild/sessions.env; }`)
    const shell = Bun.spawn([bash, '-n'], { stdin: new Blob([script]), stderr: 'pipe' })
    expect(await new Response(shell.stderr).text()).toBe('')
    expect(await shell.exited).toBe(0)
  }
})

test('public routing exposes only the bundled Agents UI asset namespace', async () => {
  const caddyfile = await Bun.file(resolve(workspaceRoot, 'apps/leitbild/deploy/sites/leitbild.caddy')).text()
  expect(caddyfile).toContain('/assets/agents/.*')
  expect(caddyfile).not.toContain('/modules/.*')
  expect(caddyfile).not.toContain('/biometrics/.*')
  expect(caddyfile).not.toContain('/dist\\.css')
})

test('Caddy root delegates site ownership and refuses unprovisioned shared layout', async () => {
  const root = await Bun.file(resolve(workspaceRoot, 'apps/leitbild/deploy/Caddyfile')).text()
  expect(root).toContain('import /etc/caddy/managed-sites/*.caddy')
  expect(root).not.toContain('leitbild.app {')
  const directory = await mkdtemp(resolve(tmpdir(), 'leitbild-caddy-preflight-'))
  try {
    await writeFile(resolve(directory, 'Caddyfile'), 'another.example { respond "keep" }\n')
    const proc = Bun.spawn([bash, '-euc', caddySnippetPreflight().replaceAll('/etc/caddy', directory)], { stdout: 'pipe', stderr: 'pipe' })
    expect(await proc.exited).toBe(1)
    expect(await new Response(proc.stderr).text()).toContain('Existing host configuration will not be overwritten')
    expect(await readFile(resolve(directory, 'Caddyfile'), 'utf8')).toBe('another.example { respond "keep" }\n')
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test('World, Agents and Planning run on when the kernel kills one of their children for memory', async () => {
  for (const module of ['world', 'agents', 'planning']) {
    const unit = await Bun.file(resolve(workspaceRoot, `apps/leitbild/deploy/leitbild-${module}.service`)).text()
    expect(unit).toMatch(/^MemoryMax=/mu)
    expect(unit).toMatch(/^OOMPolicy=continue$/mu)
  }
})
