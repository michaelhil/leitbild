// The AIs that a person has asked into the roles of a session. They are asked at an address of their own, outside of the session;
// where nobody answers there, the page has no such part.
import type { Refused } from '@leitbild/scenario'

/** One AI, as it is told to the person it comes for. `not running`: the program that ran it ended, and it still has its role; that is
 *  told to everybody in the session. */
export type AskedIn = { readonly name: string; readonly session: string; readonly role: string; readonly is: 'listening' | 'thinking' | 'dozing' | 'not running' | 'out'; readonly why?: string }
/** The name to ask an AI in with again: its full name holds that of its person after it (84). Undefined: it comes for another person. */
export const askedAs = (name: string, me: string | undefined): string | undefined => {
  const its = me === undefined ? undefined : ` for ${me.replace(/^person /, '')}`
  return its !== undefined && name.endsWith(its) ? name.slice(0, -its.length) : undefined
}
/** The roles an AI may be asked into: not one that the AIs told here fill by themselves, nor one an AI was refused a moment ago. The list of
 *  the roles does not say of a role for AIs alone whether it has room: a person may not take it either way. */
export const withRoom = (roles: readonly { readonly name: string; readonly most: number | undefined }[], there: readonly AskedIn[], refused: ReadonlySet<string>): readonly string[] =>
  roles.flatMap(({ name, most = Infinity }) => (refused.has(name) || there.filter(one => one.role === name && one.is !== 'out').length >= most ? [] : [name]))
export type AIs = {
  /** Those of this person in a session, and those of others that do not run and still have a role; undefined: nobody answers. */
  in(session: string): Promise<readonly AskedIn[] | undefined>
  askIn(asked: { readonly session: string; readonly role: string; readonly name: string; readonly task?: string }): Promise<{ readonly done: true } | Refused>
  sendOut(session: string, name: string): Promise<{ readonly done: true } | Refused>
}
export const aisAt = (address: string, ask: (address: string, how?: RequestInit) => Promise<Response> = fetch): AIs => {
  const send = async (method: string, sent: object): Promise<{ readonly done: true } | Refused> => {
    const said = await ask(address, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(sent) }).then(back => back.json(), () => undefined).catch(() => undefined) as { readonly done?: boolean } | undefined
    return typeof said?.done === 'boolean' ? said as { readonly done: true } | Refused : { done: false, because: 'server', why: 'Nobody answers who asks AIs in.', instead: 'Look which AIs are there, then ask again.' }
  }
  return {
    in: async session => {
      const back = await ask(address).catch(() => undefined), said = back?.ok === true ? await back.json().catch(() => undefined) as { readonly ais?: unknown } | undefined : undefined
      return Array.isArray(said?.ais) ? (said.ais as readonly AskedIn[]).filter(each => each.session === session) : undefined
    },
    askIn: asked => send('POST', asked),
    sendOut: (session, name) => send('DELETE', { session, name }),
  }
}
