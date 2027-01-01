// Every commit names the line of work whose session made it, in a line at its end beside Co-Authored-By:
//
//   Session: railways                        a short name of the work: small letters, digits and hyphens; no id, no path, no person's name
//   Owner-yes: 2026-12-31 09:03 UTC          only where the owner said yes to it: when, and nothing else, for the repository is public
//
// Refused is early, where it is cheap to put right: the short check ends with this look at the commits that are not on origin/main yet
// (validate.ts). A release only says which lack it, and goes on (apps/leitbild/scripts/deploy.ts). The rule holds for all that descends from
// the commit that brought this file; older ones, and work begun before it, are not asked. A commit on main is never rewritten: one that came
// there without its name gets it from a later commit, which says  Session-of: <its full hash> <name>
//
//   bun scripts/commit-names.ts [<commit>]   the same look by itself, for a commit made since the short check: before a push
import { resolve } from 'node:path'
import { git } from './git.ts'

const RULE = 'scripts/commit-names.ts'
/** Main, as last fetched. */
const PUSHED = 'origin/main'
const NAME = /^(?=.{2,30}$)[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const YES = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]) (?:[01]\d|2[0-3]):[0-5]\d UTC$/
const LATER = /^([a-f0-9]{40}) (\S+)$/

export interface Named {
  readonly commit: string
  readonly subject: string
  readonly sessions: ReadonlyArray<string>
  readonly yeses: ReadonlyArray<string>
  /** Names it gives to commits before it. */
  readonly later: ReadonlyArray<string>
}

/** One line for each commit asked for that lacks its name, or whose yes says more or less than a time. */
export const faultsOf = (commits: ReadonlyArray<Named>, asked: (commit: string) => boolean = () => true): string[] => {
  const given = new Set(commits.flatMap(({ later }) => later.flatMap(line => { const its = LATER.exec(line); return its !== null && NAME.test(its[2]!) ? [its[1]!] : [] })))
  return commits.flatMap(({ commit, subject, sessions, yeses }) => {
    if (!asked(commit) || given.has(commit)) return []
    const why = sessions.length === 0 ? 'no "Session:" line'
      : sessions.length > 1 || !NAME.test(sessions[0]!) ? 'its "Session:" line is not one short name'
      : yeses.some(yes => !YES.test(yes)) ? 'its "Owner-yes:" line says more or less than "2026-12-31 09:03 UTC"' : undefined
    return why === undefined ? [] : [`${commit.slice(0, 12)} ${subject.slice(0, 80)}: ${why}`]
  })
}

const FIELD = '\x1f', END = '\x1e', AND = '\x1d'
const lines = (of: string | undefined): string[] => (of ?? '').split(AND).map(line => line.trim()).filter(line => line !== '')
/** The commits the rule holds for, up to `until`; none before there is a rule. */
export const commitsOfTheRule = async (root: string, until: string): Promise<Named[]> => {
  const brought = (await git(root, 'log', '--diff-filter=A', '--format=%H', until, '--', RULE)).split('\n').at(-1)
  if (brought === undefined || brought === '') return []
  const trailers = (key: string): string => `%(trailers:key=${key},valueonly,separator=%x1d)`
  const said = await git(root, 'log', '--ancestry-path', `--format=${['%H', '%s', trailers('Session'), trailers('Owner-yes'), trailers('Session-of')].join('%x1f')}%x1e`, `${brought}..${until}`)
  return said.split(END).map(each => each.trimStart()).filter(each => each !== '').map(each => {
    const [commit = '', subject = '', sessions, yeses, later] = each.split(FIELD)
    return { commit, subject, sessions: lines(sessions), yeses: lines(yeses), later: lines(later) }
  })
}

const inWords = (faults: ReadonlyArray<string>, mend: string): string | null => faults.length === 0 ? null
  : `${faults.length} ${faults.length === 1 ? 'commit does' : 'commits do'} not say whose work ${faults.length === 1 ? 'it is' : 'they are'} (${RULE}):\n  ${faults.join('\n  ')}\n${mend}`
/** Those up to this commit that lack their name, in words, or null. */
export const unnamed = async (root: string, until: string): Promise<string | null> =>
  inWords(faultsOf(await commitsOfTheRule(root, until)), 'Give the name in a later commit: Session-of: <full hash> <name>')
/** The same of those that are not on main yet, where the commits themselves can still be put right. */
export const unnamedBeforePush = async (root: string, until = 'HEAD'): Promise<string | null> => {
  const own = new Set((await git(root, 'rev-list', until, '--not', PUSHED)).split('\n'))
  return inWords(faultsOf(await commitsOfTheRule(root, until), commit => own.has(commit)), 'They are not pushed yet: put the line into the commits themselves, the last one with git commit --amend.')
}

if (import.meta.main) {
  const why = await unnamedBeforePush(resolve(import.meta.dir, '..'), process.argv[2])
  console.log(why ?? `Every commit that is not on ${PUSHED} yet says whose work it is.`)
  if (why !== null) process.exit(1)
}
