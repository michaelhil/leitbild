// Writes the definitions of the lead-cooled plant from the plant's own model, after that model was changed:
//   bun apps/world/src/engines/lead-plant/tools/write-parts.ts
// Its parts with their readings and controls, its alarms and trips, what an instructor can let happen, and the unit that holds them.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { checkDefinition, type ActionSpec, type Definition, type Named, type Spec, type Use } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { compileLfr } from '../../../plugins/lfr-1/definition.ts'
import { lfrEventGroups, lfrEvents, lfrHotLeadPaths, lfrLeadPaths, lfrShutdownLeadPaths, lfrStartLeadPaths, lfrStarts } from '../../../plugins/lfr-1/model.ts'
import type { Condition, Rule } from '../../../plugins/lfr-1/plant-kit.ts'
import { unitFaults } from '../../../scenarios/tools/units.ts'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import { ALARMS as LISTS, ALARM as BASE_ALARM } from '../../alarms.ts'
import { ALARM, alarmRules, isTrip, LIST, PROTECTION, TRIP } from '../alarms.ts'
import { STARTS } from '../engine.ts'
import { definitionOf, EVENTS, kebab, localOf, nameOf, ordersOf, PART, sentence, wordsOf, type Part, type Word } from '../words.ts'

const plant = compileLfr('unit'), { graph } = plant
const words = wordsOf(graph), form = 'definition/1' as const
const meant = ({ said, inWords }: Word): string => sentence(`${said.label}${inWords === undefined ? '' : `, in ${inWords}`}`)
const some = <T extends object>(name: string, x: T | undefined): object => (x === undefined || Object.keys(x).length === 0 ? {} : { [name]: x })
const described = (part: Part, path: string) => part.variables.find(said => String(said.path) === path)!

const variablesOf = (part: Part): Named<Spec> => Object.fromEntries(part.variables.flatMap(({ path, unit: of }) => {
  const word = words.get(part.kind)!.get(localOf(path))
  return word === undefined ? [] : [[word.name, { means: meant(word), sort: of === 'boolean' ? 'true or false' : 'number', ...(word.unit === undefined ? {} : { unit: word.unit }) } satisfies Spec]]
}))
/** What is ordered of a part, in the words of its sort: the plant's own list of controls says what each takes and between what. */
const actionsOf = (part: Part): Named<ActionSpec> => Object.fromEntries([...ordersOf(part)].map(([action, control]): [string, ActionSpec] => {
  const { label } = described(part, control.path)
  if (control.form === 'press') return [action, { means: `${label}: press the button.` }]
  if (control.form === 'switch') return [action, { means: `${label}: "${control.on}" or "${control.off}".`, with: { to: { means: 'Which of the two.', sort: 'text', 'one of': [control.on, control.off] } } }]
  // No limits here: below the least the plant says why in its own sentence, which a limit of the form would say first and worse.
  return [action, {
    means: `${label}, between ${control.min} and ${control.max} ${control.unit}.${control.note === undefined ? '' : ` ${control.note}`}`,
    with: { to: { means: sentence(label), sort: 'number', unit: control.unit } },
  }]
}))
/** The readings of a part as a card shows them, each row by the name of its variable. */
const shownOf = (part: Part): Named<string> => Object.fromEntries(part.variables.flatMap(said => { const word = words.get(part.kind)!.get(localOf(said.path)); return word === undefined ? [] : [[word.name, word.name] as const] }))

/** One part of each definition: those with the same definition have the same readings and controls, or none of this is written. */
const sorts = new Map<string, Part>()
for (const part of graph.components) {
  const name = definitionOf(part), one = sorts.get(name) ?? part
  const same = (of: Part): string => JSON.stringify([of.variables.map(said => localOf(said.path)).sort(), actionsOf(of)])
  if (same(one) !== same(part)) throw new Error(`${part.id} and ${one.id} are both ${name} and have not the same readings and controls`)
  sorts.set(name, one)
}

/** The parts whose readings a rule judges. */
const partsIn = (condition: Condition): readonly string[] => {
  const paths: string[] = []
  JSON.stringify(condition, (name, x) => { if (name === 'path' && typeof x === 'string') paths.push(x); return x })
  return [...new Set(paths.map(path => path.slice(0, path.indexOf('.'))))]
}
const byId = new Map(graph.components.map(part => [String(part.id), part]))
const alarmOf = (rule: Rule): Use => {
  const tells = rule.effects.flatMap(effect => (effect.type === 'writeSignal' ? [] : [effect]))[0]!, system = plant.automation.annunciatorSystems.find(one => one.id === tells.annunciator?.system)
  const judged = partsIn(rule.condition), about = judged.length === 1 ? byId.get(judged[0]!) : undefined
  return { of: isTrip(rule) ? TRIP : ALARM, parameters: {
    alarm: String(rule.id), label: tells.title, priority: isTrip(rule) ? 'alarm' : tells.annunciator?.priority === 'high' ? 'warning' : 'caution',
    ...(system === undefined ? {} : { 'part of': system.label }), ...(about === undefined ? {} : { about: `../plant/${nameOf(about)}` }),
  } }
}
const listOf = (trips: boolean): Named<Use> => Object.fromEntries(alarmRules(plant).filter(rule => isTrip(rule) === trips).map(rule => [String(rule.id), alarmOf(rule)]))

/** The unit's leading readings, at power, shut down, in a start and once the lead is hot: what its log writes down. */
const leading = [...new Set([...lfrLeadPaths, ...lfrShutdownLeadPaths, ...lfrStartLeadPaths.counting, ...lfrStartLeadPaths.warming, ...lfrHotLeadPaths])].map(path => {
  const part = byId.get(path.slice(0, path.indexOf('.')))!
  return `plant/${nameOf(part)}.${words.get(part.kind)!.get(localOf(path))!.name}`
})
const fileOf = (file: string) => ({ file, checksum: `sha256:${createHash('sha256').update(readFileSync(join(import.meta.dir, '../..', file))).digest('hex')}` })
const data = (means: string): Spec => ({ means, sort: 'data' })
const text = (means: string): Spec => ({ means, sort: 'text' })
const yes = (means: string): Spec => ({ means, sort: 'true or false' })

export const definitions: readonly Definition[] = [
  {
    form, name: PART, means: 'A part of the lead-cooled plant, whatever its sort. The engine of a unit moves all that are of it.',
    parameters: {
      part: { means: 'Which part it is, by its name in the plant\'s own model.', sort: 'text' },
      label: { means: 'What it is called where it is shown.', sort: 'text' },
    },
  },
  ...[...sorts].map(([name, part]): Definition => ({
    form, name, of: PART, means: `A part of the lead-cooled plant: ${kebab(String(part.kind).replace(/^lfr/, '')).replaceAll('-', ' ')}. Its readings are told as its meters show them.`,
    ...some('variables', variablesOf(part)), ...some('actions', actionsOf(part)), visuals: { text: { shows: { label: 'label', ...shownOf(part) } } },
  })),
  {
    form, name: 'lead-plant/plant',
    means: 'The plant of one lead-cooled unit with its parts, each a component of its own: the core, the pools of lead, eight steam generators and lead pumps, the turbine, the air cooling of the vessel. Its engine computes all of them together. Fictional: for understanding and planning, not for operating a plant.',
    contains: Object.fromEntries(graph.components.map((part): [string, Use] => [nameOf(part), { of: definitionOf(part), parameters: { part: String(part.id), label: part.label } }])),
  },
  {
    form, name: ALARM, of: BASE_ALARM, means: 'One alarm of a lead-cooled unit. It goes when what raised it is gone, and needs no reset. Its words say what is wrong and what to do.',
    parameters: {
      alarm: { means: 'Which alarm it is, by its name in the plant\'s own rules.', sort: 'text' },
      'part of': { means: 'The part of the plant it belongs to, as the alarm list groups them.', sort: 'text' },
    },
    variables: { 'follows from': text('The alarm that stands and that this one follows from, by its label. Not set: it follows from none that stands.') },
  },
  {
    form, name: TRIP, of: ALARM, means: 'One trip of a lead-cooled unit: what its protection does by itself, and why. All trips are reset together, by the list they stand in.',
    variables: { 'came first': yes('Whether it is the first of the trips that stand: the cause of the trip.') },
  },
  { form, name: LIST, of: LISTS, means: 'The alarms of a lead-cooled unit, each a component. A trip stands in the protection, not here.', contains: listOf(false) },
  {
    form, name: PROTECTION, of: LISTS, means: 'The trips of a lead-cooled unit, each a component: what its protection does by itself and why.',
    parameters: { label: { is: 'Protection', means: 'What it is called where it is shown.' } },
    variables: {
      'can be reset': yes('Whether the trips that stand can be reset now.'),
      'not reset because': text('Why they cannot be reset now. Not set: they can, or none stands.'),
    },
    actions: { reset: { means: 'Reset all trips that stand. What they ordered stays as it is until somebody orders it otherwise.' } },
    contains: listOf(true),
  },
  {
    form, name: EVENTS,
    means: `What can happen to a lead-cooled unit, for whoever leads an exercise: ${Object.values(lfrEventGroups).map(group => group[0]!.toLowerCase() + group.slice(1)).join('; ')}. It has no variable: what was let happen shows only in what the plant then does. Put it beside the unit, and leave it out of the role of whoever operates the plant.`,
    actions: Object.fromEntries(lfrEvents.map(({ id, label, what }) => [id, { means: `${sentence(label)} ${sentence(what)}` }])),
  },
  {
    form, name: 'lead-plant/unit',
    means: 'One unit of a lead-cooled fast reactor plant, 140 MW of heat and 57.8 MW at the generator, with the code that works out its core, its lead, its steam generators, its turbine and the air that cools its vessel. Fictional: for understanding and planning, not for operating a plant.',
    engine: { code: 'lead-plant', moves: [PART, ALARM, LIST, PROTECTION, EVENTS], files: Object.values(STARTS).map(fileOf) },
    parameters: {
      label: { means: 'What it is called where it is shown.', is: 'Unit' },
      start: { means: 'Where it begins: at full power, or three days after a person tripped it, shut down with the lead held warm.', is: lfrStarts[0], 'one of': [...lfrStarts] },
    },
    variables: {
      state: text('What the unit is doing, in a word or two.'),
      tripped: yes('Whether a trip stands.'),
      'tripped by': text('The trip that came first, of those that stand. Not set: none stands.'),
      'stood at trip': text('Which alarms stood when the trip came. Not set: no trip stands.'),
      'shut down': yes('Whether the reactor is shut down.'),
      'starting up': yes('Whether a start goes on.'),
      'steam generators': text('Which of the eight are in service, which are isolated, and what an alarm has found wrong with one.'),
      lead: text('The coldest lead and where it is, and whether the lead gains or loses heat now.'),
      outlets: text('What the two thermometers at the core outlet read, and which the rods go by. Not set while the reactor is shut down.'),
      inlets: text('What the thermometers before the core read, and which is in use. Not set while the reactor is shut down.'),
      first: text('What to look at first. Not set: nothing asks for a look.'),
      asks: data('What the alarms that stand say and ask for, the urgent ones first: a list of title, text, whether it is urgent, and the part it is at. Not set: none asks.'),
      facts: data('How the unit stands, fact by fact, after a trip and in a start: a list of text and whether it is good. Not set at power.'),
      procedure: text('The procedure that fits the unit as it stands now, by its number and title. Not set: none does.'),
      sheet: data('The log sheet: a list with a line for every hour since the reactor was shut down, the latest last, with the second of the session it was begun at (time), the coldest and the hottest lead since then in degrees Celsius, the dampers in percent, and the heat of decay, to the water, to the air and of the heaters in kilowatts. Not set at power.'),
      ordered: { means: 'What was ordered since time last passed; the plant takes it in when time next passes. Only its engine reads it.', sort: 'data', for: ['engine'] },
      carried: { means: 'All that the plant holds, written when the unit is kept or rests, and gone when time passes again. Only its engine reads it.', sort: 'data', for: ['engine'] },
      chance: { means: 'Drawn once when the unit first begins: by it a leak finds its steam generator, another in every session. Only its engine reads it.', sort: 'text', for: ['engine'] },
    },
    visuals: {
      map: { symbol: 'atom', colour: '#5b6770', shows: { label: 'label' } },
      text: { shows: { label: 'label', state: 'state', 'tripped by': 'tripped by', first: 'first', 'steam generators': 'steam generators', lead: 'lead', procedure: 'procedure' } },
    },
    contains: {
      plant: { of: 'lead-plant/plant' }, protection: { of: PROTECTION }, alarms: { of: LIST },
      log: { of: 'tools/log', parameters: { of: [...leading, 'protection.standing', 'alarms.standing', 'alarms.not acknowledged'], every: 5 } },
    },
  },
]

export const FOLDER = join(import.meta.dir, '../definitions')
export const written = (one: Definition): string => `${writtenAsText(one)}\n`
export const faultsOf = (all: readonly Definition[]): readonly string[] => {
  const { units } = read([COMMON]).words
  return all.flatMap(one => [...checkDefinition(one).faults ?? [], ...unitFaults(units, one)].map(fault => `${one.name}: ${fault.in}: ${fault.why}`))
}
if (import.meta.main) {
  const faults = faultsOf(definitions)
  if (faults.length > 0) { console.error(faults.join('\n')); process.exit(1) }
  await rm(join(FOLDER, 'lead-plant/part'), { recursive: true, force: true })
  for (const one of definitions) { const file = join(FOLDER, `${one.name}.json`); await mkdir(dirname(file), { recursive: true }); await writeFile(file, written(one)) }
  console.log(`${definitions.length} definitions, ${graph.components.length} parts, ${alarmRules(plant).length} alarms and trips, ${lfrEvents.length} things that can happen`)
}
