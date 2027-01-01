import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commitsOfTheRule, faultsOf, unnamed, unnamedBeforePush } from './commit-names.ts'
import { git } from './git.ts'

const one = (its: Partial<Parameters<typeof faultsOf>[0][number]>) => faultsOf([{ commit: 'a'.repeat(40), subject: 'One', sessions: ['railways'], yeses: [], later: [], ...its }])

test('a name is short and says no id, path or person; a yes says only when', () => {
  expect(one({})).toEqual([])
  expect(one({ yeses: ['2026-12-31 09:03 UTC'] })).toEqual([])
  for (const sessions of [[], ['Railways'], ['local_0f7a3a90'], ['C:/notes'], ['the railways'], ['0f7a3a90-bccb-4003-bfeb-6260a6d6631f'], ['railways', 'release']]) expect(one({ sessions }), sessions.join()).toHaveLength(1)
  for (const yes of ['yes', '2026-12-31', '2026-12-31 09:03', '2026-12-31 09:03 UTC "yes, go"', '2026-13-31 09:03 UTC']) expect(one({ yeses: [yes] }), yes).toHaveLength(1)
})

test('it asks what descends from the rule, and a later commit gives a name that is missing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'leitbild-names-'))
  const commit = async (...said: string[]): Promise<string> => {
    await git(root, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--allow-empty', '-m', said[0]!, '-m', said.slice(1).join('\n') || 'No more to say.')
    return await git(root, 'rev-parse', 'HEAD')
  }
  try {
    await git(root, 'init', '--quiet', '--initial-branch=main')
    await commit('Before the rule')
    expect(await commitsOfTheRule(root, 'HEAD')).toEqual([])
    await git(root, 'switch', '--quiet', '-c', 'older')
    const older = await commit('Begun before the rule')
    await git(root, 'switch', '--quiet', 'main')
    await mkdir(join(root, 'scripts'))
    await Bun.write(join(root, 'scripts/commit-names.ts'), '// the rule\n')
    await git(root, 'add', 'scripts/commit-names.ts')
    await commit('The rule')
    await commit('Named', 'Session: railways', 'Owner-yes: 2026-12-31 09:03 UTC', 'Co-Authored-By: Somebody <nobody@example.invalid>')
    expect(await unnamed(root, 'HEAD')).toBeNull()
    await git(root, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'merge', '--quiet', '--no-ff', '-m', 'Join', '-m', 'Session: railways', older)
    expect(await unnamed(root, 'HEAD')).toBeNull()
    await git(root, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
    const nameless = await commit('Nameless')
    expect(await unnamed(root, 'HEAD')).toContain(`${nameless.slice(0, 12)} Nameless: no "Session:" line`)
    expect(await unnamedBeforePush(root)).toContain('Nameless: no "Session:" line')
    // Once it is on main it holds up nobody: only what comes after it is asked.
    await git(root, 'update-ref', 'refs/remotes/origin/main', nameless)
    expect(await unnamedBeforePush(root)).toBeNull()
    await commit('Nameless too')
    expect(await unnamedBeforePush(root)).toStartWith('1 commit does not')
    expect(await unnamed(root, 'HEAD')).toStartWith('2 commits do not')
    await git(root, 'reset', '--quiet', '--hard', nameless)
    await commit('Its name', 'Session: release', `Session-of: ${nameless} railways`)
    expect(await unnamed(root, 'HEAD')).toBeNull()
  } finally { await rm(root, { recursive: true, force: true }) }
})
