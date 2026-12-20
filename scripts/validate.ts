// The one check of this repository: builds, type checks and test files side by side, each test file in a process of its own.
//
//   bun run validate               the whole check, of the commit, in a clean copy, with the wiki's clean commit. It alone leaves the
//                                  receipt `bun run deploy` asks for, so the same files are never tested twice. The Mac to itself.
//   bun run check:short [file…]    for a commit on a branch, on the folder as it is: every type check and every test file but the slow
//                                  ones and those that read the clock, and whatever files are named. A fixed rule: nothing is worked
//                                  out from what changed.
//   bun run check [path…]          every type check, or those under the paths
//   bun run test [path…]           every test file, or those under the paths
//   --run-on     go on after a failure and show them all      --workers <n>     how many side by side
import { mkdir, rename } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { runJobs, type Done, type Job } from './jobs.ts'
import { git } from './git.ts'
import { knowledgeRepositoryPath, publicationIn, withCleanCopy } from './prepare-platform.ts'
import { bunHere, readReceipt, receiptFile, type Receipt, type Run } from './receipt.ts'
import slow from './slow-tests.json'

const repository = resolve(import.meta.dir, '..')

// ---- what there is to run: found, never listed, so that a new package or test file cannot be forgotten -----------------------------

/** Test files that hold the clock to a limit, or whose answer depends on how fast the machine is: alone, after everything else. */
export const READS_THE_CLOCK: ReadonlyArray<string> = [
  'apps/agents/src/api/people-capabilities.test.ts',
  'apps/agents/src/core/calculations/script-runner.test.ts',
  'apps/agents/src/core/people/people-directory.test.ts',
  'apps/planning/src/solve/',                                        // a plan is the best one found before its deadline
  'apps/world/tests/scene-roles-access.test.ts',
  'apps/world/tests/scene-wait.test.ts',
  'apps/world/tests/unwatched-hold.test.ts',
  'packages/components/tests/marks.test.ts',
  'packages/integration-tests/tests/people-chat.test.ts',
  'packages/integration-tests/tests/procedure-evidence-context.test.ts',
]
export const readsTheClock = (file: string): boolean => READS_THE_CLOCK.some(entry => entry.endsWith('/') ? file.startsWith(entry) : file === entry)

/** From this many seconds on a test file is slow: it stands in slow-tests.json, and the short check leaves it out. */
const SLOW_S = 2
const slowTests: Readonly<Record<string, number>> = slow

export const testFiles = (root: string): string[] => ['apps', 'packages', 'scripts'].flatMap(folder =>
  [...new Bun.Glob(`${folder}/**/*{.test,_test,.spec,_spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}`).scanSync({ cwd: root, onlyFiles: true, dot: true })])
  .filter(path => !path.split('/').slice(0, -1).some(part => part === 'node_modules' || part.startsWith('.'))).sort()

const packages = (root: string): string[] => [...new Bun.Glob('{apps,packages}/*/package.json').scanSync({ cwd: root, onlyFiles: true })].map(dirname).sort()

// A Bun process per file: a long scene once crashed Bun 1.4.0 while one file's world was torn down for the next
// (https://github.com/oven-sh/bun/issues/47245), and no file can lean on what another one left behind.
const testJob = (root: string) => (file: string): Job => {
  const folder = /^(apps|packages)\/[^/]+/.exec(file)?.[0] ?? '.'
  return { name: file, cwd: join(root, folder), seconds: slowTests[file] ?? 1, tests: true,
    command: [process.execPath, 'test', '--isolate', '--timeout', '120000', `./${folder === '.' ? file : relative(folder, file)}`] }
}
const scriptJob = (root: string, folder: string, script: string, seconds: number): Job =>
  ({ name: `${script} ${folder}`, cwd: join(root, folder), seconds, tests: false, command: [process.execPath, 'run', script] })

const typeJobs = async (root: string): Promise<Job[]> => [scriptJob(root, '.', 'check:boundaries', 3),
  ...packages(root).map(folder => scriptJob(root, folder, 'check', folder === 'apps/world' ? 45 : folder.startsWith('apps/') ? 15 : 2))]
/** The page bundles, before the tests: some start the whole product and need them. */
const buildJobs = async (root: string): Promise<Job[]> => (await Promise.all(packages(root).map(async folder =>
  (await Bun.file(join(root, folder, 'package.json')).json()).scripts?.['build:ui'] === undefined ? [] : [scriptJob(root, folder, 'build:ui', 15)]))).flat()

export interface Work { readonly name: string; readonly workers: number; readonly jobs: ReadonlyArray<Job> }
export const wholeWork = async (root: string, workers: number): Promise<Work[]> => {
  const files = testFiles(root).map(testJob(root))
  return [
    { name: 'builds', workers, jobs: await buildJobs(root) },
    { name: 'types and tests', workers, jobs: [...await typeJobs(root), ...files.filter(({ name }) => !readsTheClock(name))] },
    { name: 'tests that read the clock, one at a time', workers: 1, jobs: files.filter(({ name }) => readsTheClock(name)) },
  ]
}
export const shortWork = async (root: string, workers: number, named: ReadonlyArray<string>): Promise<Work[]> => {
  const files = testFiles(root), unknown = named.filter(path => !files.includes(path))
  if (unknown.length > 0) throw new Error(`No such test file: ${unknown.join(', ')}`)
  // The integration tests start the built product; the short check builds nothing.
  const quick = files.filter(file => named.includes(file) || slowTests[file] === undefined && !readsTheClock(file) && !file.startsWith('packages/integration-tests/'))
  return [{ name: 'types and quick tests', workers, jobs: [...await typeJobs(root), ...quick.map(testJob(root))] }]
}

// ---- running -------------------------------------------------------------------------------------------------------------------------

const runWork = async (work: ReadonlyArray<Work>, runOn: boolean, first?: ReadonlySet<string>): Promise<Omit<Run, 'code' | 'at' | 'bun' | 'workers'> & { readonly exit: number }> => {
  const began = performance.now(), done: Done[] = [], notRun: string[] = []
  let stoppedBy: number | null = null
  for (const { name, workers, jobs } of work) {
    if (stoppedBy !== null || !runOn && done.some(job => !job.ok)) { notRun.push(...jobs.map(job => job.name)); continue }
    const at = performance.now()
    console.log(`${name}: ${jobs.length}, ${Math.min(workers, jobs.length)} at a time`)
    const ran = await runJobs(jobs, { workers, runOn, ...(first === undefined ? {} : { first }) })
    done.push(...ran.done); notRun.push(...ran.notRun); stoppedBy = ran.stoppedBy
    console.log(`${name}: ${Math.round((performance.now() - at) / 1000)} s`)
  }
  const sum = (of: 'pass' | 'fail' | 'skip'): number => done.reduce((total, job) => total + job[of], 0)
  const tests = { pass: sum('pass'), fail: sum('fail'), skip: sum('skip') }, seconds = Math.round((performance.now() - began) / 1000)
  const failed = done.filter(job => !job.ok), result = stoppedBy !== null ? 'stopped' : failed.length > 0 ? 'failed' : 'passed'
  const changed = done.filter(({ name, ok, seconds: took }) => ok && took >= 2 * SLOW_S && slowTests[name] === undefined && testName.test(name) && !readsTheClock(name))
  if (changed.length > 0) console.log(`Slow and not in scripts/slow-tests.json: ${changed.map(job => `${job.name} ${job.seconds} s`).join(', ')}`)
  console.log(`${result.toUpperCase()}: ${tests.pass} tests passed, ${tests.fail} failed, ${tests.skip} skipped; ${done.length} jobs in ${Math.floor(seconds / 60)} min ${seconds % 60} s`
    + `${failed.length > 0 ? `\nFailed: ${failed.map(job => job.name).join(', ')}` : ''}${notRun.length > 0 ? `\nNot run: ${notRun.length} (--run-on runs all)` : ''}`)
  return { result, seconds, tests, jobs: done, notRun, exit: stoppedBy ?? (result === 'passed' ? 0 : 1) }
}
const testName = /[._](test|spec)\.[a-z]+$/

const validateCommit = async (knowledgeRoot: string, workers: number, runOn: boolean): Promise<number> =>
  withCleanCopy({ codeRoot: repository, knowledgeRoot }, async (root, code, knowledge) => {
    const { path, tree } = await receiptFile(repository, knowledge.revision), receipt = await readReceipt(path)
    const lastFailed = join(dirname(path), 'last-failed.json'), at = new Date().toISOString()
    const first = new Set(await Bun.file(lastFailed).exists() ? await Bun.file(lastFailed).json() as string[] : [])
    const publication = await publicationIn(root)
    const { exit, ...run } = await runWork(await wholeWork(root, workers), runOn, first)
    // A test that writes into the code it tests would have the rest of the run check other files than the release ships.
    const written = [await git(root, 'status', '--porcelain', '--untracked-files=no'), await publicationIn(root) === publication ? '' : 'knowledge/snapshot.json'].filter(Boolean).join('\n')
    if (written) console.error(`FAILED: the run changed the files it checks:\n${written}`)
    const result = written ? 'failed' : run.result
    await mkdir(dirname(path), { recursive: true })
    const runs: Run[] = [...receipt?.runs ?? [], { ...run, result, code, at, bun: bunHere, workers }]
    await Bun.write(`${path}.new`, `${JSON.stringify({ tree, knowledge: knowledge.revision, runs } satisfies Receipt, null, 1)}\n`)
    await rename(`${path}.new`, path)
    if (run.result !== 'stopped') await Bun.write(lastFailed, JSON.stringify(run.jobs.filter(job => !job.ok).map(job => job.name)))
    console.log(`Receipt: ${path}`)
    return written ? 1 : exit
  })

if (import.meta.main) {
  const [mode, ...rest] = process.argv.slice(2), runOn = rest.includes('--run-on'), at = rest.indexOf('--workers')
  const given = at < 0 ? undefined : Number(rest[at + 1])
  const paths = rest.filter((word, index) => word !== '--run-on' && (at < 0 || index !== at && index !== at + 1))
  const flag = paths.find(word => word.startsWith('-'))
  if (flag !== undefined || given !== undefined && !(Number.isInteger(given) && given > 0)) throw new Error(`${flag ?? '--workers'}: see the head of scripts/validate.ts. For Bun's own options use \`bun test\` with a file.`)
  // Two cores are left to the machine. The short check runs beside other sessions' work.
  const workers = given ?? Math.max(2, availableParallelism() - 2), few = given ?? Math.min(3, workers)
  const under = paths.map(path => relative(repository, resolve(process.cwd(), path)))
  const within = (folder: string): boolean => under.length === 0 || under.some(path => path === '' || folder === path || folder.startsWith(`${path}/`))
  const picked = (jobs: ReadonlyArray<Job>, place: (job: Job) => string): Job[] => jobs.filter(job => within(place(job)))
  const exitOf = async (work: ReadonlyArray<Work>): Promise<number> => {
    if (work.every(({ jobs }) => jobs.length === 0)) throw new Error(`Nothing to check under ${paths.join(', ')}`)
    return (await runWork(work.filter(({ jobs }) => jobs.length > 0), runOn)).exit
  }
  if (mode === 'whole') process.exit(await validateCommit(paths[0] ? resolve(paths[0]) : knowledgeRepositoryPath(repository), workers, runOn))
  else if (mode === 'short') process.exit(await exitOf(await shortWork(repository, few, under)))
  else if (mode === 'types') process.exit(await exitOf([{ name: 'types', workers, jobs: picked(await typeJobs(repository), job => relative(repository, job.cwd)) }]))
  else if (mode === 'tests') {
    const [builds, ...work] = await wholeWork(repository, workers)
    // The integration tests start the built product; nothing else reads what is built.
    const tests = work.map(part => ({ ...part, jobs: picked(part.jobs.filter(job => job.tests), job => job.name) }))
    process.exit(await exitOf(tests.some(({ jobs }) => jobs.some(({ name }) => name.startsWith('packages/integration-tests/'))) ? [builds!, ...tests] : tests))
  } else throw new Error('Usage: bun scripts/validate.ts whole [wiki folder] | short [file…] | types [path…] | tests [path…]  [--run-on] [--workers <n>]')
}
