import { expect, spyOn, test } from 'bun:test'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { changedBetween, frozenTest, receiptsIn, standsOn, unchangedSince } from './frozen.ts'
import { git } from './git.ts'
import { bunHere, receiptFile, requireReceipt, type Receipt, type Run } from './receipt.ts'
import { NOT_ON_WINDOWS, testFiles, wholeWork } from './validate.ts'

const root = resolve(import.meta.dir, '..'), files = testFiles(root), frozen = files.filter(frozenTest)
const job = (name: string, ok = true) => ({ name, ok, seconds: 1, pass: ok ? 1 : 0, fail: ok ? 0 : 1, skip: 0 })
const run = (code: string, at: string, names: ReadonlyArray<string>, more: Partial<Run> = {}): Run =>
  ({ result: 'passed', at, seconds: 1, code, bun: bunHere, workers: 1, tests: { pass: 1, fail: 0, skip: 0 }, jobs: names.map(name => job(name)), notRun: [], ...more })
const receipt = (...runs: Run[]): Receipt => ({ tree: 't', knowledge: 'k', runs })
const same = async (): Promise<string[]> => [], unlike = (...names: string[]) => async (): Promise<string[]> => names

test('the frozen plant\'s test files are the plant\'s own, and neither LD-01\'s nor another subject\'s', () => {
  expect(frozen.length).toBeGreaterThanOrEqual(84)
  expect(frozen.filter(file => !file.startsWith('apps/world/tests/') || /ld01|lfr/.test(file))).toEqual([])
  expect(['apps/world/tests/process-plant-library.test.ts', 'apps/world/tests/plant-criteria.test.ts'].map(frozenTest)).toEqual([true, true])
  expect(['apps/world/tests/process-plant-ld01-inert.test.ts', 'apps/world/tests/process-plant-lfr-1.test.ts', 'apps/world/tests/lfr-1-faults.test.ts', 'apps/world/tests/plant-words.test.ts',
    'apps/world/tests/scene-wait.test.ts', 'apps/world/tests/process-plant-library.ts', 'apps/agents/tests/process-plant-library.test.ts'].filter(frozenTest)).toEqual([])
})

test('they stand on their own files, the plant, World\'s core and the engine in front of the plant; not on another subject', () => {
  expect(['apps/world/tests/process-plant-library.test.ts', 'apps/world/tests/fixtures/plant.ts', 'apps/world/tests/thread-cpu.ts', 'apps/world/src/plugins/process-plant/sim/adapter.ts',
    'apps/world/src/core/scenes/sessions.ts', 'apps/world/src/engines/plant/index.ts', 'apps/world/package.json', 'bun.lock'].filter(file => !standsOn(file))).toEqual([])
  expect(['apps/world/tests/scene-wait.test.ts', 'apps/world/tests/process-plant-ld01-inert.test.ts', 'apps/world/src/plugins/railway/scene.ts', 'apps/world/src/engines/grid/index.ts',
    'apps/world/src/corerules.ts', 'apps/agents/src/index.ts', 'packages/contracts/src/index.ts', 'package.json'].filter(standsOn)).toEqual([])
})

test('a whole check leaves out exactly the files it is told, and runs every other one once', async () => {
  const notHere = process.platform === 'win32' ? Object.keys(NOT_ON_WINDOWS) : []
  const ran = (await wholeWork(root, 6, frozen)).flatMap(({ jobs }) => jobs.filter(job => job.tests).map(job => job.name))
  expect([...ran, ...frozen, ...notHere].sort()).toEqual(files)
})

test('they are left out only since a run that ran every one of them, passed each, with this Bun', async () => {
  const names = ['apps/world/tests/process-plant-a.test.ts', 'apps/world/tests/process-plant-b.test.ts'], other = 'apps/agents/a.test.ts'
  const stands = run('aaaaaaaaaaaa', '2026-12-26T10:00:00.000Z', [...names, other])
  const found = await unchangedSince(names, 'cccc', [['one.json', receipt(stands)]], bunHere, same)
  expect(found).toEqual({ unchanged: { files: names, at: stands.at, code: 'aaaaaaaaaaaa', receipt: 'one.json', why: expect.stringContaining('since the whole check of 2026-12-26T10:00:00.000Z on aaaaaaaaa ran these test files and they passed') } })
  // Never since a run that left them out itself, one that stopped before them, one in which one of them failed, or another Bun's.
  const none = { runs: 'no whole check on this machine has run and passed them with this Bun' }
  expect(await unchangedSince(names, 'cccc', [], bunHere, same)).toEqual(none)
  expect(await unchangedSince(names, 'cccc', [['one.json', receipt(run('a', '1', [other], { unchanged: { files: names, why: '', at: '0', code: 'z', receipt: 'zero.json' } }))]], bunHere, same)).toEqual(none)
  expect(await unchangedSince(names, 'cccc', [['one.json', receipt(run('a', '1', [names[0]!, other], { result: 'stopped', notRun: [names[1]!] }))]], bunHere, same)).toEqual(none)
  expect(await unchangedSince(names, 'cccc', [['one.json', receipt({ ...stands, result: 'failed', jobs: [job(names[0]!), job(names[1]!, false)] })]], bunHere, same)).toEqual(none)
  expect(await unchangedSince(names, 'cccc', [['one.json', receipt({ ...stands, bun: '1.0.0+x linux-x64' })]], bunHere, same)).toEqual(none)
  // A run that failed elsewhere still ran and passed them.
  expect('unchanged' in await unchangedSince(names, 'cccc', [['one.json', receipt({ ...stands, result: 'failed', jobs: [...stands.jobs, job('apps/agents/b.test.ts', false)] })]], bunHere, same)).toBe(true)
})

test('they run when something they stand on has changed since, or when that cannot be told, and the run says what', async () => {
  const names = ['apps/world/tests/process-plant-a.test.ts'], old = run('aaaaaaaaaaaa', '2026-12-25T10:00:00.000Z', names), newer = run('bbbbbbbbbbbb', '2026-12-26T10:00:00.000Z', names)
  const receipts = [['one.json', receipt(old)], ['two.json', receipt(newer)]] as const
  expect(await unchangedSince(names, 'cccc', receipts, bunHere, unlike('apps/world/src/core/a.ts', 'b', 'c', 'd', 'e', 'f')))
    .toEqual({ runs: 'changed since the whole check of 2026-12-26T10:00:00.000Z ran them: apps/world/src/core/a.ts, b, c, d and 2 more' })
  expect(await unchangedSince(names, 'cccc', receipts, bunHere, async () => null)).toEqual({ runs: 'what changed since the whole check of 2026-12-26T10:00:00.000Z on bbbbbbbbb cannot be told' })
  // A machine that checks two branches in turn: the older run stands for them when the newest was on other files.
  const found = await unchangedSince(names, 'cccc', receipts, bunHere, async from => from === 'bbbbbbbbbbbb' ? ['apps/world/src/core/a.ts'] : [])
  expect('unchanged' in found && found.unchanged.receipt).toBe('one.json')
})

test('between two commits only what they stand on counts as changed, and an unknown commit cannot be told', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'frozen-')), commit = async (changes: Record<string, string>): Promise<string> => {
    for (const [file, text] of Object.entries(changes)) { await mkdir(dirname(join(repo, file)), { recursive: true }); await Bun.write(join(repo, file), text) }
    await git(repo, 'add', '-A'); await git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'c')
    return await git(repo, 'rev-parse', 'HEAD')
  }
  try {
    await git(repo, 'init', '-q')
    const first = await commit({ 'apps/world/src/core/a.ts': '1', 'apps/world/tests/scene-wait.test.ts': '1' })
    const elsewhere = await commit({ 'apps/world/tests/scene-wait.test.ts': '2', 'apps/world/src/plugins/railway/a.ts': '2', 'apps/agents/a.ts': '2', 'README.md': '2' })
    const theirs = await commit({ 'apps/world/src/core/a.ts': '3', 'apps/world/tests/fixtures/plant.ts': '3', 'apps/world/src/engines/plant/index.ts': '3', 'apps/world/tests/process-plant-new.test.ts': '3' })
    const between = changedBetween(repo)
    expect(await between(first, elsewhere)).toEqual([])
    expect(await between(elsewhere, theirs)).toEqual(['apps/world/src/core/a.ts', 'apps/world/src/engines/plant/index.ts', 'apps/world/tests/fixtures/plant.ts', 'apps/world/tests/process-plant-new.test.ts'])
    expect(await between('0000000000000000000000000000000000000001', theirs)).toBeNull()
  } finally { await rm(repo, { recursive: true, force: true }) }
})

test('a release takes a receipt that left them out, and says what was left out and why', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'frozen-receipt-')), said = spyOn(console, 'log').mockImplementation(() => {})
  try {
    await git(repo, 'init', '-q'); await Bun.write(join(repo, 'a'), '1'); await git(repo, 'add', '-A'); await git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'c')
    const code = await git(repo, 'rev-parse', 'HEAD'), { path, tree } = await receiptFile(repo, code, 'k')
    const unchanged = { files: ['apps/world/tests/process-plant-a.test.ts', 'apps/world/tests/process-plant-b.test.ts'], why: 'the frozen plant: unchanged since then', at: 'then', code: 'aaaa', receipt: 'one.json' }
    await mkdir(dirname(path), { recursive: true }); await Bun.write(path, JSON.stringify({ tree, knowledge: 'k', runs: [run(code, 'now', ['apps/agents/a.test.ts'], { unchanged })] } satisfies Receipt))
    await requireReceipt(repo, code, 'k', [], async () => null)
    expect(said.mock.calls.map(([line]) => String(line))).toContain('Left out of it, 2 test files (named in the receipt): the frozen plant: unchanged since then')
    expect((await receiptsIn(dirname(path))).map(([name, kept]) => [name, kept.runs[0]!.unchanged?.files.length])).toEqual([[`${tree}-k.json`, 2]])
  } finally { said.mockRestore(); await rm(repo, { recursive: true, force: true }) }
})
