// The files of a release laid out as the server gets them, with their own dependencies: a scenario runs from them, and where the release leaves out a file
// that an engine imports, its step before the sending says so. Release 28 left out packages/view/input, and every check had passed.
import { afterAll, expect, test } from 'bun:test'
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { INSTALL_MANIFEST_ONLY_WORKSPACE_PATHS, PRODUCTION_DEPENDENCY_WORKSPACE_PATHS, isProductionSourcePath } from './deploy.ts'
import { everyScenarioStarts, scenariosIn, startScenarios } from './start-scenarios.ts'

const root = resolve(import.meta.dir, '../../..'), folder = await mkdtemp(join(tmpdir(), 'leitbild-packed-'))
// Everything that was installed goes again: some 20,000 files.
afterAll(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }), 60_000)

test('a scenario runs from the packed files alone, and one whose engine misses a file stops the release', async () => {
  const listed = Bun.spawnSync(['git', 'ls-files', '-z', '--cached'], { cwd: root }).stdout.toString().split('\0').filter(Boolean)
  const isIn = (path: string, its: 'world' | 'package', file: string): boolean => file.startsWith(`${path}/`) && isProductionSourcePath(its, file.slice(path.length + 1))
  const files = listed.filter(file => ['package.json', 'bun.lock', 'apps/leitbild/package.json', 'apps/agents/package.json', 'apps/planning/package.json', ...INSTALL_MANIFEST_ONLY_WORKSPACE_PATHS.map(path => `${path}/package.json`)].includes(file)
    || isIn('apps/world', 'world', file) || PRODUCTION_DEPENDENCY_WORKSPACE_PATHS.some(path => isIn(path, 'package', file)))
  await Promise.all([...new Set(files.map(dirname))].map(each => mkdir(join(folder, each), { recursive: true })))
  await Promise.all(files.map(file => cp(join(root, file), join(folder, file))))
  expect(await scenariosIn(folder)).toContain('supply-run')
  await everyScenarioStarts(folder, ['supply-run'], () => undefined)
  await rm(join(folder, 'packages/view/input'), { recursive: true })
  // What is installed is a link to the package, or a copy of it.
  const both = await startScenarios(folder, ['supply-run', 'two-trains-one-track'], () => undefined)
  expect(both).toEqual([{ scenario: 'supply-run', fault: expect.stringMatching(/its code failed: Cannot find module .*input/) }, { scenario: 'two-trains-one-track' }])
}, 180_000)
