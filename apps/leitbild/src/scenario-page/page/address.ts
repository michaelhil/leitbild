// The address of the page says all it shows, so it can be sent to another person: a scenario to start, or a session with a role and a view.

import { isPart, readComponentName, readDefinitionName } from '@leitbild/scenario'

export type Address = {
  readonly guide?: true
  readonly scenario?: string
  readonly session?: string
  /** The full name of a role: whoever opens the address takes it. */
  readonly role?: string
  /** The folder of a view. */
  readonly view?: string
}
const isDefinition = (name: string): boolean => readDefinitionName(name) !== undefined
const isRole = (name: string): boolean => {
  const read = readComponentName(name)
  return read?.full === true && read.parts.length > 0 && read.variable === undefined
}

/** What an address says; a name in it that is none is left out. */
export const readAddress = (search: string): Address => {
  const said = new URLSearchParams(search), read = (name: string, is: (text: string) => boolean): string | undefined => {
    const text = said.get(name)
    return text !== null && is(text) ? text : undefined
  }
  const scenario = read('scenario', isDefinition), session = read('session', isPart), role = read('role', isRole), view = read('view', isPart)
  if (said.has('guide')) return { guide: true }
  return {
    ...(session !== undefined ? { session } : scenario !== undefined ? { scenario } : {}),
    ...(role === undefined ? {} : { role }), ...(view === undefined ? {} : { view }),
  }
}
/** The same as text, with "?" first; of nothing: the page itself. */
export const writeAddress = ({ guide, ...said }: Address): string => {
  if (guide === true) return '?guide'
  const text = Object.entries(said).map(([name, is]) => `${name}=${encodeURIComponent(is).replaceAll('%2F', '/')}`).join('&')
  return text === '' ? './' : `?${text}`
}
/** Where a view shows a session from a role. */
export const viewAddress = (view: string, session: string, role: string): string => `/views/${encodeURIComponent(view)}/${writeAddress({ session, role })}`
