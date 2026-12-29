// How the map opens from a role. A desk may see less than itself: then no look tells what it says of this, and it is read from the scenario's
// definition, which every agent may read.
import type { Definition, Use } from '@leitbild/scenario'
import { type Client, type Held, mineIn } from '@leitbild/view'
import type { LonLat } from '../visuals.ts'
import { opensAround, opensFrom } from './shown.ts'

/** A role as a scenario says it. Undefined: it is not written there, as one that came later is not. */
const writtenIn = (scenario: Definition | undefined, role: string): Held | undefined => {
  let use: Pick<Use, 'contains'> | null | undefined = scenario, its: Use | undefined
  for (const name of role.slice(1).split('/')) use = its = use?.contains?.[name] ?? undefined
  return its === undefined ? undefined : { name: role, contains: [], ...(its.of === undefined ? {} : { of: its.of }), ...(its.parameters === undefined ? {} : { parameters: its.parameters }) }
}
/** `components`: what the role sees. Undefined: nothing says how, and the view decides. */
export const opensAs = async (client: Pick<Client, 'definition' | 'mine'>, session: string, role: string, components: ReadonlyMap<string, Held>): Promise<(LonLat & { readonly up?: number }) | undefined> => {
  const written = async (): Promise<Held | undefined> => {
    const scenario = mineIn(await client.mine()).sessions.find(({ name }) => name === session)?.scenario
    return scenario === undefined ? undefined : writtenIn(await client.definition(scenario), role)
  }
  const held = components.get(role) ?? await written(), definition = held?.of === undefined ? undefined : await client.definition(held.of)
  return (held === undefined ? undefined : opensFrom(held, definition)) ?? opensAround(role, components)
}
