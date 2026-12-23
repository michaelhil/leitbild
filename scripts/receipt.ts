// What passed the whole check (validate.ts), and for exactly which files: the code's tree and the wiki's commit. A deploy ships only
// files with such a receipt and tests nothing again.
import { join } from 'node:path'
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
}
export interface Receipt { readonly tree: string; readonly knowledge: string; readonly runs: ReadonlyArray<Run> }

export const bunHere = `${Bun.version}+${Bun.revision} ${process.platform}-${process.arch}`
/** Shared by every worktree of this repository and outside all of them: never committed, never in a release. For the commit's tree
 *  without the apps that have a check of their own (own-check.ts): a change there leaves the receipt standing. */
export const receiptFile = async (codeRoot: string, code: string, knowledge: string): Promise<{ readonly path: string; readonly tree: string }> => {
  const tree = await leitbildTree(codeRoot, await git(codeRoot, 'rev-parse', '--verify', `${code}^{commit}`))
  return { tree, path: join(await git(codeRoot, 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'leitbild-checks', `${tree}-${knowledge}.json`) }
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
  if (last.result !== 'passed' && !forcedExactly) return `the whole check last ${last.result === 'failed' ? 'failed' : 'was stopped'} on them (${last.at}): ${last.jobs.filter(job => !job.ok).map(job => job.name).join(', ') || 'no failure'}`
  if (last.bun !== bun) return `they were checked with Bun ${last.bun}, and this is ${bun}`
  return null
}

/** Refuses unless exactly these two commits passed the whole check on this Mac. */
export const requireReceipt = async (codeRoot: string, code: string, knowledge: string, forced: ReadonlyArray<string> = []): Promise<void> => {
  const receipt = await readReceipt((await receiptFile(codeRoot, code, knowledge)).path), refusal = receiptRefusal(receipt, bunHere, forced)
  if (refusal !== null) throw new Error(`Not released: ${refusal}. Run \`bun run validate\`, then deploy (or name exactly the failed tests with --force-check).`)
  const last = receipt!.runs.at(-1)!
  if (last.result === 'failed') console.warn(`RELEASED ALTHOUGH THESE FAILED (--force-check, ${last.at}): ${failedJobs(last).join(', ')}. Say why in the log.`)
  console.log(`The whole check passed on exactly these files at ${last.at}: ${last.tests.pass} tests in ${Math.round(last.seconds / 60)} minutes`)
  if (last.leftOut !== undefined) console.log(`Left out of it on this machine: ${last.leftOut.length} (named in the receipt)`)
  // Passing after a failure on the same files means a check that does not always say the same: the person who releases sees it.
  const before = receipt!.runs.slice(0, -1).filter(run => run.result === 'failed').flatMap(run => run.jobs.filter(job => !job.ok).map(job => `${job.name} (${run.at})`))
  if (before.length > 0) console.warn(`On the same files these failed in an earlier run: ${before.join(', ')}`)
}
