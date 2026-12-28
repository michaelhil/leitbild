import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runJobs, type Job } from './jobs.ts'

const withFolder = async (work: (root: string) => Promise<void>): Promise<void> => {
  const root = await mkdtemp(join(tmpdir(), 'jobs-'))
  try { await work(root) } finally { await rm(root, { recursive: true, force: true }) }
}
const script = (root: string, name: string, code: string, seconds = 1): Job => ({ name, cwd: root, seconds, tests: false, command: [process.execPath, '-e', code] })
const testFile = async (root: string, name: string, body: string): Promise<Job> => {
  await Bun.write(join(root, `${name}.test.ts`), `import { test, expect } from 'bun:test'; ${body}`)
  return { name, cwd: root, seconds: 1, tests: true, command: [process.execPath, 'test', `./${name}.test.ts`] }
}
const quiet = { say: () => undefined }
/** Gone, or dead and not yet cleared away (`Z`), as Linux keeps a process whose parent ended first. A signal takes a moment to arrive. */
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true } catch { return false } }
const hasEnded = async (pid: number): Promise<boolean> => {
  for (let tries = 0; tries < 100; tries++) {
    if (process.platform === 'win32' ? !alive(pid) : false) return true
    const state = process.platform === 'win32' ? 'runs' : Bun.spawnSync(['ps', '-o', 'stat=', '-p', String(pid)]).stdout.toString().trim()
    if (state === '' || state.startsWith('Z')) return true
    await Bun.sleep(20)
  }
  return false
}

test('every job runs once, in a process of its own, and the tests in it are counted', async () => withFolder(async root => {
  const pid = (name: string) => `test('real', async () => { await Bun.write(${JSON.stringify(join(root, `${name}.pid`))}, String(process.pid)); expect(2).toBe(2) }); test.skip('later', () => {})`
  const ran = await runJobs([await testFile(root, 'a', pid('a')), await testFile(root, 'b', pid('b'))], { workers: 2, ...quiet })
  expect(ran.done.map(({ ok, pass, fail, skip }) => ({ ok, pass, fail, skip }))).toEqual([{ ok: true, pass: 1, fail: 0, skip: 1 }, { ok: true, pass: 1, fail: 0, skip: 1 }])
  expect([ran.notRun, ran.stoppedBy]).toEqual([[], null])
  expect(await Bun.file(join(root, 'a.pid')).text()).not.toBe(await Bun.file(join(root, 'b.pid')).text())
}))

test('asked to, it names every job with its time as it ends', async () => withFolder(async root => {
  const said: string[] = [], jobs = [script(root, 'one', ''), script(root, 'two', '')]
  await runJobs(jobs, { workers: 1, each: true, say: line => said.push(line) })
  expect(said.map(line => line.replace(/^ *[\d.]+ s  /, ''))).toEqual(['one', 'two'])
  said.length = 0
  await runJobs(jobs, { workers: 1, say: line => said.push(line) })
  expect(said).toEqual([])
}))

test('no more than the given number at a time, the longest first', async () => withFolder(async root => {
  const log = join(root, 'log'), job = (name: string, seconds: number): Job => script(root, name,
    `const { appendFileSync } = require('node:fs'); appendFileSync(${JSON.stringify(log)}, 'begin ${name}\\n'); await Bun.sleep(150); appendFileSync(${JSON.stringify(log)}, 'end ${name}\\n')`, seconds)
  await runJobs([job('short', 1), job('long', 9), job('middle', 5)], { workers: 1, ...quiet })
  const lines = (await Bun.file(log).text()).trim().split('\n')
  expect(lines.filter(line => line.startsWith('begin'))).toEqual(['begin long', 'begin middle', 'begin short'])
  await rm(log)
  await runJobs(['a', 'b', 'c', 'd', 'e'].map(name => job(name, 1)), { workers: 2, ...quiet })
  let now = 0, most = 0
  for (const line of (await Bun.file(log).text()).trim().split('\n')) { now += line.startsWith('begin') ? 1 : -1; most = Math.max(most, now) }
  expect(most).toBe(2)
}))

test('the first failure stops the run: what is under way is ended and counts as not run, nothing is tried again', async () => withFolder(async root => {
  const failing = await testFile(root, 'bad', `test('fails', async () => { await Bun.sleep(300); expect('one').toBe('two') })`)
  const ran = await runJobs([script(root, 'under-way', 'await Bun.sleep(60000)', 9), { ...failing, seconds: 8 }, script(root, 'never', `await Bun.write(${JSON.stringify(join(root, 'unreached'))}, '')`)], { workers: 2, ...quiet })
  expect(ran.done.map(({ name, ok, fail }) => [name, ok, fail])).toEqual([['bad', false, 1]])
  expect(ran.done[0]!.said).toContain('two')
  expect([...ran.notRun].sort()).toEqual(['never', 'under-way'])
  expect(await Bun.file(join(root, 'unreached')).exists()).toBe(false)
}), 20_000)

test.skipIf(process.platform !== 'win32')('on Windows a job that is ended takes what it started with it', async () => withFolder(async root => {
  const starts = script(root, 'ended', `const child = Bun.spawn([process.execPath, '-e', 'await Bun.sleep(60000)']); await Bun.write(${JSON.stringify(join(root, 'ended.pid'))}, String(child.pid)); await Bun.sleep(60000)`, 9)
  const failing = script(root, 'failing', `while (!await Bun.file(${JSON.stringify(join(root, 'ended.pid'))}).exists()) await Bun.sleep(20); await Bun.sleep(100); process.exit(1)`)
  await runJobs([starts, failing], { workers: 2, ...quiet })
  expect(await hasEnded(Number(await Bun.file(join(root, 'ended.pid')).text()))).toBe(true)
}), 20_000)

test.skipIf(process.platform === 'win32')('what a job started ends with it, whether the job ended by itself or was ended', async () => withFolder(async root => {
  const starts = (name: string, then: string): Job => script(root, name, `const child = Bun.spawn([process.execPath, '-e', "process.on('SIGTERM', () => {}); await Bun.sleep(60000)"], { stdout: 'ignore', stderr: 'ignore' }); await Bun.write(${JSON.stringify(root)} + '/${name}.pid', String(child.pid)); child.unref(); ${then}`, 9)
  const failing = script(root, 'failing', `while (!await Bun.file(${JSON.stringify(join(root, 'ended.pid'))}).exists()) await Bun.sleep(20); await Bun.sleep(100); process.exit(1)`)
  await runJobs([starts('by-itself', 'process.exit(0)'), starts('ended', 'await Bun.sleep(60000)'), failing], { workers: 3, ...quiet })
  for (const name of ['by-itself', 'ended']) { const pid = Number(await Bun.file(join(root, `${name}.pid`)).text()); expect({ name, ended: await hasEnded(pid) }).toEqual({ name, ended: true }) }
}), 20_000)

test('a line a test prints that looks like the summary is not counted', async () => withFolder(async root => {
  const { done } = await runJobs([await testFile(root, 'says', `test('says', () => { console.log('\\n 99 pass\\n'); expect(1).toBe(1) })`)], { workers: 1, ...quiet })
  expect([done[0]!.ok, done[0]!.pass]).toEqual([true, 1])
}))

test('with runOn every job runs and every failure is kept', async () => withFolder(async root => {
  const ran = await runJobs([script(root, 'one', 'process.exit(3)'), script(root, 'two', 'process.exit(4)'), script(root, 'three', '')], { workers: 1, runOn: true, ...quiet })
  expect([ran.done.filter(job => !job.ok).map(job => job.name), ran.notRun]).toEqual([['one', 'two'], []])
}))

test('a failed test is named, however much the tests after it say', async () => withFolder(async root => {
  const { done } = await runJobs([await testFile(root, 'talks', `test('the one that fails', () => { expect('one').toBe('two') })
test('the one that talks', () => { for (let at = 0; at < 400; at++) console.log('line', at); expect(1).toBe(1) })`)], { workers: 1, say: () => {} })
  expect(done[0]!.said).toContain('(fail) the one that fails')
  expect(done[0]!.said).toContain('Expected: "two"')
  expect(done[0]!.said!.split('\n').length).toBeLessThan(220)
}))

test('a test file that runs no test has failed, even where it ends well', async () => withFolder(async root => {
  const empty: Job = { name: 'empty', cwd: root, seconds: 1, tests: true, command: [process.execPath, '-e', 'console.log("nothing here")'] }
  const { done } = await runJobs([empty], { workers: 1, ...quiet })
  expect([done[0]!.ok, done[0]!.said]).toEqual([false, 'nothing here\n(it ran no test)'])
}))

test.skipIf(process.platform === 'win32').each([['SIGTERM', 143], ['SIGHUP', 129]] as const)('%s ends what is under way, starts nothing more and says who called', async (name, code) => withFolder(async root => {
  const marker = join(root, 'pid')
  const program = `import { runJobs } from ${JSON.stringify(join(import.meta.dir, 'jobs.ts'))}
    const ran = await runJobs([
      { name: 'stubborn', cwd: '.', seconds: 2, tests: false, command: [process.execPath, '-e', ${JSON.stringify(`process.on('SIGTERM', () => {}); await Bun.write(${JSON.stringify(marker)}, String(process.pid)); await Bun.sleep(60000)`)}] },
      { name: 'next', cwd: '.', seconds: 1, tests: false, command: [process.execPath, '-e', ${JSON.stringify(`await Bun.write(${JSON.stringify(join(root, 'unreached'))}, '')`)}] },
    ], { workers: 1 }); process.exit(ran.stoppedBy ?? 0)`
  const child = Bun.spawn([process.execPath, '-e', program], { stdout: 'ignore', stderr: 'inherit' }), until = Date.now() + 10_000
  while (!await Bun.file(marker).exists() && Date.now() < until) await Bun.sleep(20)
  const pid = Number(await Bun.file(marker).text())
  child.kill(name)
  expect(await child.exited).toBe(code)
  expect(() => process.kill(pid, 0)).toThrow()
  expect(await Bun.file(join(root, 'unreached')).exists()).toBe(false)
}), 20_000)
