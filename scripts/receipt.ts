// What passed the whole check (validate.ts), and for exactly which files: the code's tree and the wiki's commit. A deploy ships only
// files with such a receipt and tests nothing again.
import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { git } from './git.ts'
import { leitbildTree } from './own-check.ts'
import type { Done } from './jobs.ts'

export interface Run {
  readonly result: 'passed' | 'failed' | 'stopped'
  readonly at: string
  readonly seconds: number
  readonly code: string
  readonly bun: string
  readonly workers: number
  readonly tests: { readonly pass: number; readonly fail: number; readonly skip: number }
  readonly jobs: ReadonlyArray<Done>
  readonly notRun: ReadonlyArray<string>
  /** What cannot run on this kind of machine (Windows), by name. */
  readonly leftOut?: ReadonlyArray<string>
  /** The frozen plant's test files this run left out (frozen.ts), and the earlier run that stands for them. */
  readonly unchanged?: Unchanged
}
/** Test files a whole check did not run, because nothing they stand on has changed since the run of `at` on `code` ran and passed them. */
export interface Unchanged { readonly files: ReadonlyArray<string>; readonly why: string; readonly at: string; readonly code: string; readonly receipt: string }
export interface Receipt { readonly tree: string; readonly knowledge: string; readonly runs: ReadonlyArray<Run> }

export const bunHere = `${Bun.version}+${Bun.revision} ${process.platform}-${process.arch}`
/** Shared by every worktree of this repository and outside all of them: never committed, never in a release. For the commit's tree
 *  without the apps that have a check of their own (own-check.ts): a change there leaves the receipt standing. */
export const receiptFile = async (codeRoot: string, code: string, knowledge: string): Promise<{ readonly path: string; readonly tree: string }> => {
  const tree = await leitbildTree(codeRoot, await git(codeRoot, 'rev-parse', '--verify', `${code}^{commit}`))
  return { tree, path: join(await receiptFolder(codeRoot), `${tree}-${knowledge}.json`) }
}
export const receiptFolder = async (codeRoot: string): Promise<string> => join(await git(codeRoot, 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'leitbild-checks')
/** What GitHub's workflow answers, or null when it cannot be asked: a release then stands on this machine's receipt alone. */
const askGithub = async (root: string, path: string): Promise<any> => {
  try {
    const child = Bun.spawn(['gh', 'api', `repos/{owner}/{repo}/actions/${path}`], { cwd: root, stdout: 'pipe', stderr: 'ignore', timeout: 20_000 })
    const [text, code] = await Promise.all([new Response(child.stdout).text(), child.exited])
    return code === 0 ? JSON.parse(text) : null
  } catch { return null }
}
/** The job of ci.yml that runs everything outside World. An older run has no job of this name: it left tests out, and never counts. */
export const GITHUB_REST = 'everything but World'
/** Whether a whole check here has passed with this wiki, beside whatever code. */
const wikiPassedHere = async (receipts: string, knowledge: string): Promise<boolean> => {
  for await (const file of new Bun.Glob(`*-${knowledge}.json`).scan({ cwd: receipts, onlyFiles: true })) if ((await readReceipt(join(receipts, file)))?.runs.at(-1)?.result === 'passed') return true
  return false
}
/** GitHub's passed run of the whole check (ci.yml, after a push to main) on the code of this receipt, or null. GitHub has no wiki: its run counts
 *  only with a wiki that has passed a whole check here, never with a new one, and only for the Bun these files ask for. */
export const passedOnGithub = async (codeRoot: string, receipt: string, ask = askGithub): Promise<{ readonly url: string; readonly at: string } | null> => {
  const [tree, knowledge] = basename(receipt, '.json').split('-') as [string, string]
  if (!existsSync(dirname(receipt)) || !await wikiPassedHere(dirname(receipt), knowledge)) return null
  if (await git(codeRoot, 'show', `${tree}:.bun-version`).catch(() => null) !== Bun.version) return null
  const { workflow_runs: runs = [] } = await ask(codeRoot, 'workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=5') ?? {}
  for (const run of runs) {
    // A commit this folder does not have is not the one to be released.
    if (await leitbildTree(codeRoot, run.head_sha).catch(() => null) !== tree) continue
    const { jobs = [] } = await ask(codeRoot, `runs/${run.id}/jobs`) ?? {}
    if (jobs.some((job: any) => job.name === GITHUB_REST && job.conclusion === 'success')) return { url: run.html_url, at: run.updated_at }
  }
  return null
}
export const readReceipt = async (path: string): Promise<Receipt | null> => await Bun.file(path).exists() ? await Bun.file(path).json() as Receipt : null

/** Why these files may not be released, or null. The newest whole run decides. */
/** `forced`: the failed tests the person releasing names (`--force-check`); a failed run is accepted when they are exactly its failures. */
export const failedJobs = (run: Run): ReadonlyArray<string> => run.jobs.filter(job => !job.ok).map(job => job.name)
export const receiptRefusal = (receipt: Receipt | null, bun: string = bunHere, forced: ReadonlyArray<string> = []): string | null => {
  const last = receipt?.runs.at(-1)
  if (last === undefined) return 'the whole check has not run on exactly this code and wiki'
  const failed = failedJobs(last)
  const forcedExactly = last.result === 'failed' && failed.length > 0 && failed.length === forced.length && failed.every(name => forced.includes(name))
  if (forcedExactly && last.notRun.length > 0) return `the whole check stopped at its first failure (${last.at}) and ${last.notRun.length} jobs never ran; \`bun run validate --run-on\` runs them all`
  if (last.result !== 'passed' && !forcedExactly) return `the whole check last ${last.result === 'failed' ? 'failed' : 'was stopped'} on them (${last.at}): ${last.jobs.filter(job => !job.ok).map(job => job.name).join(', ') || 'no failure'}`
  if (last.bun !== bun) return `they were checked with Bun ${last.bun}, and this is ${bun}`
  return null
}

/** Refuses unless exactly these files passed the whole check: here, or, when it has not run here, on GitHub. A failure here stands. */
export const requireReceipt = async (codeRoot: string, code: string, knowledge: string, forced: ReadonlyArray<string> = [], ask = askGithub): Promise<void> => {
  const { path } = await receiptFile(codeRoot, code, knowledge), receipt = await readReceipt(path), refusal = receiptRefusal(receipt, bunHere, forced)
  const github = receipt === null ? await passedOnGithub(codeRoot, path, ask) : null
  if (github !== null) return console.log(`The whole check passed on exactly this code on GitHub at ${github.at} (${github.url}), and this wiki has passed one here`)
  if (refusal !== null) throw new Error(`Not released: ${refusal}. Run \`bun run validate\`, then deploy (or name exactly the failed tests with --force-check).`)
  const last = receipt!.runs.at(-1)!
  if (last.result === 'failed') console.warn(`RELEASED ALTHOUGH THESE FAILED (--force-check, ${last.at}): ${failedJobs(last).join(', ')}. Say why in the log.`)
  console.log(`The whole check passed on exactly these files at ${last.at}: ${last.tests.pass} tests in ${Math.round(last.seconds / 60)} minutes`)
  if (last.leftOut !== undefined) console.log(`Left out of it on this machine: ${last.leftOut.length} (named in the receipt)`)
  // A release never looks more checked than it was.
  if (last.unchanged !== undefined) console.log(`Left out of it, ${last.unchanged.files.length} test files (named in the receipt): ${last.unchanged.why}`)
  // Passing after a failure on the same files means a check that does not always say the same: the person who releases sees it.
  const before = receipt!.runs.slice(0, -1).filter(run => run.result === 'failed').flatMap(run => run.jobs.filter(job => !job.ok).map(job => `${job.name} (${run.at})`))
  if (before.length > 0) console.warn(`On the same files these failed in an earlier run: ${before.join(', ')}`)
}
