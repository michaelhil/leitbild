// What a display reads now: the variables its drawing names, taken from what the roles see. Pure, and with no drawing code in it, so the
// page of the session loads none.
// MODEL: a display names what it shows in a parameter, and is connected with nothing: a role that sees the display and not the plant is told
// nothing of the plant. A display for such a role would need a link for each variable it draws; this one has well over thirty.
import { type Data, fullName, scenarioOf } from '@leitbild/scenario'
import type { VignetteSection } from '../../features/displays/compose/model.ts'
import type { Observation } from '../../core/observation/model.ts'
import type { Held } from '../held.ts'

type Section = Extract<VignetteSection, { kind: 'topology' }>
/** What the property `drawing` of a display holds: what today's drawing code draws, with each `ref` as component.variable. */
export type Drawn = Pick<Section, 'rows' | 'layout' | 'nodes' | 'edges'>
type Binding = Drawn['nodes'][number]['bindings'][number]

/** Every variable a drawing reads, once, with the unit and quantity it is drawn in. */
export const bindingsOf = (drawn: Drawn): readonly Pick<Binding, 'ref' | 'unit' | 'quantity'>[] => {
  const all = [...drawn.nodes, ...drawn.edges].flatMap(one => [...one.bindings, ...('stop' in one ? one.stop?.far.flatMap(far => far.bindings) ?? [] : [])])
  const flags = all.flatMap(({ while: flag }) => (flag === undefined ? [] : [{ ref: flag, unit: '', quantity: 'state' as const }]))
  return [...new Map([...flags, ...all].map(one => [one.ref, one])).values()]
}
/** The component a display shows, by its full name. */
export const shownBy = (display: Held): string => fullName(scenarioOf(display.name) ?? '/', String(display.parameters?.shown ?? '')) ?? display.name

/** The scale of units says kelvin; a drawing for people says degrees Celsius. */
const drawnAs = (x: Data, { unit, quantity }: Pick<Binding, 'unit' | 'quantity'>): Observation['value'] =>
  typeof x === 'number' ? (unit === 'degC' && quantity === 'temperature' ? x - 273.15 : x) : typeof x === 'boolean' || typeof x === 'string' ? x : null

const PRIORITIES = ['notice', 'caution', 'warning', 'alarm', 'emergency'] as const
/** The highest priority of the alarms that stand, by the full name of the component each is about. */
const alarmed = (all: ReadonlyMap<string, Held>): ReadonlyMap<string, Observation['priority']> => {
  const worst = new Map<string, Observation['priority']>()
  for (const held of all.values()) {
    const about = held.parameters?.about, priority = PRIORITIES.find(one => one === held.parameters?.priority)
    if (held.variables?.standing !== true || typeof about !== 'string' || priority === undefined) continue
    const name = fullName(scenarioOf(held.name) ?? '/', about)
    if (name !== undefined && PRIORITIES.indexOf(priority) > PRIORITIES.indexOf(worst.get(name) as typeof priority)) worst.set(name, priority)
  }
  return worst
}

/** What the drawing reads, as today's drawing code takes it. What no role sees, and what is not set, is told as not known. */
export const readingsOf = (drawn: Drawn, shown: string, all: ReadonlyMap<string, Held>, time: number): readonly Observation[] => {
  const at = new Date(time * 1000).toISOString(), alarms = alarmed(all)
  return bindingsOf(drawn).map(binding => {
    const dot = binding.ref.lastIndexOf('.'), name = `${shown}/${binding.ref.slice(0, dot)}`, value = drawnAs(all.get(name)?.variables?.[binding.ref.slice(dot + 1)] ?? null, binding)
    return { ref: binding.ref, at, clock: 'simulation', value, quality: value === null ? 'bad' : 'good', priority: alarms.get(name) ?? 'none' }
  })
}
