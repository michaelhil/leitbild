// Says what a display of today reads in the variables of the plant's components: which variable, and how it is read where today's display
// reads something worked out beside the plant. What has no variable is counted by name, and the display says nothing in its place.
import type { VignetteValue } from '../../../features/displays/compose/model.ts'
import { linesOf, nameOfFunction } from '../../../engines/plant/read-outs.ts'
import { kebab, localOf, type Word, wordsOf } from '../../../engines/plant/words.ts'
import type { CompiledStateAspect } from '../../../plugins/process-plant/graph/index.ts'
import { equipmentItemLabel } from '../../../plugins/process-plant/equipment/items.ts'
import { NO_FLOW_FRACTION } from '../../../plugins/process-plant/equipment/link-flow.ts'
import { itemStateRoles, safetyFunctionRef, stoppedPaths } from '../../../plugins/process-plant/observation/derived.ts'
import { elementStops } from '../../../plugins/process-plant/observation/leads.ts'
import { followAllowanceMs } from '../../../plugins/process-plant/operations/control-settings.ts'
import type { CompiledProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import type { Drawn, ReadAs, Row, Turns } from '../readings.ts'
import { runsOf, sameAs } from './measured.ts'

type Binding = Drawn['nodes'][number]['bindings'][number]
type Said = { readonly ref: string } & ReadAs
/** The operating mode is told by its words, and today's display knows it by a name for programs. */
const MODE = 'mode'
/** A valve is shut up to 5 % of its way and open from 95 %, as today's drawing says it. */
const SHUT = 0.05, OPEN = 0.95

export const binder = (plant: CompiledProcessPlant) => {
  const { graph } = plant, words = wordsOf(graph), parts = new Map(graph.components.map(part => [String(part.id), part]))
  const said = new Map<string, Said | string>()
  const pathOf = (ref: string): string => ref.slice(ref.indexOf('#') + 1)
  const partWord = (path: string): Word | undefined => { const part = parts.get(path.slice(0, path.indexOf('.'))); return part && words.get(part.kind)?.get(localOf(path)) }
  /** The lines that are components themselves, by the paths of what they tell. */
  const ofOwn = new Map(linesOf(graph).flatMap(line => line.words.map(([path, word]) => [path, { ref: `${kebab(line.id)}.${word.name}`, word }] as const)))
  /** The variable of a part that has what the plant computes under this path: `rcp-a.running`. Undefined: no part has it. */
  const variableOf = (path: string): string | undefined => {
    const word = partWord(path)
    return word === undefined ? undefined : `${kebab(path.slice(0, path.indexOf('.')))}.${word.name}`
  }
  const own = (index: number) => graph.components[index]!.variables.filter(one => variableOf(String(one.path)) !== undefined)

  for (const [path, { ref }] of ofOwn) said.set(path, { ref })
  const ofLines = graph.links.flatMap(link => link.variables.filter(one => !ofOwn.has(String(one.path))).map(one => ({ path: String(one.path), others: [link.fromComponentIndex, link.toComponentIndex].flatMap(own).filter(other => other.unit === one.unit).map(other => String(other.path)) })))
  const runs = runsOf(plant, [...new Set(ofLines.flatMap(({ path, others }) => [path, ...others]))])
  for (const { path, others } of ofLines) {
    const same = sameAs(runs, path, others)
    said.set(path, same === undefined ? `of a line: no part it joins has the same` : { ref: variableOf(same)! })
  }

  const turnsOf = (aspect: CompiledStateAspect, path: string, rated: number): Turns => {
    const unit = graph.signalBindingByPath.get(path as never)?.unit, whole = unit === 'percent' ? 100 : 1
    return unit === 'boolean' ? {} : aspect.aspect === 'position' ? { 'off to': SHUT * whole, 'on from': OPEN * whole } : aspect.state?.reading === 'flow' ? { 'off to': rated * NO_FLOW_FRACTION, 'on from': rated * NO_FLOW_FRACTION } : { 'off to': 0, 'on from': 0 }
  }
  const items = graph.components.flatMap(part => [
    { id: String(part.id), aspects: part.semantics.aspects, part }, ...part.semantics.embedded.map(device => ({ id: `${part.id}.${device.id}`, aspects: device.aspects, part, label: equipmentItemLabel(part, device) })),
  ])
  for (const [id, { role, path, commanded }] of itemStateRoles(plant)) {
    const item = items.find(one => one.id === id), sorts = role === 'running' ? ['running'] : ['position', 'energized']
    const aspects = item?.aspects.filter(one => sorts.includes(one.aspect) && one.state !== undefined) ?? [], aspect = aspects.find(one => one.command !== undefined) ?? aspects[0], ref = aspect && variableOf(String(aspect.state!.path))
    if (aspect === undefined || ref === undefined) { said.set(path, 'its state is measured nowhere: the model of the plant has only what is ordered of it'); continue }
    const rated = Math.max(0, ...item!.part.semantics.ratedOutflow.map(one => one.flowKgPerS)), order = aspect.command && variableOf(String(aspect.command))
    said.set(path, {
      ref, turns: turnsOf(aspect, String(aspect.state!.path), rated),
      ...(commanded && order !== undefined && aspect.travel !== undefined ? { ordered: { ref: order, turns: turnsOf(aspect, String(aspect.command), 0), within: { on: followAllowanceMs(1_000 * aspect.travel.onS) / 1_000, off: followAllowanceMs(1_000 * aspect.travel.offS) / 1_000 } } } : {}),
    })
  }
  for (const part of graph.components) for (const group of part.semantics.insertion?.groups.flat() ?? []) {
    const { min, max } = group.range, isIn = part.semantics.insertion!.insertedAt
    said.set(`${group.path}.inserted`, { ref: variableOf(String(group.path))!, share: isIn === 'min' ? { 'none at': max, 'all at': min } : { 'none at': min, 'all at': max } })
  }
  for (const [id, path] of stoppedPaths(plant)) {
    const stop = elementStops(plant).get(id)!, flag = stop.lead.find(one => graph.signalBindingByPath.get(one)?.quantity === 'boolean' && String(one).startsWith(`${id}.`))
    const lists = stop.when.map(list => list.flatMap(({ path: of, value }) => { const ref = variableOf(String(of)); return ref === undefined ? [] : [{ ref, is: value as boolean }] }))
    said.set(path, flag === undefined || lists.some((list, i) => list.length < stop.when[i]!.length) ? 'what says that it has stopped has no variable' : { ref: variableOf(String(flag))!, turns: {}, 'should be on after': lists })
  }
  for (const { id } of plant.automation.safetyFunctions) { said.set(safetyFunctionRef(id), { ref: `${nameOfFunction(id)}.status`, more: { ref: `${nameOfFunction(id)}.meaning`, 'not beside': ['green'] } }); said.set(`${safetyFunctionRef(id)}.checks`, { ref: `${nameOfFunction(id)}.checks-met` }) }
  said.set(MODE, { ref: 'logic.operating-mode' })

  /** What was looked for and is not there, with why, and in how many displays. */
  const lacking = new Map<string, { readonly why: string; readonly in: Set<string> }>()
  const find = (ref: string, display: string): Said | undefined => {
    const path = pathOf(ref), variable = variableOf(path), has = variable === undefined ? said.get(path) : { ref: variable }
    if (typeof has === 'object') return has
    const why = has ?? 'nothing in the unit has it', all = lacking.get(path) ?? { why, in: new Set<string>() }
    all.in.add(display); lacking.set(path, all)
    return undefined
  }
  return {
    lacking,
    /** The variable that tells what the plant computes under this path, of a part or of a line. */
    variableOf: (path: string): string | undefined => { const own = variableOf(path), of = said.get(path); return own ?? (typeof of === 'object' && of.turns === undefined && of.share === undefined ? of.ref : undefined) },
    /** How what the plant computes under this path is said, where a part or a line of its own tells it. */
    wordOf: (path: string): Word | undefined => partWord(path) ?? ofOwn.get(path)?.word,
    /** The bindings of a part or a line in a drawing. */
    bindings: (display: string, all: readonly Binding[]): readonly Binding[] => all.flatMap(({ series: _series, commanded: _commanded, while: flag, ...binding }) => {
      const found = find(binding.ref, display), on = flag === undefined ? undefined : find(flag, display)
      if (found === undefined || (flag !== undefined && on === undefined)) return []
      return [{ ...binding, ...found, ...(on === undefined ? {} : { while: on.ref }), ...(found.ordered === undefined ? {} : { commanded: true as const }) } as Binding]
    }),
    row: (display: string, value: VignetteValue, traced: boolean): readonly Row[] => {
      const found = find(value.ref, display)
      if (found === undefined) return []
      const truth = value.valueType === 'boolean' && found.turns === undefined, states = value.states?.map(state => (truth ? { ...state, value: state.value === 'true' ? 'on' : state.value === 'false' ? 'off' : state.value } : pathOf(value.ref) === MODE ? { ...state, value: state.label } : state))
      const limits = value.thresholds.map(limit => ({ at: limit.value, says: `${limit.effect} ${limit.direction}` }))
      return [{
        label: value.label.replace(/^Unit · /, ''), quantity: value.quantity, unit: value.unit, ...found, ...(truth ? { turns: {} } : {}),
        ...(states === undefined ? {} : { states }), ...(value.decades === true ? { decades: true as const } : {}), ...(traced ? { traced: true as const } : {}), ...(limits.length === 0 ? {} : { limits }),
      }]
    },
  }
}
