// What a procedure of the wiki says, in the words of a definition: its lines without the marks, without the names of plants and of the
// papers that license one, and its limits as numbers in the units of the variables.
import type { ProcedureAssessmentCondition } from '@leitbild/procmd'

/** What is left out of the text: no plant of the real world and no paper about one is named here. `plant`: the one the reference procedures
 *  name, as they say it themselves, so that it stands in no file of this site. */
export const leftOutFor = (plant: string): readonly (readonly [RegExp, string])[] => {
  const its = (pattern: string, flags = 'gi'): RegExp => new RegExp(pattern.replaceAll('PLANT', plant), flags)
  return [
    [its('— PLANT SAMG entry conditions per [A-Z]+-\\d+\\. This wiki does not yet hold SAMG content; flag for owner\\.'), '(not among these procedures).'],
    [its('^PLANT UFSAR §[\\d.]+ \\((.*?)\\) and §[\\d.]+ \\((.*?)\\) are scenario references$'), 'What it is about: $1; $2.'],
    [/^[A-Z]{3}-\d lesson — /, ''], [its(' ?\\((?:per )?(?:WTSM[^)]*|PLANT (?:UFSAR|Tech Spec)[^)]*|UFSAR[^)]*)\\)'), ''], [/ ?\(NEI [\d-]+\)/g, ''], [/ per 10 CFR [\d.]+/g, ''], [/ per NEI [\d-]+/g, ''],
    [its('^per PLANT UFSAR §[\\d.]+,? '), ''], [its(' in PLANT Tech Spec [\\d.]+ figure'), ''], [its(' per PLANT (?:Tech Spec|UFSAR)(?: Mode \\d| §?[\\d.]*\\d| figure)*'), ''], [/ per Tech Spec [\d.]+ figure/g, ''],
    [/ \(Tech Spec [\d.]+\)/g, ''], [/\bTech Spec\b/g, 'allowed'], [/allowed allowable/g, 'allowed'], [/within allowed(?=,| AND|$| \[)/g, 'within what is allowed'], [/not exceeding allowed/g, 'not above what is allowed'],
  ]
}
/** What no definition may say: names of real plants and makers, and of the papers that license one. */
export const forbiddenFor = (names: readonly string[]): RegExp => new RegExp(`${names.join('|')}|UFSAR|NUREG|10 ?CFR|\\bNEI\\b|WTSM|\\b[A-Z]{4}-\\d{5}|\\b[A-Z]{3}-\\d lesson|https?:`, 'g')
const TAG = /«([^»]*)»/g
/** A line as it is read: links by their words, tags by their names, and those at its end not at all, for they stand under what is read. */
export const plainer = (leftOut: ReturnType<typeof leftOutFor>) => (text: string): string => {
  let line = text.replace(/\[\[([^\]#]+)(?:#[^\]]*)?\]\]/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').replace(/`/g, '').trim()
  for (const [what, instead] of leftOut) line = line.replace(what, instead)
  line = line.replace(/(?:[\s(,/]*«[^»]*»[),]*)+([.;:]?)\s*$/, (all, end: string) => (/[(]/.test(all) || !/\/|,/.test(all) ? end : all)).replace(TAG, '$1')
  line = line.replace(/\s+([,;.])/g, '$1').replace(/ {2,}/g, ' ').trim()
  return line === '' ? line : line[0]!.toUpperCase() + line.slice(1)
}

/** What a line that is to be checked says itself: it asks, or tells what to do. */
const SAYS_SO = /\?|\b(?:verify|check|recheck|read|find|select|use)\b/i
/** A line that is to be checked. The page has the word "Check" before it, and so has the line: "Rods on bottom — ON" would read as if it were
 *  so, and whoever ticks it, also on the way for when it is not, says only that they looked. In a `reference` many of them name no more than
 *  what to look at. */
export const toCheck = (line: string, reference: boolean): string =>
  (reference ? `Check: ${line}` : SAYS_SO.test(line) ? line : line.replace(/^([a-z]\. )?/, '$1Check whether this is so: '))
/** A line that says how a thing should stand after what was done. */
export const toExpect = (line: string): string => (/ — /.test(line) ? `This should now be so: ${line}` : line)

export type Compare = { readonly 'at least'?: number; readonly 'at most'?: number; readonly above?: number; readonly below?: number; readonly 'is true'?: boolean }
/** What has to be so: one reading compared, or several together. */
export type Needs = { readonly tag: string; readonly is: Compare; readonly said?: string } | { readonly judge: string } | { readonly all: readonly Needs[] } | { readonly any: readonly Needs[] }
const WORD = { '>=': 'at least', '<=': 'at most', '>': 'above', '<': 'below' } as const

/** A condition as a procedure of today writes it down for the programs. A tag or a path of the plant's own model names what is read. */
export const needsOf = (condition: ProcedureAssessmentCondition, plain: (text: string) => string): Needs => {
  const one = condition as unknown as { readonly type: string; readonly conditions?: readonly ProcedureAssessmentCondition[]; readonly tagId?: string; readonly signal?: { readonly tagId?: string; readonly path?: string }; readonly operator: string; readonly value: number | boolean; readonly unit?: string }
  if (one.type === 'all') return { all: one.conditions!.map(each => needsOf(each, plain)) }
  if (one.type === 'any') return { any: one.conditions!.map(each => needsOf(each, plain)) }
  if (condition.type === 'manual') return { judge: plain(condition.description) }
  const tag = one.tagId ?? one.signal?.tagId ?? one.signal?.path
  if (one.type !== 'comparison' || tag === undefined) throw new Error(`a condition of the type ${one.type} is not converted`)
  if (typeof one.value === 'boolean') return { tag, is: { 'is true': one.operator === '==' ? one.value : !one.value } }
  if (one.operator === '==') return { tag, is: { 'at least': one.value, 'at most': one.value } }
  if (!(one.operator in WORD)) throw new Error(`the comparison ${one.operator} is not converted`)
  return { tag, is: { [WORD[one.operator as keyof typeof WORD]]: one.value } }
}

/** What a sentence compares, and the tag that says it, where the sentence names none itself. */
const SUBJECTS: readonly (readonly [RegExp, string])[] = [[/subcooling/i, 'SUB-MARGIN'], [/RVLS/, 'RVLS-DYN'], [/RCS pressure|P_RCS/, 'PT-455'], [/T_?cold/i, 'T-COLD'], [/pressurizer level|^High level confirmed/i, 'PZR-LVL']]
const COMPARED = /(≥|≤|>|<) ?(\d+(?:\.\d+)?) ?(°F(?!\/)|%|psig)/g
const SIGN = { '≥': '>=', '≤': '<=', '>': '>', '<': '<' } as const
/** The limits in the words of a line of the reference procedures: only those with a sign, of something that is named right before. A value
 *  with "about" is not a limit; nor is one of a rate, or one that something is only to be done under. */
export const limitsIn = (text: string): readonly Needs[] => limitsSaid(text).map(ofEachLeg)
const limitsSaid = (text: string): readonly Needs[] => {
  const found: Needs[] = []
  for (const clause of text.split(';')) for (let from = 0, match: RegExpExecArray | null; (match = COMPARED.exec(clause)) !== null; from = COMPARED.lastIndex) {
    const before = clause.slice(from, match.index), last = Math.max(0, before.lastIndexOf(', ')), near = [before.slice(last), before].find(part => /«/.test(part) || SUBJECTS.some(([word]) => word.test(part))) ?? ''
    const named = [...near.matchAll(TAG)].at(-1)?.[1] ?? SUBJECTS.find(([word]) => word.test(near))?.[1]
    if (named === undefined || /ΔT|T_sat/.test(near)) continue
    const x = Number(match[2]), psi = 0.00689475729, unit = match[3]!
    const value = unit === 'psig' ? (x + 14.696) * psi : unit === '%' ? x : named === 'SUB-MARGIN' ? x * 5 / 9 : (x - 32) * 5 / 9
    found.push({ tag: named, is: { [WORD[SIGN[match[1] as keyof typeof SIGN]]]: +value.toPrecision(4) }, said: `${match[1]} ${match[2]} ${unit}` })
  }
  return found
}
/** The cold leg of each loop. The coldest of them is nothing the plant works out: it is at least so warm when each is, and at most when one is. */
const COLD_LEGS = ['TE-411-COLD', 'TE-421-COLD', 'TE-431-COLD', 'TE-441-COLD']
const ofEachLeg = (needs: Needs): Needs => {
  if (!('tag' in needs) || needs.tag !== 'T-COLD') return needs
  const each = COLD_LEGS.map(tag => ({ ...needs, tag }))
  return needs.is['at least'] !== undefined || needs.is.above !== undefined ? { all: each } : { any: each }
}
/** For how long on end a way has to be so, in seconds, where its words say it. */
export const holdsFor = (label: string): number => 60 * Number(/≥ ?(\d+) ?min/.exec(label)?.[1] ?? 0)
