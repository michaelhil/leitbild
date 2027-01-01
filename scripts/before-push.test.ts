import { afterAll, expect, test } from 'bun:test'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { faultsOf, isPrivate, keysIn, outgoing } from './before-push.ts'
import { git } from './git.ts'

const root = await mkdtemp(join(tmpdir(), 'before-push-test-'))
afterAll(() => rm(root, { recursive: true, force: true }))
// Made here, so that no file of the repository looks like a key.
const key = `sk-ant-${'a1'.repeat(20)}`

test('a key is told by its line and its sort, and ordinary texts have none', () => {
  expect(keysIn(`first\nkey = "${key}"\n`)).toEqual([{ line: 2, sort: 'a key of a provider' }])
  expect(keysIn(`${'x'.repeat(43)}.${'y'.repeat(43)}`)).toEqual([{ line: 1, sort: 'the signing key of proofs' }])
  expect(keysIn('sk-ant-… is how a key begins; -----BEGIN PRIVATE KEY----- is how another does')).toEqual([])
})
test('a private folder and settings of a machine are private, a file that is only called so is not', () => {
  expect(['private/a.txt', 'apps/x/private/b.md', '.env', 'apps/x/.env.local'].map(isPrivate)).toEqual([true, true, true, true])
  expect(['docs/private.md', '.env.example', 'src/environment.ts'].map(isPrivate)).toEqual([false, false, false])
})
test('a key that a later commit took out again is found all the same, and what is out already is not looked at', async () => {
  const commit = async (name: string, text: string): Promise<string> => {
    await Bun.write(join(root, name), text); await git(root, 'add', '-f', name)
    await git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', name)
    return await git(root, 'rev-parse', 'HEAD')
  }
  await git(root, 'init', '-q')
  const out = await commit('old.txt', key)
  await commit('settings.txt', `one\n${key}\n`); await commit('settings.txt', 'one\n')
  const last = await commit('private/plan.md', 'ours')
  const files = await outgoing(root, [last], [out])
  expect(files.map(({ path }) => path).sort()).toEqual(['private/plan.md', 'settings.txt', 'settings.txt'])
  expect([...await faultsOf(root, files)].sort()).toEqual(['private/plan.md: a private file', 'settings.txt:2: looks like a key of a provider'])
  expect(await outgoing(root, [last], [last])).toEqual([])
})
test('called by a push from a linked worktree, whoever asks git from a folder below is told the right top', async () => {
  // Git tells such a hook its folder in GIT_DIR, and with it every folder is the top: the private list was looked for where none is.
  const main = join(root, 'main'), linked = join(root, 'linked'), there = join(root, 'there.git')
  await git(root, 'init', '-q', main); await git(root, 'init', '-q', '--bare', there)
  await Bun.write(join(main, 'apps/one/a.txt'), 'a')
  await Bun.write(join(main, 'scripts/before-push.ts'), `const its = Bun.spawnSync(['git', '-C', 'apps/one', 'rev-parse', '--show-prefix']).stdout.toString().trim()\nawait Bun.write(${JSON.stringify(join(root, 'told.txt'))}, its + ' ' + process.argv[2])\n`)
  await Bun.write(join(main, '.githooks/pre-push'), ''); await copyFile(join(import.meta.dir, '../.githooks/pre-push'), join(main, '.githooks/pre-push'))
  await git(main, 'add', '-f', '.'); await git(main, 'update-index', '--chmod=+x', '.githooks/pre-push')
  await git(main, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 'one')
  await git(main, 'worktree', 'add', '-q', linked)
  await git(linked, '-c', 'core.hooksPath=.githooks', 'push', '-q', there, 'HEAD:refs/heads/one')
  expect(await Bun.file(join(root, 'told.txt')).text()).toBe(`apps/one/ ${there}`)
})
