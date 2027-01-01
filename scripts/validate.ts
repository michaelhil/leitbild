// The one check of this repository: builds, type checks and test files side by side, each test file in a process of its own.
//
//   bun run validate               the whole check, of the commit, in a clean copy, with the wiki's clean commit. It alone leaves the
//                                  receipt `bun run deploy` asks for, so the same files are never tested twice: when they have passed,
//                                  here or on GitHub, it says so and stops (--again runs it all the same). The machine to itself.
//                                  It leaves out the frozen plant's test files while nothing they stand on has changed since a whole
//                                  check here ran them (frozen.ts), and says so, in the receipt too. --all runs them as well.
//                                  --dry says what it would run and what it would leave out, and runs nothing.
//   bun run check:short [file…]    for a commit on a branch, on the folder as it is: every type check and every test file but the slow
//                                  ones and those that read the clock, and whatever files are named. A fixed rule: nothing is worked
//                                  out from what changed. At its end it names the files it left out, and refuses commits that are not on
//                                  origin/main yet and do not say whose work they are (commit-names.ts).
//   bun run check [path…]          every type check, or those under the paths
//   bun run test [path…]           every test file, or those under the paths (inside a package: that package's)
//                                  --part <n>/<of> runs one of so many parts of about equal work, --each names every file with its
//                                  time as it ends: for GitHub, where World's files run in parts, each on a machine of its own.
//   --run-on     go on after a failure and show them all      --workers <n>     how many side by side
import { mkdir, rename } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { runJobs, type Done, type Job } from './jobs.ts'
import { git } from './git.ts'
import { unnamedBeforePush } from './commit-names.ts'
import { changedBetween, frozenTest, receiptsIn, unchangedSince } from './frozen.ts'
import { hasOwnCheck } from './own-check.ts'
import { cleanRevision, knowledgeRepositoryPath, publicationIn, withCleanCopy } from './prepare-platform.ts'
import { bunHere, passedOnGithub, readReceipt, receiptFile, receiptFolder, receiptRefusal, type Receipt, type Run, type Unchanged } from './receipt.ts'
import slow from './slow-tests.json'

const repository = resolve(import.meta.dir, '..')

// ---- what there is to run: found, never listed, so that a new package or test file cannot be forgotten -----------------------------

/** Test files that hold the clock to a limit, or whose answer depends on how fast the machine is: after everything else, two at a time, so each has a fast core to itself. */
export const READS_THE_CLOCK: ReadonlyArray<string> = [
  'apps/agents/src/api/people-capabilities.test.ts',
  'apps/agents/src/core/calculations/script-runner.test.ts',
  'apps/agents/src/core/people/people-directory.test.ts',
  'apps/planning/src/solve/',                                        // a plan is the best one found before its deadline
  'apps/world/src/session-server/test/begins.test.ts',                // an engine's start is held to its real seconds
  'apps/world/src/session-server/test/start-beside.test.ts',          // a session keeps its time while another starts
  'apps/world/tests/scene-roles-access.test.ts',
  'apps/world/tests/scene-wait.test.ts',
  'apps/world/tests/electric-grid-ac-flow.test.ts',
  'apps/world/tests/electric-grid-map-queries.test.ts',
  'apps/world/tests/process-plant-ld01-real-unit.test.ts',
  'packages/components/tests/marks.test.ts',
  'packages/integration-tests/tests/people-chat.test.ts',
  'packages/integration-tests/tests/procedure-evidence-context.test.ts',
  'packages/schedule/src/solve/',                                    // the solver's own, moved from there
  'packages/street/test/units.test.ts',
]
export const readsTheClock = (file: string): boolean => READS_THE_CLOCK.some(entry => entry.endsWith('/') ? file.startsWith(entry) : file === entry)

/** Test files that cannot run on Windows, each with the reason. GitHub's Linux machine runs them. The run names them, and the receipt too;
 *  a single test left out there says `skipIf(process.platform === 'win32')` in its file and is named the same way. */
export const NOT_ON_WINDOWS: Readonly<Record<string, string>> = {
  'apps/agents/src/core/calculations/script-runner.test.ts': 'calculations run on Linux and macOS only: their memory guard reads that system',
  'apps/world/tests/process-plant-ld01-shell.test.ts': 'the LD-01 unit is a program for Linux and macOS; its double is started by a shell script',
  // Whoever changes apps/leitbild/scripts/deploy.ts runs this one on the Mac before the commit goes on.
  'apps/leitbild/scripts/deploy-activation.test.ts': 'runs the server\'s own commands, which make symbolic links',
}
const runsHere = (file: string): boolean => process.platform !== 'win32' || NOT_ON_WINDOWS[file] === undefined
export const leftOut = async (root: string): Promise<string[]> => process.platform !== 'win32' ? [] : (await Promise.all(testFiles(root).map(async file => {
  if (!runsHere(file)) return [`${file}: ${NOT_ON_WINDOWS[file]}`]
  const text = await Bun.file(join(root, file)).text()
  return [...text.matchAll(/skipIf\(process\.platform === 'win32'\)(?:\.each\(.+?\))?\((['"`])(.+?)\1,/g)].map(match => `${file}: "${match[2]}"`)
}))).flat()

/** From this many seconds on a test file is slow: it stands in slow-tests.json, and the short check leaves it out. */
const SLOW_S = 2
const slowTests: Readonly<Record<string, number>> = slow

/** Paths as Git writes them, on Windows too: the lists and the rules here are written so. */
const found = (root: string, pattern: string, dot = false): string[] => [...new Bun.Glob(pattern).scanSync({ cwd: root, onlyFiles: true, dot })].map(path => path.replaceAll('\\', '/'))

export const testFiles = (root: string): string[] => ['apps', 'packages', 'scripts'].flatMap(folder =>
  found(root, `${folder}/**/*{.test,_test,.spec,_spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}`, true))
  .filter(path => !hasOwnCheck(path) && !path.split('/').slice(0, -1).some(part => part === 'node_modules' || part.startsWith('.'))).sort()

const packages = (root: string): string[] => found(root, '{apps,packages}/*/package.json').map(dirname).filter(folder => !hasOwnCheck(folder)).sort()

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
/** The page bundles. No test needs them, and some walk the folders they are written to: after the tests. */
const buildJobs = async (root: string): Promise<Job[]> => (await Promise.all(packages(root).map(async folder =>
  (await Bun.file(join(root, folder, 'package.json')).json()).scripts?.['build:ui'] === undefined ? [] : [scriptJob(root, folder, 'build:ui', 15)]))).flat()

export interface Work { readonly name: string; readonly workers: number; readonly jobs: ReadonlyArray<Job> }
/** `leave`: the test files this run leaves out, because nothing they stand on has changed since a run that passed them (frozen.ts). */
export const wholeWork = async (root: string, workers: number, leave: ReadonlyArray<string> = []): Promise<Work[]> => {
  const files = testFiles(root).filter(runsHere).filter(file => !leave.includes(file)).map(testJob(root))
  return [
    { name: 'types and tests', workers, jobs: [...await typeJobs(root), ...files.filter(({ name }) => !readsTheClock(name))] },
    { name: 'page bundles', workers, jobs: await buildJobs(root) },
    { name: 'tests that read the clock, two at a time', workers: Math.min(2, workers), jobs: files.filter(({ name }) => readsTheClock(name)) },
  ]
}
/** Part `one` of `of`: the jobs are dealt out the longest first, each to the part with the least work so far. So the parts take about
 *  equally long, every job is in exactly one of them, and a new test file is in one without being listed. */
export const partOf = (jobs: ReadonlyArray<Job>, one: number, of: number): Job[] => {
  const work = Array.from({ length: of }, () => 0)
  return [...jobs].sort((a, b) => b.seconds - a.seconds || (a.name < b.name ? -1 : 1)).filter(job => {
    const least = work.indexOf(Math.min(...work))
    work[least]! += job.seconds
    return least === one - 1
  })
}
/** In every short check, slow or not: a word that was given up can stand in any file, so no change says that this one is wanted. */
const ALWAYS_SHORT: ReadonlyArray<string> = ['scripts/old-words.test.ts']
/** Why the short check leaves a test file out, unless it is named. */
const notShort = (file: string): 'start several servers' | 'read the clock' | 'are slow' | undefined =>
  ALWAYS_SHORT.includes(file) ? undefined : file.startsWith('packages/integration-tests/') ? 'start several servers' : readsTheClock(file) ? 'read the clock' : slowTests[file] !== undefined ? 'are slow' : undefined
/** What the short check leaves out, by reason and folder: whoever changed what such a file tests names it. */
export const shortLeavesOut = (root: string, named: ReadonlyArray<string>): string[] => {
  const left = testFiles(root).filter(runsHere).filter(file => !named.includes(file) && notShort(file) !== undefined)
  if (left.length === 0) return []
  return [`Left out by the short check, ${left.length}; name those that test what you changed, with their folder:`,
    ...[...Map.groupBy(left, file => `${notShort(file)}, ${dirname(file)}`)].sort(([a], [b]) => a < b ? -1 : 1).map(([group, files]) => `  ${group}: ${files.map(file => basename(file)).join(' ')}`)]
}
export const shortWork = async (root: string, workers: number, named: ReadonlyArray<string>): Promise<Work[]> => {
  const files = testFiles(root), unknown = named.filter(path => !files.includes(path))
  if (unknown.length > 0) throw new Error(`No such test file: ${unknown.join(', ')}`)
  const quick = files.filter(runsHere).filter(file => named.includes(file) || notShort(file) === undefined)
  return [{ name: 'types and quick tests', workers, jobs: [...await typeJobs(root), ...quick.map(testJob(root))] }]
}

// ---- running -------------------------------------------------------------------------------------------------------------------------

const runWork = async (root: string, work: ReadonlyArray<Work>, runOn: boolean, notes: ReadonlyArray<string> = [], each = false): Promise<Omit<Run, 'code' | 'at' | 'bun' | 'workers'> & { readonly exit: number }> => {
  const began = performance.now(), done: Done[] = [], notRun: string[] = []
  let stoppedBy: number | null = null
  for (const { name, workers, jobs } of work) {
    if (stoppedBy !== null || !runOn && done.some(job => !job.ok)) { notRun.push(...jobs.map(job => job.name)); continue }
    const at = performance.now()
    console.log(`${name}: ${jobs.length}, ${Math.min(workers, jobs.length)} at a time`)
    const ran = await runJobs(jobs, { workers, runOn, each })
    done.push(...ran.done); notRun.push(...ran.notRun); stoppedBy = ran.stoppedBy
    console.log(`${name}: ${Math.round((performance.now() - at) / 1000)} s`)
  }
  const sum = (of: 'pass' | 'fail' | 'skip'): number => done.reduce((total, job) => total + job[of], 0)
  const tests = { pass: sum('pass'), fail: sum('fail'), skip: sum('skip') }, seconds = Math.round((performance.now() - began) / 1000)
  const notHere = await leftOut(root)
  if (notHere.length > 0) console.log(`Left out on Windows, ${notHere.length}:\n  ${notHere.join('\n  ')}`)
  if (notes.length > 0) console.log(notes.join('\n'))
  const failed = done.filter(job => !job.ok), result = stoppedBy !== null ? 'stopped' : failed.length > 0 ? 'failed' : 'passed'
  const changed = done.filter(({ name, ok, seconds: took }) => ok && took >= 2 * SLOW_S && slowTests[name] === undefined && testName.test(name) && !readsTheClock(name))
  if (changed.length > 0) console.log(`Slow and not in scripts/slow-tests.json: ${changed.map(job => `${job.name} ${job.seconds} s`).join(', ')}`)
  console.log(`${result.toUpperCase()}: ${tests.pass} tests passed, ${tests.fail} failed, ${tests.skip} skipped; ${done.length} jobs in ${Math.floor(seconds / 60)} min ${seconds % 60} s`
    + `${failed.length > 0 ? `\nFailed: ${failed.map(job => job.name).join(', ')}` : ''}${notRun.length > 0 ? `\nNot run: ${notRun.length} (--run-on runs all)` : ''}`)
  return { result, seconds, tests, jobs: done, notRun, ...(notHere.length > 0 ? { leftOut: notHere } : {}), exit: stoppedBy ?? (result === 'passed' ? 0 : 1) }
}
const testName = /[._](test|spec)\.[a-z]+$/

/** Where exactly these files have passed already, or null. */
const passedAlready = async (knowledgeRoot: string): Promise<string | null> => {
  const { path } = await receiptFile(repository, await cleanRevision(repository), await cleanRevision(knowledgeRoot)), receipt = await readReceipt(path)
  if (receipt !== null) return receiptRefusal(receipt) === null ? `here at ${receipt.runs.at(-1)!.at}` : null
  const github = await passedOnGithub(repository, path)
  return github === null ? null : `on GitHub at ${github.at} (${github.url})`
}

/** The frozen plant's test files that a whole check of `code` leaves out, with the files as they are in `root`, or why it runs them. */
const frozenIn = async (root: string, code: string): Promise<{ readonly unchanged?: Unchanged; readonly said: string }> => {
  const files = testFiles(root).filter(runsHere).filter(frozenTest)
  const found = await unchangedSince(files, code, await receiptsIn(await receiptFolder(repository)), bunHere, changedBetween(repository))
  return 'unchanged' in found ? { unchanged: found.unchanged, said: `Left out, ${files.length} test files: ${found.unchanged.why}. They are named in the receipt; --all runs them.` }
    : { said: `The frozen plant's ${files.length} test files run: ${found.runs}.` }
}

const validateCommit = async (knowledgeRoot: string, workers: number, runOn: boolean, all: boolean): Promise<number> =>
  withCleanCopy({ codeRoot: repository, knowledgeRoot }, async (root, code, knowledge) => {
    const { path, tree } = await receiptFile(repository, code, knowledge.revision), at = new Date().toISOString()
    const publication = await publicationIn(root), frozen = all ? null : await frozenIn(root, code), unchanged = frozen?.unchanged
    if (frozen !== null) console.log(frozen.said)
    const { exit, ...run } = await runWork(root, await wholeWork(root, workers, unchanged?.files), runOn, unchanged === undefined ? [] : [frozen!.said])
    // A test that writes into the code it tests would have the rest of the run check other files than the release ships.
    const written = [await git(root, 'status', '--porcelain', '--untracked-files=no'), await publicationIn(root) === publication ? '' : 'knowledge/snapshot.json'].filter(Boolean).join('\n')
    if (written) console.error(`FAILED: the run changed the files it checks:\n${written}`)
    const result = written ? 'failed' : run.result
    await mkdir(dirname(path), { recursive: true })
    // Read only now: another run on the same files may have ended meanwhile, and what it found stays in the receipt.
    const runs: Run[] = [...(await readReceipt(path))?.runs ?? [], { ...run, result, code, at, bun: bunHere, workers, ...(unchanged === undefined ? {} : { unchanged }) }]
    await Bun.write(`${path}.${process.pid}`, `${JSON.stringify({ tree, knowledge: knowledge.revision, runs } satisfies Receipt, null, 1)}\n`)
    await rename(`${path}.${process.pid}`, path)
    console.log(`Receipt: ${path}`)
    return written ? 1 : exit
  })

if (import.meta.main) {
  const [mode, ...rest] = process.argv.slice(2), runOn = rest.includes('--run-on'), again = rest.includes('--again'), at = rest.indexOf('--workers')
  const given = at < 0 ? undefined : Number(rest[at + 1]), whole = mode === 'whole', all = whole && rest.includes('--all'), dry = whole && rest.includes('--dry')
  const tests = mode === 'tests', each = tests && rest.includes('--each'), partAt = tests ? rest.indexOf('--part') : -1
  const [one, of] = partAt < 0 ? [1, 1] : (rest[partAt + 1] ?? '').split('/').map(Number) as [number, number]
  const paths = rest.filter((word, index) => word !== '--run-on' && word !== '--again' && !(whole && (word === '--all' || word === '--dry')) && !(tests && word === '--each')
    && (at < 0 || index !== at && index !== at + 1) && (partAt < 0 || index !== partAt && index !== partAt + 1))
  const flag = paths.find(word => word.startsWith('-')) ?? (Number.isInteger(one) && Number.isInteger(of) && one >= 1 && one <= of ? undefined : '--part')
  if (flag !== undefined || given !== undefined && !(Number.isInteger(given) && given > 0)) throw new Error(`${flag ?? '--workers'}: see the head of scripts/validate.ts. For Bun's own options use \`bun test\` with a file.`)
  // Two cores are left to the machine. The short check runs beside other sessions' work: on a third of the machine, and on three at least.
  const threads = availableParallelism(), workers = given ?? Math.max(2, threads - 2), few = given ?? Math.min(workers, Math.max(3, Math.floor(threads / 3)))
  const inRepository = (path: string): string => relative(repository, path).replaceAll('\\', '/')
  const under = paths.map(path => inRepository(resolve(process.cwd(), path)))
  const exitOf = async (work: ReadonlyArray<Work>, notes: ReadonlyArray<string> = []): Promise<number> => (await runWork(repository, work.filter(({ jobs }) => jobs.length > 0), runOn, notes, each)).exit
  // A path that names nothing is refused, so that a package that moved cannot drop out of a list of paths unseen.
  const picked = (work: ReadonlyArray<Work>, place: (job: Job) => string): Work[] => {
    const within = (path: string) => (job: Job): boolean => path === '' || place(job) === path || place(job).startsWith(`${path}/`)
    const folders = under.length > 0 ? under : [inRepository(process.cwd())]
    const empty = folders.filter(path => !work.some(({ jobs }) => jobs.some(within(path))))
    if (empty.length > 0) throw new Error(`Nothing to check under ${empty.join(', ')}`)
    return work.map(part => ({ ...part, jobs: part.jobs.filter(job => folders.some(path => within(path)(job))) }))
  }
  if (dry) {
    const frozen = all ? null : await frozenIn(repository, await cleanRevision(repository)), work = await wholeWork(repository, workers, frozen?.unchanged?.files)
    for (const { name, jobs } of work) console.log(`${name}: ${jobs.length}`)
    console.log(`${frozen === null ? 'Nothing is left out (--all).' : frozen.said}\nNothing was run: this is what a whole check of this commit would do (--dry).`)
    process.exit(0)
  }
  if (mode === 'whole') {
    const knowledgeRoot = paths[0] ? resolve(paths[0]) : knowledgeRepositoryPath(repository), passed = again ? null : await passedAlready(knowledgeRoot)
    if (passed !== null) { console.log(`Exactly these files passed the whole check ${passed}. Nothing was run; --again runs it all the same.`); process.exit(0) }
    process.exit(await validateCommit(knowledgeRoot, workers, runOn, all))
  }
  else if (mode === 'short') {
    const exit = await exitOf(await shortWork(repository, few, under), shortLeavesOut(repository, under)), nameless = await unnamedBeforePush(repository)
    if (nameless !== null) console.error(nameless)
    process.exit(exit === 0 && nameless !== null ? 1 : exit)
  }
  else if (mode === 'types') process.exit(await exitOf(picked([{ name: 'types', workers, jobs: await typeJobs(repository) }], job => inRepository(job.cwd))))
  else if (tests) {
    const work = picked((await wholeWork(repository, workers)).map(part => ({ ...part, jobs: part.jobs.filter(job => job.tests) })), job => job.name)
    const mine = partOf(work.flatMap(({ jobs }) => jobs), one, of)
    if (of > 1) console.log(`Part ${one} of ${of}: ${mine.length} of ${work.reduce((sum, { jobs }) => sum + jobs.length, 0)} test files`)
    process.exit(await exitOf(work.map(part => ({ ...part, jobs: part.jobs.filter(job => mine.includes(job)) }))))
  }
  else throw new Error('Usage: bun scripts/validate.ts whole [wiki folder] [--all] [--dry] | short [file…] | types [path…] | tests [path…] [--part <n>/<of>] [--each]  [--run-on] [--again] [--workers <n>]')
}
