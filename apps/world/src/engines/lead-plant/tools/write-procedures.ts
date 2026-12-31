// Writes the procedures of the lead-cooled plant as definitions, from their pages in the wiki: every step with its lines, its ways on,
// the limits of the page as checks of the plant's own readings, what is to be looked at, and why: the section of the procedure's page
// of limits that the step names as its basis. And the shelf of a unit that offers them.
// Run it by hand after a page was changed, and commit what it wrote. Where the wiki lies is said as its argument or, as the tool of the
// water plant reads it, in LEITBILD_KNOWLEDGE_REPOSITORY:
//   bun apps/world/src/engines/lead-plant/tools/write-procedures.ts <the folder of the wiki>
// It writes into definitions/lead-plant/procedures and the shelf beside it, definitions/lead-plant/procedures.json, and nowhere else.
// A page that names a reading the plant has not, or that says something no definition can hold, is refused, and nothing is written.
import { mkdir, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { markdownBody } from '@leitbild/knowledge'
import { type ParsedProcedure, type ProcedureStep, parseProcedure } from '@leitbild/procmd'
import { checkDefinition, type Data, type Definition, type Use } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { compileLfr } from '../laws/definition.ts'
import { lfrProcedureSourceId } from '../laws/procedures.ts'
import { procedureSources } from '../../../procedure-sources.ts'
import { unitFaults } from '../../../scenarios/tools/units.ts'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import { type Compare, type Needs, needsOf, plainer } from '../../procedure/tools/written.ts'
import { nameOf, wordsOf, type Word } from '../words.ts'

export const FOLDER = join(import.meta.dir, '../definitions'), SHELF = 'lead-plant/procedures'
/** The pages, by their paths in the wiki: the list the site serves them by today. */
export const PAGES: readonly string[] = procedureSources.find(({ sourceId }) => sourceId === lfrProcedureSourceId)!.documentPaths!
/** Where the wiki lies, or undefined where nobody said it. */
export const wikiFolder = (argument?: string): string | undefined => argument ?? process.env.LEITBILD_KNOWLEDGE_REPOSITORY
/** A section of a page of limits: its title and what it says, a paragraph each. A row of a table is a paragraph, and so is an item of a list. */
export type Section = { readonly title: string; readonly said: readonly string[] }
/** The page of limits beside a procedure's page: what it says before its first section, and its sections by the name a link finds them by. */
export type Limits = { readonly path: string; readonly opening: readonly string[]; readonly sections: ReadonlyMap<string, Section> }
export type Page = { readonly path: string; readonly read: ParsedProcedure; readonly limits: Limits }
/** Where a procedure's page says its limits come from: the page beside it. */
export const limitsPath = (path: string): string => path.replace(/\.md$/, '-limits.md')
/** The name a link finds a section by: its title in small letters, with a hyphen for all that is no letter or digit. */
export const anchorOf = (title: string): string => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const cellsOf = (row: string): readonly string[] => row.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim())
/** A table as lines: each row says its first cell, and every other cell under the word at the head of its column. */
const rowsSaid = (rows: readonly string[]): readonly string[] => {
  const [head = [], , ...body] = rows.map(cellsOf)
  return body.map(([first = '', ...others]) => `${first}: ${others.map((cell, i) => `${(head[i + 1] ?? '').toLowerCase()} ${cell}`).join('; ')}.`)
}
export const limitsOf = (path: string, text: string): Limits => {
  const opening: string[] = [], sections = new Map<string, Section>()
  let said = opening
  for (const block of markdownBody(text).replaceAll('\r', '').split(/\n\s*\n/).map(one => one.trim()).filter(one => one !== '')) {
    const lines = block.split('\n')
    if (block.startsWith('# ')) continue
    if (block.startsWith('## ')) {
      const title = lines[0]!.slice(3).trim(), name = anchorOf(title)
      if (sections.has(name)) throw new Error(`${path}: two sections are found by "${name}"`)
      said = []; sections.set(name, { title, said }); lines.shift()
      if (lines.length === 0) continue
    }
    if (lines.every(line => line.startsWith('|'))) said.push(...rowsSaid(lines))
    else if (lines.every(line => /^[-*] /.test(line))) said.push(...lines.map(line => line.slice(2)))
    else if (lines.some(line => /^(#|```|>|\||[-*] |\d+\. )/.test(line))) throw new Error(`${path}: "${lines[0]}" is neither a paragraph, a table nor a list, and nothing says how it reads as a reason`)
    else said.push(lines.join(' '))
  }
  return { path, opening, sections }
}
/** `pageAt`: the text of a page of the wiki, by its path. */
export const pagesFrom = (pageAt: (path: string) => Promise<string>): Promise<readonly Page[]> => Promise.all(PAGES.map(async path => {
  const beside = limitsPath(path)
  return { path, read: parseProcedure(await pageAt(path)), limits: limitsOf(beside, await pageAt(beside)) }
}))
export const pagesIn = (wiki: string): Promise<readonly Page[]> => pagesFrom(path => Bun.file(join(wiki, path)).text())

const { graph } = compileLfr('unit'), words = wordsOf(graph), parts = new Map(graph.components.map(part => [String(part.id), part]))
const form = 'definition/1' as const, asWritten = plainer([])
/** Where a page names a place or a reading of the old plant's page: what stands in its place on the page of a session. The pages serve
 *  the old plant until it goes, so they keep their words, and this list goes when they are written for the page of a session. A line
 *  of it that no page has any more stops the tool. */
const ON_A_SESSIONS_PAGE: readonly (readonly [string, string])[] = [
  [' stand together in the panel "LFR-01 controls", under "All controls". Each also stands on the card of its steam generator pair.', ' stand together on the card of the unit, under "All controls".'],
  [' stand together in the panel "LFR-01 controls", under "Lead pumps". Each also stands on the card of its pump pair.', ' stand together on the card of the unit, under "Lead pumps".'],
  ['The button "Log" lists every steam generator that was isolated, with its time.', '"Its last lines" on the card of the unit lists every steam generator that a person isolated, with its time.'],
  ['The button "Log" lists who isolated it.', '"Its last lines" on the card of the unit lists who isolated one by hand.'],
  ['The switch stands on the card "Reactor", under "Controls".', 'The switch stands on the card of the unit, under "All controls".'],
  ['Both switches stand on the card "Reactor", under "Controls".', 'Both switches stand on the card of the unit, under "All controls".'],
  ['IF "Feedwater" on the card "Feed pumps" stands by hand', 'IF "Feedwater" under "All controls" stands by hand'],
  ['IF "Lead heaters" on the card "Heating and gas" stands by hand', 'IF "Lead heaters" under "All controls" stands by hand'],
  [' in the panel, or slide it on the card "Reactor".', ' on the card of the unit.'],
  [' in the panel, or slide it on the card of the reactor.', ' on the card of the unit.'],
  ['by its speed of 0 on its card.', 'by its speed of 0 on its display.'],
  ['Open the page "Hot or frozen", or', 'Press "Hot or frozen" on the card of the unit, or'],
  ['The page "Hot or frozen" ', '"Hot or frozen" '],
  ["The page's hours count on that.", '"Hot or frozen" counts its hours on that.'],
  ['The page says how long they still last', '"Hot or frozen" says how long they still last'],
  ['"Neutrons, wide"', '"Neutron power, wide range"'],
  ['"By the assemblies" is their mean.', '"Core outlet lead, by the assemblies" is their mean.'],
  ['AND "By the assemblies" agrees', 'AND "Core outlet, by the assemblies" agrees'],
  ['"Core outlet, higher" and its margin to the reactor trip go by the higher of A and B', 'The core outlet that the overviews show and its margin to the reactor trip go by the higher of A and B'],
  // People sent out: on the old page the card of the part says how long they still need, on the page of a session the button does.
  [' and the card "Heating and gas" says how many are left.', ' and its button says how many are left.'],
  [' and the card "Main steam" says how many are left.', ' and its button says how many are left.'],
  [' and the card "Reactor" says how many are left.', ' and its button says how many are left.'],
  // The pages of limits, whose sections stand under the steps as their reasons. "The page" there is the old plant's page "Hot or frozen".
  [' comes when the page reckons less than 8 hours', ' comes when "Hot or frozen" reckons less than 8 hours'],
  ['The page reckons with everything left as it is', '"Hot or frozen" reckons with everything left as it is'],
  ['The page reckons with this.', '"Hot or frozen" reckons with this.'],
  ['the page can therefore warn of the wrong limit', '"Hot or frozen" can therefore warn of the wrong limit'],
  ['So the page and the list give both', 'So "Hot or frozen" and its list give both'],
  ['a little later than the page had said', 'a little later than "Hot or frozen" had said'],
  ['So the page sends the reader to LFR01-GAS', 'So the procedure sends the reader to LFR01-GAS'],
]
const found = new Set<string>()
/** A line of a page as the page of a session says it: links as their words, nothing in bold, and the places of the old plant's page as above. */
export const plain = (text: string): string => ON_A_SESSIONS_PAGE.reduce((said, [there, here]) => { if (!said.includes(there)) return said; found.add(there); return said.replaceAll(there, here) }, asWritten(text))
/** A paragraph of a section as a reason. A title keeps its stars, and the panel sets it apart: that of the section, where it is said, and
 *  else a sentence in bold that the paragraph begins with. Words in bold that the sentence goes on from are no title. */
export const reasonOf = (text: string, title?: string): string => {
  const said = plain(text), bold = /^\*\*([^*]+[.:?!])\*\*\s/.exec(text)?.[1], first = bold === undefined ? undefined : plain(bold)
  if (title !== undefined) return `**${plain(title)}:** ${said}`
  return first !== undefined && said.startsWith(`${first} `) ? `**${first}**${said.slice(first.length)}` : said
}
const idOf = (id: string): string => id.toLowerCase().replace(/[^a-z0-9]+/g, '-')
/** A procedure by its number and title: so the unit names the one that fits, and so a way says the one it goes on in. */
export const labelOf = ({ procedureId, title }: Pick<ParsedProcedure, 'procedureId' | 'title'>): string => `${procedureId} ${title}`
const slug = (label: string): string => plain(label).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').slice(0, 6).reduce((name, word) => (name === '' ? word : `${name}-${word}`.length > 48 ? name : `${name}-${word}`), '')

type Reading = { readonly label: string; readonly part: string; readonly word: Word }
/** What a tag of a page reads: a tag is the path of a reading in the plant's own model, and words.ts says how the frame calls it. */
const readingOf = (page: ParsedProcedure, id: string): Reading => {
  const dot = id.indexOf('.'), part = parts.get(id.slice(0, dot)), word = part && words.get(part.kind)?.get(id.slice(dot + 1)), tag = page.tags.find(one => one.id === id)
  if (part === undefined || word === undefined) throw new Error(`${page.procedureId} reads ${id}, and no part of the plant tells it`)
  if (tag?.units !== undefined && tag.units !== word.said.unit) throw new Error(`${page.procedureId} reads ${id} in ${tag.units}, and the plant tells it in ${word.said.unit}`)
  return { label: plain(tag?.description ?? word.said.label), part: nameOf(part), word }
}
const unitOf = ({ unit, inWords }: Word): string | undefined => unit ?? inWords
/** A limit as the page says it. A temperature is told in kelvin, so the limit of a check is in kelvin too, and stands behind. */
const inWords = (is: Compare, { word }: Reading): string => {
  if (is['is true'] !== undefined) return is['is true'] ? 'yes' : 'no'
  const unit = word.unit === 'K' || word.unit === 'dK' ? '°C' : word.unit === '1' ? '' : unitOf(word) ?? ''
  const one = (x: number): string => `${`${x} ${unit}`.trim()}${word.unit === 'K' ? ` (${word.tell(x) as number} K)` : ''}`
  if (is['at least'] !== undefined && is['at least'] === is['at most']) return one(is['at least'])
  return Object.entries(is).map(([how, x]) => `${how} ${one(x as number)}`).join(', ')
}
/** The limit as a look tells the reading: words.ts turns degrees Celsius into kelvin and leaves a difference as it is. */
const asTold = (is: Compare, { tell }: Word): { readonly [how: string]: Data } => Object.fromEntries(Object.entries(is).map(([how, x]) => [how, typeof x === 'number' ? tell(x) : x]))
const sayOf = (page: ParsedProcedure, needs: Needs): string => 'judge' in needs ? needs.judge : 'tag' in needs ? (reading => `${reading.label}: ${inWords(needs.is, reading)}`)(readingOf(page, needs.tag))
  : ('all' in needs ? needs.all : needs.any).map(one => sayOf(page, one)).join('all' in needs ? '; ' : '; or ')
/** Whether something of it is told by no reading: whoever confirms judges that. */
const judged = (needs: Needs): boolean => 'judge' in needs || (!('tag' in needs) && ('all' in needs ? needs.all : needs.any).some(judged))
/** All of what has to be so, each once. */
const flat = (needs: Needs): readonly Needs[] => 'all' in needs ? [...new Map(needs.all.flatMap(flat).map(one => [JSON.stringify(one), one])).values()] : 'any' in needs && needs.any.length === 1 ? flat(needs.any[0]!) : [needs]

export type Counted = { steps: number; ways: number; checked: number; checks: number; judged: number; others: number; stops: string[]; read: Set<string>; named: Set<string>; leftOut: string[] }
/** The checks for what has to be so. `up`: the way out of where they stand to the unit. */
const checksFor = (page: ParsedProcedure, all: readonly Needs[], up: string, counted: Counted): { readonly [name: string]: Use } => Object.fromEntries(all.map((one, i): [string, Use] => {
  const name = `${i + 1}`.padStart(2, '0')
  if ('tag' in one) {
    const reading = readingOf(page, one.tag), unit = unitOf(reading.word)
    counted.checks++; counted.read.add(one.tag)
    return [`check-${name}`, { of: 'tools/procedure/check', parameters: { label: `${reading.label}: ${inWords(one.is, reading)}`, variable: reading.word.name, ...(unit === undefined ? {} : { unit }), ...asTold(one.is, reading.word) }, connected: [`${up}plant/${reading.part}`] }]
  }
  if ('judge' in one) throw new Error('what is judged is no check')
  const any = 'any' in one
  return [`checks-${name}`, { of: 'tools/procedure/checks', parameters: { label: any ? 'One of these' : 'All of these', ...(any ? { 'one is enough': true } : {}) }, contains: checksFor(page, (any ? one.any : flat(one)).flatMap(more => ('all' in more && more.all.length === 1 ? flat(more) : [more])), `../${up}`, counted) }]
}))

/** A check that states how a thing should stand, "Both buses — POWERED". The page has the word "Check" before it, and so has the line: whoever
 *  ticks it says that they looked, also on the way that is for when it is not so. A check that asks a question says so itself. */
const STATED = / — /
/** The lines of a page by where they stand in a step. A line that names the basis of a step is a link to a section of a page of limits:
 *  the step's reason is what that section says (the keeper's ruling 25), and a line of the page that says why, with it. */
const DOES = { check: 'Check whether this is so: ', expected: '', action: '', decision: '', when: 'When this is so: ', until: 'Until this is so: ', concurrent: 'At the same time: ', text: '' } as const
const FIRST = { within: 'Time: ', caution: '', note: '', against: '' } as const
const WHY = { because: '' } as const
const OTHERWISE = { rno: '', unknown: 'Where it is not known: ' } as const
const BASIS = 'basis', LINK = /\[[^\]]*\]\(([^)#]*)#([^)]*)\)/g
/** The sections a line of basis names, each on the page of limits its link leads to. A link that leads to no section stops the tool. */
const basisOf = (pages: readonly Page[], here: string, text: string): readonly { readonly limits: Limits; readonly name: string; readonly section: Section }[] => {
  const links = [...text.matchAll(LINK)]
  if (links.length === 0 || text.replace(LINK, '').replace(/[\s,.]|and/g, '') !== '') throw new Error(`${here}: the basis "${text}" is more or less than links to sections of a page of limits`)
  return links.map(([, file = '', name = '']) => {
    const limits = pages.find(({ limits }) => limits.path.endsWith(`/${file}`))?.limits, section = limits?.sections.get(name)
    if (limits === undefined || section === undefined) throw new Error(`${here}: its basis leads to ${file}#${name}, and there is no such section`)
    return { limits, name, section }
  })
}
/** A way that the page ends with "stop here": the frame has no such end, so the procedure is at its end by it, and its label says which. */
const STOP = 'stop here'

const stepOf = (pages: readonly Page[], page: ParsedProcedure, step: ProcedureStep, at: number, counted: Counted): Use => {
  const lines = (which: { readonly [kind: string]: string }): readonly string[] => step.blocks.flatMap(({ kind, text }) => (kind in which ? text.split('\n').filter(line => line.trim() !== '').map(line => `${kind === 'check' && !STATED.test(line) ? '' : which[kind]!}${plain(line)}`) : []))
  const ways: { [name: string]: Use } = {}, here = `${page.procedureId} ${step.id}`
  for (const { kind } of step.blocks) if (kind !== BASIS && !(kind in DOES || kind in FIRST || kind in WHY || kind in OTHERWISE)) throw new Error(`${here}: a line of the kind "${kind}" has no place in a step`)
  // Why: what the page says itself, then each section its basis names. Where it names several, each begins with its title.
  const named = step.blocks.filter(({ kind }) => kind === BASIS).flatMap(({ text }) => basisOf(pages, here, text))
  for (const { limits, name } of named) counted.named.add(`${limits.path}#${name}`)
  const because = [...lines(WHY), ...named.flatMap(({ section }) => section.said.map((one, i) => reasonOf(one, named.length > 1 && i === 0 ? section.title : undefined)))]
  counted.steps++
  step.branches.forEach((branch, i) => {
    const decided = step.decisions?.find(({ branchIndex }) => branchIndex === i)
    if (decided !== undefined && decided.condition === undefined) throw new Error(`${here}: the way "${branch.label}" is decided by a question to the plant, which is not converted`)
    const all = decided?.condition === undefined ? [] : flat({ all: [needsOf(decided.condition, plain)] }), checks = all.filter(one => !judged(one)), judge = all.filter(judged).map(one => sayOf(page, one))
    // The other procedure, or the step of this one, by its name alone; the step of another procedure stands behind a "#".
    const [target = '', behind] = branch.target.replace(/[[\]]/g, '').replace(/^#/, '').split('#'), into = branch.targetStepId ?? behind
    const other = branch.targetKind === 'procedure' ? pages.find(({ read }) => read.procedureId === target)?.read : undefined
    if (branch.targetKind === 'procedure' && other === undefined) throw new Error(`${here}: it goes on in ${branch.target}, which is not among them`)
    if (other !== undefined && into !== undefined && !other.steps.some(({ id }) => id === into)) throw new Error(`${here}: it goes on in ${target} at ${into}, which is no step of it`)
    if (branch.targetKind === 'step' && !page.steps.some(({ id }) => id === target)) throw new Error(`${here}: the way "${branch.label}" leads to ${branch.target}, which is no step of it`)
    if (branch.targetKind === 'unknown') throw new Error(`${here}: the way "${branch.label}" leads to ${branch.target}, and nothing says where that is`)
    const stops = branch.targetKind === 'abort', label = stops ? `${plain(branch.label)}: ${STOP}` : plain(branch.label)
    let name = slug(branch.label); while (name in ways) name += '-too'
    if (name === '') throw new Error(`${here}: the way "${branch.label}" has no word to be named by`)
    counted.ways++; if (checks.length > 0) counted.checked++; if (judge.length > 0) counted.judged++; if (other !== undefined) counted.others++
    if (stops) counted.stops.push(`${here} (step ${at + 1}), way "${name}": ${label}`)
    ways[name] = {
      of: 'tools/procedure/way',
      parameters: {
        number: i + 1, label, ...(branch.because === undefined ? {} : { because: plain(branch.because) }),
        ...(branch.targetKind === 'step' ? { to: `../${target}` } : branch.targetKind === 'retry' ? { to: `../${step.id}` } : other === undefined ? { ends: true }
          : { 'goes on in': `${labelOf(other)}${into === undefined ? '' : `, at the step ${into}`}` }),
        ...(judge.length === 0 ? {} : { 'to judge': judge }),
      },
      ...(checks.length === 0 ? {} : { contains: checksFor(page, checks, '../../../../', counted) }),
    }
  })
  const does = lines(DOES), cautions = lines(FIRST), otherwise = lines(OTHERWISE)
  const reads = [...new Set(step.tagIds)].map(tag => { counted.read.add(tag); return readingOf(page, tag) }).map(({ label, part, word }) => ({ label, variable: `${part}.${word.name}`, ...(unitOf(word) === undefined ? {} : { unit: unitOf(word)! }) }))
  return {
    of: 'tools/procedure/step',
    parameters: { number: at + 1, label: plain(step.title), ...(does.length === 0 ? {} : { does }), ...(cautions.length === 0 ? {} : { cautions }), ...(otherwise.length === 0 ? {} : { otherwise }), ...(because.length === 0 ? {} : { because }), ...(reads.length === 0 ? {} : { reads: { list: reads } }) },
    ...(step.branches.length === 0 ? {} : { contains: ways }),
  }
}

/** What a page says before its first step, paragraph by paragraph: the one in bold says what the procedure is not for, and the one that
 *  begins with these words says where the controls were on the page of the old plant, which the frame has not. */
const ON_THE_OLD_PAGE = /^Names in quotation marks /
const definitionOf = (pages: readonly Page[], { path, read: page, limits }: Page, counted: Counted): Definition => {
  const is = (means: string, value: Data) => ({ means, is: value }), said = page.description.split(/\n\s*\n/).map(one => one.trim()).filter(one => one !== '' && !one.startsWith('#'))
  const notFor = said.filter(one => one.startsWith('**')), about = said.filter(one => !one.startsWith('**') && !ON_THE_OLD_PAGE.test(one))
  if (notFor.length !== 1 || page.appliesTo === undefined) throw new Error(`${page.procedureId}: the page says in "applies-to" what it is for, and in one paragraph in bold what it is not for`)
  if (said.some(one => ON_THE_OLD_PAGE.test(one))) counted.leftOut.push(`${page.procedureId}: the paragraph that says where the controls stand on the page of the old plant`)
  if ((page.foldout?.tagIds.length ?? 0) > 0) counted.leftOut.push(`${page.procedureId}: the readings beside what holds in every step (${page.foldout!.tagIds.length}); its words are there`)
  const always = (page.foldout?.text ?? '').split('\n').map(line => plain(line.replace(/^- /, ''))).filter(line => line !== '')
  // The steps first: they say which sections of the page of limits are theirs. What is of no one step is the procedure's own.
  const steps = page.steps.map((step, i) => [step.id, stepOf(pages, page, step, i, counted)] as const)
  const theirs = new Set(page.steps.flatMap(step => step.blocks.filter(({ kind }) => kind === BASIS).flatMap(({ text }) => basisOf(pages, `${page.procedureId} ${step.id}`, text))).filter(named => named.limits === limits).map(({ name }) => name))
  const own = [...limits.sections].filter(([name]) => !theirs.has(name)).flatMap(([, { title, said: lines }]) => lines.map((one, i) => reasonOf(one, i === 0 ? title : undefined)))
  const because = [...limits.opening.map(one => reasonOf(one)), ...own]
  return {
    form, name: `${SHELF}/${idOf(page.procedureId)}`, of: 'tools/procedure',
    means: `A procedure of the lead-cooled plant, ${page.procedureId}${page.category === undefined ? '' : ` (${page.category})`}: for ${page.appliesTo}.`,
    parameters: {
      label: is('What it is called where it is shown.', labelOf(page)),
      applies: is('What it was written for, and what it is not for.', [...about, notFor[0]!].map(plain).join(' ')),
      source: is('Where its text comes from, and under what terms.', `Written for the wiki of this site, where it is the page ${path}.`),
      about: is('The plant it is for.', '../plant'),
      ...(always.length === 0 ? {} : { always: is('What holds in every step of it.', always) }),
      ...(because.length === 0 ? {} : { because: is('Where its limits come from, and why, as far as it is of no one step.', because) }),
    },
    contains: Object.fromEntries(steps),
  }
}

/** The definitions of the pages, the shelf last, and what was counted on the way. */
export const definitionsOf = (pages: readonly Page[]): { readonly definitions: readonly Definition[]; readonly counted: Counted } => {
  const counted: Counted = { steps: 0, ways: 0, checked: 0, checks: 0, judged: 0, others: 0, stops: [], read: new Set(), named: new Set(), leftOut: [] }
  found.clear()
  const made = pages.map(page => definitionOf(pages, page, counted))
  const gone = ON_A_SESSIONS_PAGE.filter(([there]) => !found.has(there))
  if (gone.length > 0) throw new Error(`No page says any more what is said anew for the page of a session: ${gone.map(([there]) => `"${there.trim()}"`).join('; ')}`)
  const shelf: Definition = {
    form, name: SHELF, of: 'tools/shelf', means: 'The procedures of a lead-cooled unit. It is put into the unit, beside its plant.',
    properties: { offers: { means: 'What it offers, written by the tool engines/lead-plant/tools/write-procedures.ts.', is: { list: made.map((one, i) => ({ of: one.name!, label: labelOf(pages[i]!.read) })) } } },
    parameters: { label: { means: 'What it is called where it is shown.', is: 'Procedures' } },
  }
  return { definitions: [...made, shelf], counted }
}
export const written = (one: Definition): string => `${writtenAsText(one)}\n`
export const faultsOf = (all: readonly Definition[]): readonly string[] => {
  const { units } = read([COMMON]).words
  return all.flatMap(one => [...checkDefinition(one).faults ?? [], ...unitFaults(units, one)].map(fault => `${one.name}: ${fault.in}: ${fault.why}`))
}

if (import.meta.main) {
  const wiki = wikiFolder(process.argv[2])
  if (wiki === undefined) throw new Error('Say where the wiki lies: as the argument, or LEITBILD_KNOWLEDGE_REPOSITORY=<its folder>')
  const { definitions, counted } = definitionsOf(await pagesIn(wiki)), faults = faultsOf(definitions)
  if (faults.length > 0) { console.error(faults.join('\n')); process.exit(1) }
  await rm(join(FOLDER, SHELF), { recursive: true, force: true })
  for (const one of definitions) { const file = join(FOLDER, `${one.name}.json`); await mkdir(dirname(file), { recursive: true }); await Bun.write(file, written(one)) }
  console.log(`${definitions.length - 1} procedures: ${counted.steps} steps, ${counted.ways} ways, ${counted.checked} of them with checks (${counted.checks}), ${counted.judged} with something left to judge, ${counted.others} that go on in another procedure, ${counted.read.size} readings`)
  console.log(`Ways that the page ends with "${STOP}", and that are an end here (${counted.stops.length}):\n  ${counted.stops.join('\n  ')}`)
  const leftOut = new Map<string, number>()
  for (const one of counted.leftOut) { const what = one.slice(one.indexOf(': ') + 2).replace(/ \(\d+\)/, ''); leftOut.set(what, (leftOut.get(what) ?? 0) + 1) }
  console.log(`Reasons: ${counted.named.size} sections of the pages of limits stand under the steps that name them; the rest and each page's opening words stand with its procedure`)
  console.log(`Left in the wiki:\n  ${[...leftOut].map(([what, times]) => `${times} × ${what}`).join('\n  ')}`)
}
