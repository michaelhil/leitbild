// Writes the definitions of the lead-cooled plant from the plant's own model, after that model was changed:
//   bun apps/world/src/engines/lead-plant/tools/write-parts.ts
// The displays are written before it (write-displays.ts): one of the unit's two logs keeps what they draw as a line.
// Its parts with their readings and controls, its alarms and trips, what an instructor can let happen, and the unit that holds them.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { checkDefinition, type ActionSpec, type Data, type Definition, type Named, type Spec, type Use, type Visual } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { compileLfr } from '../laws/definition.ts'
import { lfrEventGroups, lfrEvents, lfrHotLeadPaths, lfrLeadPaths, lfrShutdownLeadPaths, lfrStartLeadPaths, lfrStarts, type LfrEvent } from '../laws/model.ts'
import type { Condition, Rule } from '../laws/plant-kit.ts'
import { sharedComponentOf } from '../laws/shared-components.ts'
import { unitFaults } from '../../../scenarios/tools/units.ts'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import { ALARMS as LISTS, ALARM as BASE_ALARM } from '../../alarms.ts'
import { valuesOf, WINDOW } from '../../../views/display/readings.ts'
import { ALARM, alarmRules, isTrip, LIST, PROTECTION, TRIP } from '../alarms.ts'
import { STARTS } from '../engine.ts'
import { controlsAt, definitionOf, EVENTS, isolates, kebab, localOf, nameOf, ordersOf, PART, sentence, SURE, wordsOf, type Part, type Word } from '../words.ts'

const plant = compileLfr('unit'), { graph } = plant
const words = wordsOf(graph), form = 'definition/1' as const
const meant = ({ label, inWords }: Word): string => sentence(`${label}${inWords === undefined ? '' : `, in ${inWords}`}`)
const some = <T extends object>(name: string, x: T | undefined): object => (x === undefined || Object.keys(x).length === 0 ? {} : { [name]: x })
const described = (part: Part, path: string) => part.variables.find(said => String(said.path) === path)!

const variablesOf = (part: Part): Named<Spec> => Object.fromEntries(part.variables.flatMap(({ path, unit: of }) => {
  const word = words.get(part.kind)!.get(localOf(path))
  return word === undefined ? [] : [[word.name, { means: meant(word), sort: of === 'boolean' ? 'true or false' : 'number', ...(word.unit === undefined ? {} : { unit: word.unit }) } satisfies Spec]]
}))
/** The word on a control, from the plant's own list. Where parts of a sort have one each, their number or letter at its end is left out:
 *  "Lead pump 1" to "Lead pump 8" are "Lead pump", for one definition is of all eight. */
const labelOf = (part: Part, action: string): string => {
  const all = graph.components.filter(one => sortOf(one) === sortOf(part)).map(one => ordersOf(one).get(action)!.label), each = new Set(all), alike = new Set(all.map(label => label.replace(/ (?:\d|[A-Z])$/u, '')))
  if (each.size > 1 && alike.size > 1) throw new Error(`"${action}" of ${sortOf(part)} has no one label: ${[...each].join(', ')}`)
  return [...each.size > 1 ? alike : each][0]!
}
/** What is ordered of a part, in the words of its sort: the plant's own list of controls says what each takes and between what. The
 *  meaning says the signal's own words where the label has not said them, and how the control works. */
const actionsOf = (part: Part): Named<ActionSpec> => Object.fromEntries([...ordersOf(part)].map(([action, control]): [string, ActionSpec] => {
  const signal = described(part, control.path).label, label = labelOf(part, action)
  const meaning = (how: string): string => (label.toLowerCase().includes(signal.toLowerCase()) ? `${how[0]!.toUpperCase()}${how.slice(1)}` : `${signal}: ${how}`)
  if (control.form === 'press') return [action, { label, means: meaning('a button, pressed once.'), ...(control.loses === undefined ? {} : { loses: control.loses }) }]
  if (control.form === 'switch') return [action, {
    label, means: meaning('a switch with two positions.'),
    with: {
      // Its two positions are sent by their own words: there is nothing else to say of them.
      to: { means: 'Which of the two.', sort: 'text', 'one of': [control.on, control.off] },
      // The last steam generator in service is isolated only when that is said to be meant: the unit asks for it then, and not before.
      ...(isolates(control.path) ? { [SURE]: { means: 'That it is meant, where the unit asks for it: it is the last steam generator in service and the reactor is on.', sort: 'true or false', is: false } } : {}),
    },
  }]
  // No limits here: below the least the plant says why in its own sentence, which a limit of the form would say first and worse.
  return [action, {
    label, means: meaning(`between ${control.min} and ${control.max} ${control.unit}.${control.note === undefined ? '' : ` ${control.note}`}`),
    with: { to: { means: sentence(signal), sort: 'number', unit: control.unit, step: control.step } },
  }]
}))
/** The one variable by which a part of a sort is off, and the words for it: so its card and its mark say so at a glance, also where
 *  all its alarms stand folded under another. A sort that is not here shows its alarms only. */
const OFF: { readonly [sort: string]: { readonly variable: string; readonly when: readonly Data[]; readonly says: string } } = {
  'lead-pump': { variable: 'driven', when: [false], says: 'Stopped' },
  bus: { variable: 'energized', when: [false], says: 'No power' },
  grid: { variable: 'energized', when: [false], says: 'No power' },
  breaker: { variable: 'closed', when: [false], says: 'Open' },
  // What came of the order, not the order: no water goes in and no steam comes out.
  'steam-generator': { variable: 'isolated', when: [true], says: 'Isolated' },
  'turbine-generator': { variable: 'tripped', when: [true], says: 'Tripped' },
  core: { variable: 'shut-down', when: [true], says: 'Shut down' },
  // How many of them run: none.
  pumps: { variable: 'running', when: [0], says: 'Stopped' },
  'feed-pumps': { variable: 'running', when: [0], says: 'Stopped' },
  'sea-pumps': { variable: 'running', when: [0], says: 'Stopped' },
  // It stands by for as long as its bus has power: that is no fault, and so it is not said to be stopped.
  diesel: { variable: 'speed', when: [0], says: 'Not running' },
}
const offOf = (name: string, part: Part): { readonly shows: Named<string>; readonly off?: Data } => {
  const off = OFF[name.slice(name.lastIndexOf('/') + 1)]
  if (off === undefined) return { shows: {} }
  if (!Object.values(shownOf(part)).includes(off.variable)) throw new Error(`${name} is to be off by ${off.variable}, which it does not tell`)
  return { shows: { off: off.variable }, off: { when: [...off.when], says: off.says } }
}
/** Names that do not say of what they are: a card calls such a row by its words. */
const BARE: ReadonlySet<string> = new Set(['temperature', 'pressure', 'level', 'flow', 'position', 'heat', 'power'])
/** The readings of a part as a card shows them: each row by the name of its variable, or by its words where the name is bare or words.ts
 *  has words of its own for it. */
const shownOf = (part: Part): Named<string> => Object.fromEntries(part.variables.flatMap(said => {
  const word = words.get(part.kind)!.get(localOf(said.path))
  return word === undefined ? [] : [[word.label === said.label && !BARE.has(word.name) ? word.name : word.label[0]!.toLowerCase() + word.label.slice(1), word.name] as const]
}))

/** The sorts of part of which some are a shared component's body and others are none, or another's: the air inlet among the boundaries. */
const mixed = new Set(graph.components.filter(part => new Set(graph.components.filter(one => one.kind === part.kind).map(one => sharedComponentOf(String(one.id)))).size > 1).map(part => part.kind))
/** The definition of a part: that of its sort, and one of its own where the sort alone does not say which body it is. */
const sortOf = (part: Part): string => { const body = sharedComponentOf(String(part.id)); return mixed.has(part.kind) && body !== undefined ? `${definitionOf(part)} of ${body}` : definitionOf(part) }
/** One part of each definition: those with the same definition have the same readings and controls, or none of this is written. */
const sorts = new Map<string, Part>()
for (const part of graph.components) {
  const name = sortOf(part), one = sorts.get(name) ?? part
  const same = (of: Part): string => JSON.stringify([of.variables.map(said => localOf(said.path)).sort(), actionsOf(of)])
  if (same(one) !== same(part)) throw new Error(`${part.id} and ${one.id} are both ${name} and have not the same readings and controls`)
  sorts.set(name, one)
}

/** How long, wide and high each shared component is, in metres: what a view draws that has not got its body. Each from the component's
 *  own facts (packages/components/src/common/<name>/component.toml), which are our own choice; the two marked are reckoned. */
const SIZES: { readonly [component: string]: readonly [number, number, number] } = {
  'lead-coolant-pump': [0.8, 0.8, 6.4],               // head-diameter, length
  'lead-core-assembly': [0.3, 0.2, 2.1],              // one assembly: across corners, across-flats, length
  'lead-oxygen-station': [0.4, 0.4, 4.4],             // flange-width, length
  'lead-plant-reactor-building': [28, 24, 15.6],      // length, width, height over the ground
  'lead-plant-turbine-hall': [108, 36, 20],           // length, width, height over the ground
  'lead-pool-vessel': [6.4, 6.4, 10.1],               // guard-diameter, height from its lowest point to the top of the drives
  'lead-relief-system': [3.2, 2, 3.7],                // reckoned: the tank (tank-inside, tank-height) with its filter beside it; the pipes to it are left out
  'lead-shutdown-rods': [0.7, 0.3, 9.5],              // both rods side by side: drive-pitch and drive-width, length
  'live-steam-feedwater-heater': [10.2, 1.1, 1.8],    // length, shell-diameter, height to the top of the shell
  'spiral-tube-steam-generator': [1.2, 1.2, 5.5],     // flange-diameter, length
  'vessel-air-cooling': [18.3, 14.3, 40.8],           // reckoned: the stack's top (28 m) over the pit's floor (12.8 m under the ground), the ducts as its drawing lays them
}
/** The shared component whose body a sort of part is, where one describes all its parts: the card of such a part opens it in 3D. */
const bodyOf = (part: Part): { readonly '3d'?: { readonly body: string; readonly size: readonly [number, number, number] } } => {
  const described = new Set(graph.components.filter(one => sortOf(one) === sortOf(part)).map(one => sharedComponentOf(String(one.id))))
  const [body] = [...described]
  if (described.size !== 1 || body === undefined) return {}
  const size = SIZES[body]
  if (size === undefined) throw new Error(`${body} is the body of ${part.id}, and this tool has no size of it`)
  return { '3d': { body, size } }
}

/** The mode of the unit and its safety functions are read first, so their panel opens by itself for whoever sees the unit. It hangs on
 *  the reactor protection among the parts: the list of trips has the panel of every list of alarms already. Every other part that a
 *  person works has the panel of its controls, on its card. */
const panelOf = (part: Part): { readonly panel?: Visual } => (String(part.id) === 'PROT' ? { panel: { code: 'lead-safety', opens: 'by itself' } }
  : graph.components.some(one => sortOf(one) === sortOf(part) && controlsAt(String(one.id)).length > 0) ? { panel: { code: 'lead-part' } } : {})
/** What that panel offers the card does not offer a second time, as a form with the bare name of the action. */
const formsOf = (part: Part): Named<Data> => {
  const actions = Object.keys(actionsOf(part))
  return panelOf(part).panel?.code !== 'lead-part' || actions.length === 0 ? {} : { fits: Object.fromEntries(actions.map(action => [action, []])) }
}

/** The parts whose readings a rule judges. */
const partsIn = (condition: Condition): readonly string[] => {
  const paths: string[] = []
  JSON.stringify(condition, (name, x) => { if (name === 'path' && typeof x === 'string') paths.push(x); return x })
  return [...new Set(paths.map(path => path.slice(0, path.indexOf('.'))))]
}
const byId = new Map(graph.components.map(part => [String(part.id), part]))
/** The part of an alarm or a trip whose rule judges several: the one to look at first when it stands, and why that one. A view marks it. */
export const LOOK_FIRST: { readonly [rule: string]: { readonly part: string; readonly because: string } } = {
  'trip-pumps': { part: 'CORE', because: 'It is any two of the eight pumps. The core has the lead flow they give together, and the speed asked of all of them.' },
  'trip-feedwater': { part: 'FP', because: 'No water flows: the feed pumps show whether one runs and what is asked of them.' },
  'trip-vacuum': { part: 'COND', because: 'The pressure in the condenser is what is too high. The rest says only that the reactor was on.' },
  'alarm-bank-a': { part: 'RODS', because: 'The bank that is not in is one of the shutdown rods. The rest says only that the reactor has tripped.' },
  'alarm-bank-b': { part: 'RODS', because: 'As for the other bank.' },
  'alarm-lead-action': { part: 'COLD', because: 'It is the coldest lead anywhere, which the cold pool tells, or a cold tube, which has an alarm of its own at its pair.' },
  'alarm-heating-the-air': { part: 'DMP', because: 'The alarm asks for the dampers to be shut: they stand open while the heaters work.' },
  'alarm-no-feedwater': { part: 'FWH', because: 'No feedwater flows through the header, and it counts the valves that are held shut.' },
  'alarm-little-heat': { part: 'COLD', because: 'The lead in the cold pool is what is too hot: by it one sees that too little heat was taken.' },
  'alarm-battery-a': { part: 'BATA', because: 'The battery is what is low. That its bus has no power has an alarm of its own.' },
  'alarm-battery-b': { part: 'BATB', because: 'As for the other battery.' },
  'alarm-battery-empty-a': { part: 'BATA', because: 'The battery is what is empty.' },
  'alarm-battery-empty-b': { part: 'BATB', because: 'As for the other battery.' },
}
const aboutOf = (rule: Rule): Part => {
  const id = String(rule.id), judged = partsIn(rule.condition), first = LOOK_FIRST[id]?.part
  if ((judged.length === 1) !== (first === undefined)) throw new Error(`${id} judges ${judged.join(', ')}, and the table of what to look at first ${first === undefined ? 'has no part for it' : 'has a part for it that it does not need'}`)
  const part = byId.get(first ?? judged[0]!)
  if (part === undefined) throw new Error(`${id} is to be about ${first ?? judged[0]}, and the plant has no such part`)
  return part
}

/** The parts that pipes and cables lead to from each, and those they come from, by their names in the plant. */
const joined = (part: Part, leaves: boolean): readonly string[] => [...new Set(graph.links.flatMap(link => {
  const [from, to] = [link.fromComponentIndex, link.toComponentIndex].map(index => graph.components[index]!)
  return (leaves ? from : to)!.id === part.id ? [nameOf((leaves ? to : from)!)] : []
}))]
const joinedTo = (part: Part): { readonly feeds?: readonly string[]; readonly 'fed by'?: readonly string[] } => {
  const feeds = joined(part, true), fedBy = joined(part, false)
  return { ...(feeds.length === 0 ? {} : { feeds }), ...(fedBy.length === 0 ? {} : { 'fed by': fedBy }) }
}
const alarmOf = (rule: Rule): Use => {
  const tells = rule.effects.flatMap(effect => (effect.type === 'writeSignal' ? [] : [effect]))[0]!, system = plant.automation.annunciatorSystems.find(one => one.id === tells.annunciator?.system)
  return { of: isTrip(rule) ? TRIP : ALARM, parameters: {
    alarm: String(rule.id), label: tells.title, priority: isTrip(rule) ? 'alarm' : tells.annunciator?.priority === 'high' ? 'warning' : 'caution',
    ...(system === undefined ? {} : { 'part of': system.label }), about: `../plant/${nameOf(aboutOf(rule))}`,
  } }
}
const listOf = (trips: boolean): Named<Use> => Object.fromEntries(alarmRules(plant).filter(rule => isTrip(rule) === trips).map(rule => [String(rule.id), alarmOf(rule)]))

/** The unit's leading readings, at power, shut down, in a start and once the lead is hot: what its log writes down. */
const leading = [...new Set([...lfrLeadPaths, ...lfrShutdownLeadPaths, ...lfrStartLeadPaths.counting, ...lfrStartLeadPaths.warming, ...lfrHotLeadPaths])].map(path => {
  const part = byId.get(path.slice(0, path.indexOf('.')))!
  return `plant/${nameOf(part)}.${words.get(part.kind)!.get(localOf(path))!.name}`
})
/** Every other reading that a display draws as a line, from the displays as they are written. The unit's second log keeps them for as long
 *  as a display looks back (views/display/readings.ts, WINDOW): so a line begins before the display was opened, and few lines are held. */
const DISPLAYS = join(import.meta.dir, '../definitions/lead-plant/displays')
const drawnAsLines = (): readonly string[] => [...new Set(readdirSync(DISPLAYS).sort().flatMap(file => valuesOf(JSON.parse(readFileSync(join(DISPLAYS, file), 'utf8')) as Definition).rows
  .flatMap(row => (row.traced === true ? [`plant/${row.variable ?? row.ref}`] : []))))].filter(one => !leading.includes(one))
const fileOf = (file: string) => ({ file, checksum: `sha256:${createHash('sha256').update(readFileSync(join(import.meta.dir, '../..', file))).digest('hex')}` })
const events: readonly LfrEvent[] = lfrEvents
const data = (means: string): Spec => ({ means, sort: 'data' })
const text = (means: string): Spec => ({ means, sort: 'text' })
const yes = (means: string): Spec => ({ means, sort: 'true or false' })

export const definitions: readonly Definition[] = [
  {
    form, name: PART, means: 'A part of the lead-cooled plant, whatever its sort. The engine of a unit moves all that are of it.',
    parameters: {
      part: { means: 'Which part it is, by its name in the plant\'s own model.', sort: 'text' },
      label: { means: 'What it is called where it is shown.', sort: 'text' },
      feeds: { means: 'The parts it gives lead, water, steam, gas, air or electric power to, by a pipe or a cable that leads there from it. None: no pipe or cable leads on from it. The pipes of a single steam generator are told by its pair.', sort: ['name'], is: [] },
      'fed by': { means: 'The parts that feed it: each of them names it under "feeds".', sort: ['name'], is: [] },
    },
  },
  ...[...sorts].map(([name, part]): Definition => ({
    form, name, of: PART, means: `A part of the lead-cooled plant: ${kebab(String(part.kind).replace(/^lfr/, '')).replaceAll('-', ' ')}. Its readings are told as its meters show them.`,
    ...some('variables', variablesOf(part)), ...some('actions', actionsOf(part)), visuals: { text: (off => ({ shows: { label: 'label', ...shownOf(part), ...off.shows }, ...(off.off === undefined ? {} : { off: off.off }), ...formsOf(part) }))(offOf(name, part)), ...bodyOf(part), ...panelOf(part) },
  })),
  {
    form, name: 'lead-plant/plant',
    means: 'The plant of one lead-cooled unit with its parts, each a component of its own: the core, the pools of lead, eight steam generators and lead pumps, the turbine, the air cooling of the vessel. Its engine computes all of them together. Fictional: for understanding and planning, not for operating a plant.',
    contains: Object.fromEntries(graph.components.map((part): [string, Use] => [nameOf(part), { of: sortOf(part), parameters: { part: String(part.id), label: part.label, ...joinedTo(part) } }])),
    // The page between hot and frozen: how many hours the lead has to each limit, and the log sheet of every hour since the shutdown.
    visuals: { panel: { code: 'lead-between' } },
  },
  {
    form, name: ALARM, of: BASE_ALARM, means: 'One alarm of a lead-cooled unit. It goes when what raised it is gone, and needs no reset. Its words say what is wrong and what to do. Under "follows from" it names the alarm or trip that stands and that it follows from, the first of them where one follows from another.',
    parameters: {
      alarm: { means: 'Which alarm it is, by its name in the plant\'s own rules.', sort: 'text' },
      'part of': { means: 'The part of the plant it belongs to, as the alarm list groups them.', sort: 'text' },
    },
  },
  {
    form, name: TRIP, of: ALARM, means: 'One trip of a lead-cooled unit: what its protection does by itself, and why. All trips are reset together, by the list they stand in. Under "came first" it says whether it is the first of the trips that stand: the cause of the trip.',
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
    actions: Object.fromEntries(events.map(({ id, label, what, loses }) => [id, { label, means: sentence(what), ...(loses === undefined ? {} : { loses }) }])),
    // It has no place on a map: its panel opens by itself for whoever sees it.
    visuals: { panel: { code: 'lead-events', opens: 'by itself' } },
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
      mode: text('The mode the unit is in: a start, at power, or shut down with how its lead stands. Not set: none that the plant knows.'),
      'safety functions': data('What must hold whatever happened, as the plant judges it now: a list of label, status and meaning, the plant\'s own sentence for that status. The status is green, yellow, orange or red, from good to worst; unknown where it cannot be judged from what is read; and not-monitored where it is not judged now.'),
      tripped: yes('Whether a trip stands.'),
      'tripped by': text('The trip that came first, of those that stand. Not set: none stands.'),
      'stood at trip': text('Which alarms stood when the trip came. Not set: no trip stands.'),
      'shut down': yes('Whether the reactor is shut down.'),
      'starting up': yes('Whether a start goes on.'),
      leading: data('The few readings that say most of the unit as it stands now, others at power, shut down and in a start: a list of label and value, the value in words with its unit.'),
      'steam generators': text('Which of the eight are in service, which are isolated, and what an alarm has found wrong with one.'),
      lead: text('The coldest lead and where it is, and whether the lead gains or loses heat now.'),
      outlets: text('What the two thermometers at the core outlet read, and which the rods go by. Not set while the reactor is shut down.'),
      inlets: text('What the thermometers before the core read, and which is in use. Not set while the reactor is shut down.'),
      first: text('What to look at first. Not set: nothing asks for a look.'),
      asks: data('What the alarms that stand say and ask for, the urgent ones first: a list of title, text, whether it is urgent, and the part it is at. Not set: none asks.'),
      facts: data('How the unit stands, fact by fact, after a trip and in a start: a list of text and whether it is good. Not set at power.'),
      procedure: text('The procedure that fits the unit as it stands now, by its number and title. One that is under way and leads on to it is ended first. Not set: none does.'),
      sheet: data('The log sheet: a list with a line for every hour since the reactor was shut down, the latest last, with the second of the session it was begun at (time), the coldest and the hottest lead since then in degrees Celsius, the dampers in percent, and the heat of decay, to the water, to the air and of the heaters in kilowatts. Not set at power.'),
      ordered: { means: 'What was ordered since time last passed; the plant takes it in when time next passes. Only its engine reads it.', sort: 'data', for: ['engine'] },
      carried: { means: 'All that the plant holds, written when the unit is kept or rests, and gone when time passes again. Only its engine reads it.', sort: 'data', for: ['engine'] },
      chance: { means: 'Drawn once when the unit first begins: by it a leak finds its steam generator, another in every session. Only its engine reads it.', sort: 'text', for: ['engine'] },
    },
    visuals: {
      map: { symbol: 'atom', colour: '#5b6770', shows: { label: 'label' } },
      text: { shows: { label: 'label', state: 'state', 'tripped by': 'tripped by', first: 'first', 'steam generators': 'steam generators', lead: 'lead', 'procedure that fits': 'procedure', off: 'shut down' }, off: { when: [true], says: 'Shut down' } },
      panel: { code: 'lead-controls' },
    },
    contains: {
      plant: { of: 'lead-plant/plant' }, protection: { of: PROTECTION }, alarms: { of: LIST }, procedures: { of: 'lead-plant/procedures' }, displays: { of: 'lead-plant/displays' },
      log: { of: 'tools/log', parameters: { of: [...leading, 'protection.standing', 'alarms.standing', 'alarms.not acknowledged'], every: 5 } },
      curves: { of: 'tools/log', parameters: { of: [...drawnAsLines()], every: 5, back: WINDOW } },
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
