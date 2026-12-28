// An engine that stands leaves its components as they were (37), and a number that stands looks like one that lives. So whatever shows
// them says since when: which engine that is, as the look that stays open tells it. Pure.
//
// It is what `faults` of a look says in words. The same look tells it of the engine itself with the time as a number, so it is read there.
// A role that does not see the engine's component is told neither, and nothing can be said to it.
import { scenarioOf } from '@leitbild/scenario'
import type { PanelGiven } from './panel.ts'

type Held = PanelGiven['held']
export type Stands = { readonly engine: string; readonly time: number; readonly why: string }

/** The component whose engine moves this one: itself, or the one it says. What a role shows is of the component it is in, as a cab is in
 *  its train: for a role it is looked for outwards. */
const engineOf = (held: Held | undefined, all: ReadonlyMap<string, Held>): Held | undefined => {
  if (held === undefined || held.engine) return held
  if (typeof held['moved by'] === 'string') return all.get(held['moved by'])
  const around = held.role === undefined ? undefined : scenarioOf(held.name)
  for (let name = around; name !== undefined && name !== '/'; name = scenarioOf(name)) {
    const its = all.get(name)
    if (its?.engine) return its
    if (typeof its?.['moved by'] === 'string') return all.get(its['moved by'])
  }
  return undefined
}
/** The engines that stand of those that move these components, each once. */
export const standsOf = (names: readonly string[], all: ReadonlyMap<string, Held>): readonly Stands[] => {
  const found = new Map<string, Stands>()
  for (const name of names) {
    const its = engineOf(all.get(name), all), stands = its?.engine?.stands
    if (its !== undefined && stands) found.set(its.name, { engine: its.name, time: stands.time, why: stands.why })
  }
  return [...found.values()]
}
