import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { git } from './git.ts'
import { cleanRevision } from './prepare-platform.ts'
import { GITHUB_REST, passedOnGithub, receiptFile, receiptRefusal, requireReceipt, type Receipt, type Run } from './receipt.ts'
import slow from './slow-tests.json'
import { hasOwnCheck, OWN_CHECK } from './own-check.ts'
import { leftOut, NOT_ON_WINDOWS, partOf, READS_THE_CLOCK, readsTheClock, shortLeavesOut, shortWork, testFiles, wholeWork } from './validate.ts'

const root = resolve(import.meta.dir, '..'), files = testFiles(root)

test('the whole check runs every test file once, and those that read the clock at the end', async () => {
  const work = await wholeWork(root, 6), ran = work.flatMap(({ jobs }) => jobs.filter(job => job.tests).map(job => job.name))
  const notHere = process.platform === 'win32' ? Object.keys(NOT_ON_WINDOWS) : []
  expect([...ran, ...notHere].sort()).toEqual(files)
  expect(work.at(-1)!.workers).toBe(2)
  expect(work.at(-1)!.jobs.map(job => job.name)).toEqual(files.filter(file => readsTheClock(file) && !notHere.includes(file)))
  expect(files.some(file => file.startsWith('scripts/display-eval/')) && files.some(file => file.startsWith('apps/leitbild/scripts/'))).toBe(true)
})

test('the parts of World\'s test files on GitHub: every file in exactly one, and no part longer than another by more than one file', async () => {
  const world = (await wholeWork(root, 2)).flatMap(({ jobs }) => jobs.filter(job => job.tests && job.name.startsWith('apps/world/')))
  const parts = [1, 2, 3].map(one => partOf(world, one, 3)), work = parts.map(part => part.reduce((sum, job) => sum + job.seconds, 0))
  expect(parts.flat().map(job => job.name).sort()).toEqual(world.map(job => job.name).sort())
  expect(Math.max(...work) - Math.min(...work)).toBeLessThanOrEqual(Math.max(...world.map(job => job.seconds)))
  expect(partOf(world, 1, 1)).toHaveLength(world.length)
  const workflow = await Bun.file(join(root, '.github/workflows/ci.yml')).text()
  expect(workflow).toContain('bun run test --run-on --each --part ${{ matrix.part }}/${{ strategy.job-total }} apps/world\n')
})

test('every package with a check of its types is checked, and every page bundle built', async () => {
  const [all, builds] = await wholeWork(root, 6), named = [...new Bun.Glob('{apps,packages}/*/package.json').scanSync(root)].map(path => path.replaceAll('\\', '/').replace('/package.json', '')).filter(folder => !hasOwnCheck(folder)).sort()
  expect(all!.jobs.filter(job => !job.tests).map(job => job.name)).toEqual(['check:boundaries .', ...named.map(folder => `check ${folder}`)])
  expect(builds!.jobs.map(job => job.name)).toEqual(['apps/agents', 'apps/leitbild', 'apps/planning', 'apps/world'].map(folder => `build:ui ${folder}`))
})

test('the short check leaves out what is slow, reads the clock or starts several servers, unless it is named', async () => {
  const some = Object.keys(slow)[0]!, [short] = await shortWork(root, 3, []), [named] = await shortWork(root, 3, [some])
  const left = files.filter(file => (process.platform !== 'win32' || NOT_ON_WINDOWS[file] === undefined) && !short!.jobs.some(job => job.name === file))
  expect(left.every(file => file in slow || readsTheClock(file) || file.startsWith('packages/integration-tests/'))).toBe(true)
  expect([left.includes(some), named!.jobs.some(job => job.name === some)]).toEqual([true, true])
  // A word that was given up can stand in any file: that test is in every short check, though it is slow.
  expect(['scripts/old-words.test.ts' in slow, left.includes('scripts/old-words.test.ts')]).toEqual([true, false])
  // And it says so, each file once, the named one no longer.
  const told = (lines: ReadonlyArray<string>): string[] => lines.slice(1).flatMap(line => { const [, folder, names] = /^ {2}[^,]+, ([^:]+): (.+)$/.exec(line)!; return names!.split(' ').map(name => `${folder}/${name}`) }).sort()
  expect(told(shortLeavesOut(root, []))).toEqual(left)
  expect(told(shortLeavesOut(root, [some]))).toEqual(left.filter(file => file !== some))
  expect(shortWork(root, 3, ['apps/world/tests/gone.test.ts'])).rejects.toThrow('No such test file')
})

test('an app with a check of its own is left to it, and is there', () => {
  for (const folder of OWN_CHECK) expect([Bun.file(resolve(root, folder, 'package.json')).size > 0, files.some(file => file.startsWith(`${folder}/`))]).toEqual([true, false])
})

test('both lists name files that are there', () => {
  expect([...Object.keys(slow), ...Object.keys(NOT_ON_WINDOWS)].filter(file => !files.includes(file))).toEqual([])
  expect(READS_THE_CLOCK.filter(entry => !files.some(file => file === entry || entry.endsWith('/') && file.startsWith(entry)))).toEqual([])
})

// Side by side with others, a limit on the clock fails for the machine's reasons. A file that holds the clock to one belongs in READS_THE_CLOCK.
test('a test file that expects something to be quick stands in the list of those that run at the end', async () => {
  const quick = /expect\((?:performance|Date)\.now\(\)[^\n]*\)\.toBeLessThan|expect\([^\n]*\b(?:medianMs|wallMs|wallS|tookMs|elapsedMs)\b[^\n]*\)\.toBeLessThan/
  const found = (await Promise.all(files.map(async file => quick.test(await Bun.file(resolve(root, file)).text()) && !readsTheClock(file) ? [file] : []))).flat()
  expect(found).toEqual([])
})

test('a change only in an app with a check of its own leaves the receipt standing; any other change does not', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'receipt-own-')), commit = async (file: string, text: string): Promise<string> => {
    await Bun.write(join(repo, file), text); await git(repo, 'add', '-A'); await git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', text)
    return await git(repo, 'rev-parse', 'HEAD')
  }
  try {
    await git(repo, 'init', '-q')
    const own = OWN_CHECK[0]!, first = await commit('a', 'one'), [inOwn, outside] = [await commit(`${own}/b`, 'two'), await commit('a', 'three')]
    const tree = async (code: string) => (await receiptFile(repo, code, 'k')).tree
    expect(await tree(inOwn)).toBe(await tree(first))
    expect(await tree(outside)).not.toBe(await tree(first))
    // An earlier commit is asked for when the folder has moved on in that app: GitHub's run on it still counts.
    expect(await tree(await commit(`${own}/b`, 'four'))).toBe(await tree(outside))
    expect(await tree(inOwn)).toBe(await tree(first))
    await Bun.write(join(repo, own, 'c'), 'not committed')
    expect(await cleanRevision(repo)).toBe(await git(repo, 'rev-parse', 'HEAD'))
    await Bun.write(join(repo, 'd'), 'not committed')
    expect(cleanRevision(repo)).rejects.toThrow('Commit or move outstanding files')
  } finally { await rm(repo, { recursive: true, force: true }) }
})

test('only the newest whole run of exactly these files lets them be released', () => {
  const run = (result: Run['result'], bun = 'b'): Run => ({ result, bun, at: 'then', seconds: 1, code: 'c', workers: 1, tests: { pass: 1, fail: 0, skip: 0 }, notRun: [],
    jobs: [{ name: 'a.test.ts', ok: result === 'passed', seconds: 1, pass: 1, fail: 0, skip: 0 }] })
  const of = (...runs: Run[]): Receipt => ({ tree: 't', knowledge: 'k', runs })
  expect(receiptRefusal(null, 'b')).toContain('has not run')
  expect(receiptRefusal(of(run('passed'), run('failed')), 'b')).toContain('last failed on them (then): a.test.ts')
  expect(receiptRefusal(of(run('failed')), 'b', ['a.test.ts'])).toBeNull()
  expect(receiptRefusal(of({ ...run('failed'), notRun: ['b.test.ts'] }), 'b', ['a.test.ts'])).toContain('1 jobs never ran')
  expect(receiptRefusal(of(run('failed')), 'b', ['other.test.ts'])).toContain('last failed')
  expect(receiptRefusal(of(run('stopped')), 'b', ['a.test.ts'])).toContain('was stopped')
  expect(receiptRefusal(of(run('passed'), run('stopped')), 'b')).toContain('was stopped')
  expect(receiptRefusal(of(run('passed', 'other')), 'b')).toContain('checked with Bun other')
  expect(receiptRefusal(of(run('failed'), run('passed')), 'b')).toBeNull()
})

test('the receipt is for the commit that was checked, not for what the folder holds meanwhile', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'receipt-')), commit = async (text: string): Promise<string> => {
    await Bun.write(join(repo, 'a'), text); await git(repo, 'add', 'a'); await git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', text)
    return await git(repo, 'rev-parse', 'HEAD')
  }
  try {
    await git(repo, 'init', '-q')
    const checked = await commit('one'), later = await commit('two'), { path, tree } = await receiptFile(repo, checked, 'k')
    expect(tree).toBe(await git(repo, 'rev-parse', `${checked}^{tree}`))
    const passed: Run = { result: 'passed', at: 'then', seconds: 1, code: checked, bun: `${Bun.version}+${Bun.revision} ${process.platform}-${process.arch}`, workers: 1, tests: { pass: 1, fail: 0, skip: 0 }, jobs: [], notRun: [] }
    await Bun.write(path, JSON.stringify({ tree, knowledge: 'k', runs: [passed] } satisfies Receipt))
    await requireReceipt(repo, checked, 'k')
    expect(requireReceipt(repo, later, 'k')).rejects.toThrow('has not run on exactly this code and wiki')
    expect(requireReceipt(repo, checked, 'other')).rejects.toThrow('has not run')
  } finally { await rm(repo, { recursive: true, force: true }) }
})

test('GitHub\'s passed run stands in for the check here: the same code, everything run, a wiki known here, and no failure here', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'receipt-github-')), bun = `${Bun.version}+${Bun.revision} ${process.platform}-${process.arch}`
  const run = (result: Run['result']): Run => ({ result, at: 'then', seconds: 1, code: 'c', bun, workers: 1, tests: { pass: 1, fail: 0, skip: 0 }, notRun: [], jobs: [{ name: 'a.test.ts', ok: result === 'passed', seconds: 1, pass: 1, fail: 0, skip: 0 }] })
  const commit = async (version: string): Promise<string> => { await Bun.write(join(repo, '.bun-version'), version); await git(repo, 'add', '.'); await git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', version); return await git(repo, 'rev-parse', 'HEAD') }
  const write = async (code: string, knowledge: string, result: Run['result']) => { const { path, tree } = await receiptFile(repo, code, knowledge); await Bun.write(path, JSON.stringify({ tree, knowledge, runs: [run(result)] } satisfies Receipt)) }
  const github = (sha: string, job = GITHUB_REST) => async (_: string, path: string) => path.startsWith('workflows/ci.yml/runs?branch=main&event=push&status=success')
    ? { workflow_runs: [{ id: 7, head_sha: 'f'.repeat(40) }, { id: 8, head_sha: sha, html_url: 'https://github.test/8', updated_at: 'then' }] }
    : { jobs: path === 'runs/8/jobs' ? [{ name: 'world', conclusion: 'success' }, { name: job, conclusion: 'success' }] : [] }
  const on = async (code: string, knowledge: string, ask: Parameters<typeof passedOnGithub>[2]) => passedOnGithub(repo, (await receiptFile(repo, code, knowledge)).path, ask)
  try {
    await git(repo, 'init', '-q')
    const other = await commit('0.0.1'), old = await commit(`${Bun.version}\n\n`), code = await commit(`${Bun.version}\n`)
    expect(await on(code, 'wiki', github(code))).toBeNull() // no check here has seen any wiki
    await write(old, 'wiki', 'passed'); await write(old, 'bad', 'failed')
    expect(await on(code, 'wiki', github(code))).toEqual({ url: 'https://github.test/8', at: 'then' })
    for (const knowledge of ['new', 'bad']) expect(await on(code, knowledge, github(code))).toBeNull()
    expect(await on(code, 'wiki', github(code, 'platform'))).toBeNull() // a run from before December 2026, which left tests out
    expect(await on(code, 'wiki', github(old))).toBeNull()
    expect(await on(other, 'wiki', github(other))).toBeNull() // these files ask for another Bun
    expect(await on(code, 'wiki', async () => null)).toBeNull()
    await requireReceipt(repo, code, 'wiki', [], github(code))
    expect(requireReceipt(repo, code, 'new', [], github(code))).rejects.toThrow('has not run on exactly this code and wiki')
    await write(code, 'wiki', 'failed')
    expect(requireReceipt(repo, code, 'wiki', [], github(code))).rejects.toThrow('last failed on them')
  } finally { await rm(repo, { recursive: true, force: true }) }
  expect(await Bun.file(join(root, '.github/workflows/ci.yml')).text()).toContain(`name: ${GITHUB_REST}\n`)
})

test('every test left out on Windows is named, whatever the writing of its file', async () => {
  const marks = (await Promise.all(files.map(async file => (await Bun.file(join(root, file)).text()).split("skipIf(process.platform === 'win32')").length - 1))).reduce((sum, count) => sum + count, 0)
  const own = 1 // the words above, in this file
  expect((await leftOut(root)).filter(line => line.includes('"')).length).toBe(process.platform === 'win32' ? marks - own : 0)
})
