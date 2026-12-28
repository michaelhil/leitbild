// What the plant's own model works out and no part of it has: what goes through a pipe, whether a cable is live, how its safety functions
// stand, its operating mode. Each is a component of the plant beside its parts. Nothing is computed here: it is read of the plant.
import type { Data, Named, Spec } from '@leitbild/scenario'
import type { CompiledPlantGraph, CompiledProcessLink, VariablePath } from '../../plugins/process-plant/graph/index.ts'
import { safetyFunctionReading } from '../../plugins/process-plant/observation/safety-function-reading.ts'
import type { CompiledProcessPlant } from '../../plugins/process-plant/plant-compiler.ts'
import type { ProcessPlantRuntimeInstance } from '../../plugins/process-plant/runtime-instance.ts'
import { processPlantOperatingMode } from '../../plugins/process-plant/runtime/index.ts'
import { evaluateSafetyFunctions } from '../../plugins/process-plant/safety-functions.ts'
import { processPlantStatusReading } from '../../plugins/process-plant/status-signals.ts'
import { kebab, localOf, type Word, wordOf } from './words.ts'

/** What each of them is of, and what each sort of them is. */
export const READ_OUT = 'plant/read-out', PIPE = 'plant/pipe', CABLE = 'plant/cable', FUNCTION = 'plant/safety-function', LOGIC = 'plant/logic'

const loops = ['a', 'b', 'c', 'd'], trains = ['a', 'b']
const motors = {
  a: ['auxFeedwaterValveA', 'auxFeedwaterValveC', 'steamGeneratorReliefValveA', 'steamGeneratorReliefValveC', 'auxFeedwaterTurbineSteamValveC'],
  b: ['auxFeedwaterValveB', 'auxFeedwaterValveD', 'steamGeneratorReliefValveB', 'steamGeneratorReliefValveD', 'auxFeedwaterTurbineSteamValveB'],
}
/** The lines that are components, by their names in the plant's model: those of which no part they join tells what goes through them. Of the
 *  others a part does (views/display/tools/bind.ts finds which), and two would say the same. */
const LINES: readonly string[] = [
  'pressurizer-surge-line', ...loops.flatMap(loop => [`rcs-hot-leg-${loop}`, `rcs-cold-leg-${loop}`, `rcp-${loop}-to-core`, `safety-injection-header-to-cold-leg-${loop}`]),
  'pressurizer-relief-to-tank', 'pressurizer-safety-valves-to-tank', 'pressurizer-relief-header-to-tank',
  ...trains.flatMap(train => [`feedwater-tank-to-main-feedwater-pump-${train}`, `main-feedwater-pump-${train}-to-header`, `condenser-to-condensate-pump-${train}`, `condensate-pump-${train}-to-feedwater-tank`]),
  'turbine-exhaust-to-condenser', 'condenser-to-cooling-water-discharge', 'turbine-afw-pump-turbine-exhaust-to-atmosphere', 'boric-acid-tank-to-injection-valve', 'boric-acid-injection-to-charging-pump',
  ...trains.flatMap(train => [`battery-${train}-to-inverter-${train}`, `inverter-${train}-to-discretionary-load-${train}`, `inverter-${train}-to-controls-load-${train}`]),
  ...['a', 'c'].map(channel => `inverter-a-to-delta-t-channel-${channel}`), ...['b', 'd'].map(channel => `inverter-b-to-delta-t-channel-${channel}`),
  ...Object.entries(motors).flatMap(([train, all]) => all.map(motor => `inverter-${train}-to-${motor}-motor`)),
]
/** The variables of a pipe and of a cable, by their names in the plant's model. */
const LINE_WORDS: { readonly [local: string]: { readonly name: string; readonly means: string } } = {
  flowKgPerS: { name: 'flow', means: 'What goes through it.' }, temperatureC: { name: 'temperature', means: 'Temperature of what goes through it.' },
  pressureMPa: { name: 'pressure', means: 'Pressure in it.' }, pressureDropMPa: { name: 'pressure-drop', means: 'Pressure lost along it.' },
  soluteConcentrationPpm: { name: 'boron-concentration', means: 'Boron in what goes through it' }, energized: { name: 'energized', means: 'Whether it is live.' },
}
export type Line = { readonly id: string; readonly of: string; readonly label: string; readonly joins: readonly [string, string]; readonly words: readonly (readonly [path: string, word: Word])[] }
const lineOf = (graph: CompiledPlantGraph, link: CompiledProcessLink): Line => {
  const ends = [link.fromComponentIndex, link.toComponentIndex].map(at => graph.components[at]!)
  return {
    id: String(link.id), of: link.kind === 'electricalPower' ? CABLE : PIPE, label: ends.map(end => end.label).join(' to '), joins: [kebab(String(ends[0]!.id)), kebab(String(ends[1]!.id))],
    // A leak that was put in is none of them: nobody at the plant reads it, only what follows from it.
    words: link.variables.filter(said => said.actuation !== 'faultInjection' && said.faultTruth !== true).map(said => {
      const word = LINE_WORDS[localOf(said.path)]
      if (word === undefined) throw new Error(`no word is given to what ${link.id} tells as ${localOf(said.path)}`)
      return [String(said.path), wordOf(said, word.name)] as const
    }),
  }
}
export const linesOf = (graph: CompiledPlantGraph): readonly Line[] => LINES.flatMap(id => { const link = graph.links.find(one => String(one.id) === id); return link === undefined ? [] : [lineOf(graph, link)] })

const STATUS = ['green', 'yellow', 'orange', 'red', 'unknown', 'not-monitored']
/** The variables of each sort. Of a pipe the plant's model does not work out all of them: it tells those it has. */
export const variablesOfReadOuts = (graph: CompiledPlantGraph): { readonly [definition: string]: { readonly means: string; readonly variables: Named<Spec> } } => {
  const lines = linesOf(graph), ofLines = (of: string): Named<Spec> => Object.fromEntries(Object.entries(LINE_WORDS).flatMap(([local, { name, means }]) => {
    const word = lines.filter(line => line.of === of).flatMap(line => line.words).find(([path]) => localOf(path) === local)?.[1]
    return word === undefined ? [] : [[name, { means: word.inWords === undefined ? means : `${means}, in ${word.inWords}.`, sort: word.said.unit === 'boolean' ? 'true or false' as const : 'number' as const, ...(word.unit === undefined ? {} : { unit: word.unit }) }]]
  }))
  return {
    [PIPE]: { means: 'A pipe of the plant, from one part to another. Only those have a component of which no part tells what goes through them.', variables: ofLines(PIPE) },
    [CABLE]: { means: 'A cable of the plant, from one part to another. Only those have a component of which no part tells whether they are live.', variables: ofLines(CABLE) },
    [FUNCTION]: { means: 'One of the safety functions of a unit, as the plant judges it from its own numbers.', variables: {
      status: { means: 'How it stands: green is met, red is the worst; unknown is not to be judged from what is read, and not-monitored is not judged now.', sort: 'text', 'one of': STATUS },
      meaning: { means: 'What its status means, or why it is not judged now.', sort: 'text' },
      procedure: { means: 'The procedure its status sends to. Not set: none.', sort: 'text' },
      why: { means: 'What was asked and read on the way to its status.', sort: 'text' },
      'checks-met': { means: 'How many of its further checks are met, of those that apply now. Not set: none applies.', sort: 'number', unit: 'count' },
      'checks-not-met': { means: 'The further checks that apply now and are not met.', sort: ['text'] },
    } },
    [LOGIC]: { means: 'What the plant\'s own logic says of the unit as a whole.', variables: {
      'operating-mode': { means: 'The operating mode the unit is in. Not set: none that the plant knows.', sort: 'text' },
      'safety-injection-actuated': { means: 'Whether safety injection was actuated and not reset, whatever runs of it.', sort: 'true or false' },
    } },
  }
}

export type ReadOut = { readonly id: string; readonly of: string; readonly name: string; readonly label: string; readonly joins?: readonly string[] }
export const nameOfFunction = (id: string): string => `safety-function-${id}`
/** Every one that a plant has: its name in the plant's model, and the name of its component. */
export const readOutsOf = ({ graph, automation }: CompiledProcessPlant): readonly ReadOut[] => [
  ...linesOf(graph).map(({ id, of, label, joins }) => ({ id, of, name: kebab(id), label, joins })),
  ...automation.safetyFunctions.map(({ id, label }) => ({ id: nameOfFunction(id), of: FUNCTION, name: nameOfFunction(id), label })),
  { id: 'logic', of: LOGIC, name: 'logic', label: 'Plant logic' },
]

/** What they tell now, by their names in the plant's model. What is not set is told as not set. */
export const readOutsNow = (unit: ProcessPlantRuntimeInstance) => {
  const { plant, runtime } = unit, lines = linesOf(plant.graph)
  return (): ReadonlyMap<string, Named<Data>> => new Map<string, Named<Data>>([
    ...lines.map(({ id, words }) => [id, Object.fromEntries(words.map(([path, word]) => [word.name, word.tell(runtime.readVariable(path as VariablePath))]))] as const),
    ...evaluateSafetyFunctions(plant, runtime).map(judged => {
      const { status, meaning, procedure = null, checks } = judged
      return [nameOfFunction(judged.id), {
        status, meaning, procedure, why: safetyFunctionReading(judged).why ?? null,
        'checks-met': checks.length === 0 ? null : checks.filter(({ met }) => met === 'yes').length, 'checks-not-met': checks.filter(({ met }) => met !== 'yes').map(({ label }) => label),
      }] as const
    }),
    ['logic', {
      'operating-mode': processPlantOperatingMode({ system: plant, runtime, modes: plant.automation.operatingModes })?.label ?? null,
      'safety-injection-actuated': processPlantStatusReading(unit, 'SI-ACTUATED')!.read().variable.value,
    }],
  ])
}
