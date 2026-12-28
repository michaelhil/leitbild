// One display of a session by itself, as an address says it: the session, the display's component, and a role that is taken to see it.
// No page in it. It looks and requests nothing but the role.
import { type Definition, scenarioOf } from '@leitbild/scenario'
import { type Client, type Held, type Watch, asSentence } from '@leitbild/view'
import { shownBy } from './readings.ts'

export type Address = { readonly session: string | undefined; readonly component: string | undefined; readonly role: string | undefined }
/** `why`: it is not shown, in one sentence. `old`: the way to the server is lost, and what is shown is what was last told. */
export type OneDisplay = { readonly why: string } | { readonly held: Held; readonly definition: Definition; readonly all: ReadonlyMap<string, Held>; readonly time: number; readonly old: boolean }

/** Tells what to show, now and each time it is otherwise, until it is closed. */
export const openDisplay = (client: Client, { session, component, role }: Address, told: (now: OneDisplay) => void): { close(): void } => {
  const watches: Watch[] = []
  let closed = false, definition: Definition | undefined
  const close = (): void => { closed = true; for (const each of watches) each.close() }
  const ends = (why: string): void => { if (closed) return; close(); told({ why: asSentence(why) }) }
  const tell = (): void => {
    if (closed || definition === undefined) return
    const over = watches.find(({ is }) => is === 'over'), all = new Map(watches.flatMap(({ components }) => [...components])), held = all.get(component ?? '')
    if (over !== undefined || held === undefined) return ends(over?.why ?? 'The display is not there any more')
    told({ held, definition, all, time: Math.max(...watches.map(({ time }) => time)), old: watches.some(({ is }) => is === 'broken') })
  }
  const begin = async (): Promise<void> => {
    if (session === undefined || component === undefined || role === undefined) return ends('The address of a display says a session, a component and a role')
    const its = client.session(session), took = await its.request(undefined, role, 'take')
    if (!took.done) return ends(took.why)
    /** Looks at one component, or says why the role may not. */
    const watch = async (name: string): Promise<string | undefined> => {
      const one = await its.watch(role, tell, name)
      if ('done' in one) return one.why
      if (closed || one.is === 'over') { one.close(); return one.why ?? 'It was closed' }
      watches.push(one)
      return undefined
    }
    const unseen = await watch(component)
    if (unseen !== undefined) return ends(unseen)
    const held = watches[0]!.components.get(component), of = held?.of === undefined ? undefined : await client.definition(held.of)
    if (held === undefined || of?.visuals?.display === undefined) return ends(`${component} is no display`)
    // The name of what a role does not see is not told to it (48).
    const blind = `The role ${role} sees the display ${component} and not what it shows`, shown = shownBy(held)
    if (held.parameters?.shown === undefined || held.parameters.shown === null || shown === component) return ends(blind)
    // What is around what it shows holds the alarms about its parts. A role that does not see that far sees the parts, and no alarm.
    if (await watch(scenarioOf(shown) ?? '/') !== undefined && await watch(shown) !== undefined) return ends(blind)
    definition = of
    tell()
  }
  void begin()
  return { close }
}
