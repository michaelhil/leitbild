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
/** The colours an address says; without them the page is light, and a view goes by the browser. */
export const themeIn = (search: string): 'dark' | 'light' | undefined => { const said = new URLSearchParams(search).get('theme'); return said === 'dark' || said === 'light' ? said : undefined }
/** Those the page has now. They go along to each address of it and of its views. */
const themeHere = (): string | undefined => globalThis.document?.documentElement.dataset.theme

/** The same as text, with "?" first; of nothing: the page itself. */
export const writeAddress = ({ guide, ...said }: Address): string => {
  const theme = themeHere()
  if (guide === true) return theme === undefined ? '?guide' : `?guide&theme=${theme}`
  const text = Object.entries({ ...said, ...(theme === undefined ? {} : { theme }) }).map(([name, is]) => `${name}=${encodeURIComponent(is).replaceAll('%2F', '/')}`).join('&')
  return text === '' ? './' : `?${text}`
}
/** Where the page of another site shows a session from a role. Nothing in it says who comes: that page is let in by itself, as a visitor of
 *  its own. So a role that only one may have, and this person has, is left out: that page then takes the first there is room in. */
export const norwayAddress = (page: string, session: string, role: { readonly name: string; readonly 'at most'?: number | null | undefined }): string =>
  `${page}?session=${encodeURIComponent(session)}${role['at most'] === 1 ? '' : `&role=${encodeURIComponent(role.name).replaceAll('%2F', '/')}`}`
/** The names of the views this page leads to. `ordinary`: the one an address opens that names none. */
export type Views = { readonly ordinary: string; readonly in3d: string }
/** From the view that shows to the other one: the same session, from the same role. */
export const otherView = (views: Views, { view, session, role }: { readonly view: string; readonly session: string; readonly role: string | undefined }): { readonly words: string; readonly address: string } => {
  const is3d = view === views.in3d
  return { words: is3d ? 'In the ordinary view' : 'In 3D', address: writeAddress({ session, ...(role === undefined ? {} : { role }), view: is3d ? views.ordinary : views.in3d }) }
}
/** Where a view shows a session from a role. */
export const viewAddress = (view: string, session: string, role: string): string => `/views/${encodeURIComponent(view)}/${writeAddress({ session, role })}`
