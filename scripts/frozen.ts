// The frozen plant's test files in the whole check (the owner's yes of 27 December 2026). The plant World has had from the start is
// frozen: LD-01 and LFR-01 replace it. Its test files were a third of the whole check's work, in every run. They now run in a whole
// check only when one of their files or World's core has changed since a whole check on this machine ran them and they passed.
// The run says which files it left out and why, and so does its receipt. Nothing else is left out by this, and nowhere else:
// GitHub's run after a push runs them (it has no receipts), `bun run test` runs them, and so does `bun run validate --all`.
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { git } from './git.ts'
import type { Receipt, Run, Unchanged } from './receipt.ts'

const NAMED: ReadonlyArray<string> = ['apps/world/tests/compose-plant-parity.test.ts', 'apps/world/tests/plant-alert-slot.test.ts', 'apps/world/tests/plant-criteria.test.ts']
/** The frozen plant's test files, by name: those the yes was given for. Not LD-01's and not LFR-01's. */
export const frozenTest = (file: string): boolean => /^apps\/world\/tests\/process-plant-(?!ld01|lfr)[^/]+\.test\.ts$/.test(file) || NAMED.includes(file)

/** What those files stand on. Their own files: the plant, and in the folder of World's tests every file that is no test (what the tests
 *  share). World's core, and the thin engine the move of World puts in front of this plant. And what every test stands on.
 *  A change anywhere else in World runs them on GitHub only. */
const STAND_ON: ReadonlyArray<string> = ['apps/world/tests', 'apps/world/src/plugins/process-plant', 'apps/world/src/core', 'apps/world/src/engines/plant', 'apps/world/package.json', 'bun.lock']
const testName = /[._](test|spec)\.[a-z]+$/
export const standsOn = (file: string): boolean => STAND_ON.some(path => file === path || file.startsWith(`${path}/`)) && (!file.startsWith('apps/world/tests/') || frozenTest(file) || !testName.test(file))

/** The files they stand on that differ between two commits, or null when that cannot be told (a commit this folder does not have). */
export const changedBetween = (root: string) => async (from: string, to: string): Promise<string[] | null> => {
  try { return (await git(root, 'diff', '--name-only', '--no-renames', from, to, '--', ...STAND_ON)).split('\n').filter(Boolean).filter(standsOn) }
  catch { return null }
}

export const receiptsIn = async (folder: string): Promise<Array<readonly [string, Receipt]>> => {
  const names = await readdir(folder).catch(() => [] as string[])
  return (await Promise.all(names.filter(name => name.endsWith('.json')).map(async name => [name, await Bun.file(join(folder, name)).json() as Receipt] as const)))
}

/** How many earlier runs are asked: the newest that ran them, and a few more for a machine that checks several branches in turn. */
const ASKED = 10
/** Whether a whole check of `code` may leave `files` out: the run that stands for them, or why they run. Only a run that ran every one
 *  of them and passed each counts, with this Bun: never one that left them out itself, never one that stopped before them. */
export const unchangedSince = async (files: ReadonlyArray<string>, code: string, receipts: ReadonlyArray<readonly [string, Receipt]>, bun: string,
  changed: (from: string, to: string) => Promise<string[] | null>): Promise<{ readonly unchanged: Unchanged } | { readonly runs: string }> => {
  const ran = (run: Run): boolean => run.bun === bun && files.every(file => run.jobs.some(job => job.name === file && job.ok))
  const earlier = receipts.flatMap(([name, receipt]) => receipt.runs.filter(ran).map(run => ({ run, name }))).sort((a, b) => a.run.at < b.run.at ? 1 : -1).slice(0, ASKED)
  if (earlier.length === 0) return { runs: 'no whole check on this machine has run and passed them with this Bun' }
  let newest: string | undefined
  for (const { run, name } of earlier) {
    const differ = await changed(run.code, code)
    if (differ?.length === 0) return { unchanged: { files, at: run.at, code: run.code, receipt: name,
      why: `the frozen plant: none of its files and nothing of World's core has changed since the whole check of ${run.at} on ${run.code.slice(0, 9)} ran these test files and they passed` } }
    newest ??= differ === null ? `what changed since the whole check of ${run.at} on ${run.code.slice(0, 9)} cannot be told` : `changed since the whole check of ${run.at} ran them: ${differ.slice(0, 4).join(', ')}${differ.length > 4 ? ` and ${differ.length - 4} more` : ''}`
  }
  return { runs: newest! }
}
