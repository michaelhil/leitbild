// Writes the procedures of the old plant as definitions, from the pages of the wiki that the site serves today: every step with its lines,
// its ways on, its limits as the page says them, and what is to be looked at. And the shelf of a unit that offers them.
// Run it by hand, after a page was changed; the wiki is not published while the files differ from its pages. It runs the plant for a
// while, to know which part tells the flow of a line:
//   LEITBILD_KNOWLEDGE_REPOSITORY=<the folder of the wiki> bun apps/world/src/engines/procedure/tools/write-procedures.ts
import { mkdir, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { type ParsedProcedure, type ProcedureStep, parseProcedure } from '@leitbild/procmd'
import type { Definition, Data, Named, Use } from '@leitbild/scenario'
import { compileProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../../plugins/process-plant/plant-definitions.ts'
import { procedureSources } from '../../../procedure-sources.ts'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import { binder } from '../../../views/display/tools/bind.ts'
import { type Compare, type Needs, forbiddenFor, holdsFor, leftOutFor, limitsIn, needsOf, plainer, toCheck, toExpect } from './written.ts'

export const FOLDER = join(import.meta.dir, '../../../scenarios/definitions'), SHELF = 'procedures/plant'
/** What stands in `lost` of a procedure that names a real plant or a paper on one. */
export const STILL_SAYS = 'its text still says'
export const written = (one: Definition): string => `${writtenAsText(one)}\n`

/** The procedures as definitions, and the shelf last. `pageAt`: the text of a page of the wiki, by its path. */
export const definitionsFrom = async (pageAt: (path: string) => Promise<string>) => {
  const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'unit' })), { graph } = plant, bind = binder(plant)
  const pages = await Promise.all(procedureSources[0]!.documentPaths!.map(async path => ({ path, read: parseProcedure(await pageAt(path)) })))
  const names = [...new Set(pages.filter(({ path }) => path.startsWith('archive/')).flatMap(({ read }) => [read.referencePlant ?? '', /(\S+)-style/.exec(read.appliesTo ?? '')?.[1] ?? '']))].filter(name => name !== '').flatMap(name => [name.toLowerCase(), name.charAt(0).toUpperCase() + name.slice(1)])
  const plain = plainer(leftOutFor(pages.find(({ read, path }) => path.startsWith('archive/') && read.referencePlant !== undefined)!.read.referencePlant!)), forbidden = forbiddenFor(names)
  const idOf = (id: string): string => id.toLowerCase().replace(/\./g, '-'), labelOf = ({ procedureId, title }: ParsedProcedure): string => `${procedureId} ${title}`
  const named = (id: string): ParsedProcedure | undefined => pages.find(({ read }) => read.procedureId === id)?.read
  const slug = (label: string): string => plain(label).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').slice(0, 6).reduce((name, word) => (name === '' ? word : `${name}-${word}`.length > 48 ? name : `${name}-${word}`), '')
  const SHORT = /\b(si|rcs|rcps?|sgs?|sgtr|afw|mfw|msl|msivs?|pzr|csfs?|ac|dc|icc|rhr|rwst|eccs|loca|porvs?|ctmt|atws)\b/g
  const human = (id: string): string => { const said = id.replaceAll('-', ' ').replace(SHORT, one => (one.endsWith('s') && one !== 'rcs' && one !== 'eccs' ? `${one.slice(0, -1).toUpperCase()}s` : one.toUpperCase())); return said.charAt(0).toUpperCase() + said.slice(1) }

  type Reading = { readonly label: string; readonly variable?: string; readonly unit?: string; readonly warm: boolean }
  const lacking = new Map<string, Set<string>>(), counted = { steps: 0, ways: 0, checked: 0, checks: 0, judged: 0, limits: [] as string[] }
  /** Tags of the procedures for what the plant's model has under another name: the same reading of the same part. */
  const SAME: { readonly [tag: string]: string } = {
    ...Object.fromEntries(['A', 'B', 'C', 'D'].flatMap(loop => [[`ARV-${loop}`, `steamGeneratorReliefValve${loop}.effectivePositionFraction`], [`SI-CL-${loop}-FLOW`, `safety-injection-header-to-cold-leg-${loop.toLowerCase()}.flowKgPerS`]])),
    'BLOCK-456A': 'pressurizer.blockValveEffectivePositionFraction', 'RT-PB': 'manualReactorTrip.pushbutton',
  }
  /** And those of what the plant's protection holds, which is no number of its model. */
  const HELD: { readonly [tag: string]: string } = { 'SI-ACTUATED': 'logic.safety-injection-actuated', 'SI-SIG': 'logic.safety-injection-actuated' }
  /** What a tag or a path of the plant's model reads, and where a component of the unit tells it. */
  const readingOf = (page: ParsedProcedure, name: string): Reading => {
    const tag = page.tags.find(({ id }) => id === name), binding = (name in SAME ? graph.signalBindingByPath.get(SAME[name] as never) : undefined) ?? graph.signalBindingByTagId.get(name as never) ?? graph.signalBindingByPath.get(name as never) ?? (tag?.simPath === undefined ? undefined : graph.signalBindingByPath.get(tag.simPath as never) ?? graph.signalBindingByExternalRef.get(tag.simPath as never))
    if (name in HELD) return { label: tag === undefined ? `${name}: Safety injection actuated` : `${name}: ${plain(tag.description ?? name)}`, variable: HELD[name]!, warm: false }
    const variable = binding && bind.variableOf(String(binding.path)), label = tag === undefined ? (binding?.label ?? name) : `${name}: ${plain(tag.description ?? name)}`
    if (variable === undefined) lacking.set(name, (lacking.get(name) ?? new Set()).add(page.procedureId))
    const word = binding && bind.wordOf(String(binding.path))
    return { label, warm: binding?.unit === 'degC' && binding.quantity === 'temperature', ...(variable === undefined ? {} : { variable }), ...(word !== undefined ? { unit: word.unit ?? word.inWords ?? '' } : binding === undefined || binding.unit === 'boolean' ? {} : { unit: binding.unit }) }
  }

  const inWords = (is: Compare, { unit = '', warm }: Reading): string => {
    if (is['is true'] !== undefined) return is['is true'] ? 'yes' : 'no'
    if (is['at least'] !== undefined && is['at least'] === is['at most']) return `${is['at least']} ${unit === '1' ? '' : unit}`.trim()
    return Object.entries(is).map(([word, x]) => `${word} ${x as number} ${warm ? '°C' : unit === 'dK' ? 'K' : unit === '1' ? '' : unit}`.trim()).join(', ')
  }
  const sayOf = (page: ParsedProcedure, needs: Needs): string => 'judge' in needs ? needs.judge : 'tag' in needs ? (reading => `${reading.label.replace(/^\S+: /, '').replace(/ \(.*\)$/, '')}: ${inWords(needs.is, reading)}${needs.said === undefined ? '' : ` (${needs.said})`}`)(readingOf(page, needs.tag))
    : ('all' in needs ? needs.all : needs.any).map(one => sayOf(page, one)).join('all' in needs ? '; ' : '; or ')
  const tellable = (page: ParsedProcedure, needs: Needs): boolean => 'judge' in needs ? false : 'tag' in needs ? readingOf(page, needs.tag).variable !== undefined : ('all' in needs ? needs.all : needs.any).every(one => tellable(page, one))
  /** All of what has to be so, each once. */
  const flat = (needs: Needs): readonly Needs[] => 'all' in needs ? [...new Map(needs.all.flatMap(flat).map(one => [JSON.stringify(one), one])).values()] : 'any' in needs && needs.any.length === 1 ? flat(needs.any[0]!) : [needs]

  const kelvin = (is: Compare): Compare => Object.fromEntries(Object.entries(is).map(([word, x]) => [word, typeof x === 'number' ? +(x + 273.15).toPrecision(6) : x]))
  /** The checks for what has to be so. `up`: the way out of where they stand to the unit. */
  const checksFor = (page: ParsedProcedure, all: readonly Needs[], up: string, seconds: number): { readonly [name: string]: Use } => Object.fromEntries(all.map((one, i): [string, Use] => {
    const name = `${i + 1}`.padStart(2, '0')
    counted.checks++
    if ('tag' in one) {
      const reading = readingOf(page, one.tag), dot = reading.variable!.lastIndexOf('.')
      return [`check-${name}`, { of: 'tools/procedure/check', parameters: { label: sayOf(page, one), variable: reading.variable!.slice(dot + 1), ...(reading.unit ? { unit: reading.unit } : {}), ...(reading.warm ? kelvin(one.is) : one.is), ...(seconds > 0 ? { for: seconds } : {}) }, connected: [`${up}plant/${reading.variable!.slice(0, dot)}`] }]
    }
    if ('judge' in one) throw new Error('what is judged is no check')
    const any = 'any' in one
    return [`checks-${name}`, { of: 'tools/procedure/checks', parameters: { label: any ? 'One of these' : 'All of these', ...(any ? { 'one is enough': true } : {}) }, contains: checksFor(page, (any ? one.any : flat(one)).flatMap(more => ('all' in more && more.all.length === 1 ? flat(more) : [more])), `../${up}`, seconds) }]
  }))

  const LINES = { check: '', expected: '', action: '', decision: '', when: 'When this is so: ', until: 'Until this is so: ', concurrent: 'At the same time: ', text: '' } as const
  const FIRST = { within: 'Time: ', caution: '', note: '', against: '' } as const
  const stepOf = (page: ParsedProcedure, path: string, step: ProcedureStep, at: number): Use => {
    // Of a check with a list under it the first line says that it is one.
    const says = (kind: string, line: string, at: number): string => (kind === 'check' && at === 0 ? toCheck(line, path.startsWith('archive/')) : kind === 'expected' ? toExpect(line) : line)
    const lines = (which: { readonly [kind: string]: string }): readonly string[] => step.blocks.flatMap(({ kind, text }) => (kind in which ? text.split('\n').filter(line => line.trim() !== '').map((line, at) => `${which[kind]!}${says(kind, plain(line), at)}`) : []))
    const normal = step.branches.findIndex(({ outcome }) => outcome === 'normal'), reference = path.startsWith('archive/'), tags = [...new Set(step.tagIds)], ways: { [name: string]: Use } = {}
    counted.steps++
    step.branches.forEach((branch, i) => {
      const decided = step.decisions?.find(({ branchIndex }) => branchIndex === i), input = decided?.observation?.input as { readonly condition?: never; readonly windowSeconds?: number } | undefined, condition = decided?.condition ?? input?.condition
      // In the reference procedures the limits stand in words: those of what is to be checked are of the first way that goes on as it should.
      const said = reference ? [...limitsIn(branch.label), ...(i === normal ? step.blocks.filter(({ kind }) => kind === 'check' || kind === 'text').flatMap(({ text }) => limitsIn(text)) : [])] : []
      const all = flat({ all: [...(condition === undefined ? [] : [needsOf(condition, plain)]), ...said] }), checks = all.filter(one => tellable(page, one)), judge = all.filter(one => !tellable(page, one)).map(one => sayOf(page, one)), seconds = Math.max(holdsFor(branch.label), input?.windowSeconds ?? 0)
      if (input?.windowSeconds !== undefined) judge.push(`Over the last ${input.windowSeconds} seconds, too, as the lines of the step say it.`)
      // In the words of the reference more has to be so than what has a sign: whoever confirms it judges the rest.
      if (reference && checks.length > 0) judge.push('The rest of what the step and this way say.')
      if (said.length > 0) counted.limits.push(...said.map(one => `${page.procedureId} ${step.label} ${step.id} [${plain(branch.label).slice(0, 40)}]: ${sayOf(page, one)}${seconds > 0 ? ` for ${seconds} s` : ''}`))
      const other = branch.targetKind === 'procedure' ? /^([^#]+)(?:#(.+))?$/.exec(branch.target.replace(/[[\]]/g, ''))! : undefined, to = other && named(other[1]!), into = to?.steps.find(({ id }) => id === (other![2] ?? branch.targetStepId))
      if (branch.targetKind === 'procedure' && to === undefined) lost.push(`${page.procedureId} ${step.id}: it goes on in ${branch.target}, which is not among them`)
      if (['unknown', 'abort'].includes(branch.targetKind)) lost.push(`${page.procedureId} ${step.id}: the way "${branch.label}" leads to ${branch.target}`)
      let name = slug(branch.label); while (name in ways) name += '-too'
      counted.ways++; if (checks.length > 0) counted.checked++; if (judge.length > 0) counted.judged++
      ways[name] = {
        of: 'tools/procedure/way',
        parameters: {
          number: i + 1, label: plain(branch.label), ...(branch.because === undefined ? {} : { because: plain(branch.because) }),
          ...(branch.targetKind === 'step' ? { to: `../${branch.targetStepId ?? branch.target.replace(/^#/, '')}` } : branch.targetKind === 'retry' ? { to: `../${step.id}` } : branch.targetKind === 'end' ? { ends: true }
            : { 'goes on in': `${to === undefined ? other?.[1] ?? branch.target : labelOf(to)}${into === undefined ? '' : `, at the step ${into.id}`}` }),
          ...(judge.length === 0 ? {} : { 'to judge': judge }),
        },
        ...(checks.length === 0 ? {} : { contains: checksFor(page, checks, '../../../../', seconds) }),
      }
    })
    const does = lines(LINES), cautions = lines(FIRST), otherwise = lines({ rno: '', unknown: 'Where it is not known: ' }), because = lines({ because: '' })
    const reads = tags.map(tag => readingOf(page, tag)).map(({ label, variable, unit }) => ({ label, ...(variable === undefined ? {} : { variable }), ...(unit ? { unit } : {}) }))
    return {
      of: 'tools/procedure/step',
      parameters: { number: at + 1, label: /^Step /.test(step.title) ? human(step.id) : plain(step.title), ...(does.length === 0 ? {} : { does }), ...(cautions.length === 0 ? {} : { cautions }), ...(otherwise.length === 0 ? {} : { otherwise }), ...(because.length === 0 ? {} : { because }), ...(reads.length === 0 ? {} : { reads: { list: reads } }) },
      ...(step.branches.length === 0 ? {} : { contains: ways }),
    }
  }

  const lost: string[] = []
  const CC = 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/', REPOSITORY = 'https://github.com/samsinn-wikis/pwr-ops'
  const definitionOf = ({ path, read }: (typeof pages)[number]): Definition => {
    const reference = path.startsWith('archive/'), adapted = reference || /pwr-ops/.test(read.rawMarkdown), is = (means: string, value: Data) => ({ means, is: value })
    const always = (read.foldout?.text ?? '').split('\n').map(line => plain(line.replace(/^- /, ''))).filter(line => line !== '')
    return {
      form: 'definition/1', name: `${SHELF}/${idOf(read.procedureId)}`, of: 'tools/procedure', means: `${labelOf(read)}, as a procedure of the plant of this site. Its limits are those of its source, whether the plant meets them or not.`,
      parameters: {
        label: is('What it is called where it is shown.', labelOf(read)),
        applies: is('What it was written for, and what it is not for.', reference ? 'A reference, for a plant with four loops. It was not written for the plant of this site, and it is for no real plant: to study and to practise. A tick beside a check says that somebody looked, not that it is so.' : 'Written for the fictional plant of this site, to study and to practise. No licensed operator has reviewed it, and it is for no real plant. A tick beside a check says that somebody looked, not that it is so.'),
        source: is('Where its text comes from, and under what terms.', adapted ? `Adapted from ${read.procedureId} of pwr-ops by its contributors, ${CC}, ${REPOSITORY}. Changed: brought into steps, ways and checks, limits written in the units of this site, names of real plants and of papers on them left out${reference ? '' : ', and written anew for the plant of this site'}. This does not imply that they endorse it.` : 'Written for the wiki of this site.'),
        about: is('The plant it is for.', '../plant'),
        ...(always.length === 0 ? {} : { always: is('What holds in every step of it.', always) }),
      },
      contains: Object.fromEntries(read.steps.map((step, i) => [step.id, stepOf(read, path, step, i)])),
    }
  }

  const made = pages.map(definitionOf)
  const shelf: Definition = {
    form: 'definition/1', name: SHELF, of: 'tools/shelf', means: 'The procedures of a unit of the plant. It is put into the unit, beside its plant.',
    properties: { offers: { means: 'What it offers, written by the tool engines/procedure/tools/write-procedures.ts.', is: { list: made.map((one, i) => ({ of: one.name!, label: labelOf(pages[i]!.read) })) } } },
    parameters: {
      label: { means: 'What it is called where it is shown.', is: 'Procedures' },
    },
  }
  const definitions = [...made, shelf]
  for (const one of definitions) {
    const left = JSON.stringify({ ...one, parameters: { ...(one.parameters as Named<Data>), source: '' } }).match(forbidden)
    if (left !== null) lost.push(`${one.name}: ${STILL_SAYS} ${[...new Set(left)].join(', ')}`)
  }
  return { definitions, counted, lacking, lost }
}

if (import.meta.main) {
  const wiki = process.env.LEITBILD_KNOWLEDGE_REPOSITORY
  if (wiki === undefined) throw new Error('Say where the wiki lies: LEITBILD_KNOWLEDGE_REPOSITORY=<its folder>')
  const { definitions, counted, lacking, lost } = await definitionsFrom(path => Bun.file(join(wiki, path)).text())
  await rm(join(FOLDER, SHELF), { recursive: true, force: true })
  for (const one of definitions) { const file = join(FOLDER, `${one.name}.json`); await mkdir(dirname(file), { recursive: true }); await Bun.write(file, written(one)) }
  console.log(`${definitions.length - 1} procedures written: ${counted.steps} steps, ${counted.ways} ways, ${counted.checked} of them with checks (${counted.checks}), ${counted.judged} with something left to judge`)
  console.log(`Limits taken from words:\n  ${counted.limits.join('\n  ')}`)
  console.log(`What is read nowhere (${lacking.size}):\n  ${[...lacking].map(([name, ids]) => `${name} (${[...ids].join(', ')})`).join('\n  ')}`)
  if (lost.length > 0) console.log(`To look at:\n  ${lost.join('\n  ')}`)
}
