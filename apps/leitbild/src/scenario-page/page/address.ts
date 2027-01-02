// The address of the page says all it shows, so it can be sent to another person: a scenario to start, or a session with a role and a view.

import { isPart, readComponentName, readDefinitionName } from '@leitbild/scenario'
import { type Inside, offeringInside } from '@leitbild/view'

export type Address = {
  readonly guide?: true
  /** All that is this person's own, with the bin; and every limit. Each is a page of its own. */
  readonly mine?: true
  readonly limits?: true
  /** Everything on the server, for whoever looks after it. */
  readonly everything?: true
  /** Where one signs in, and what one has as an account; and what this site keeps of whoever comes. */
  readonly account?: true
  readonly privacy?: true
  readonly scenario?: string
  /** A group of people, by its name of one part. */
  readonly group?: string
  readonly session?: string
  /** The full name of a role: whoever opens the address takes it. */
  readonly role?: string
  /** The folder of a view. */
  readonly view?: string
  /** The role from which the picture from inside a vehicle is taken, which stands beside the view, and the component it goes along with. */
  readonly inside?: string
  readonly component?: string
  /** The panel "Ask" is open beside the session. */
  readonly ask?: true
}
const isDefinition = (name: string): boolean => readDefinitionName(name) !== undefined
/** Whether it is the full name of something in a session, as a role is. */
const isInSession = (name: string): boolean => {
  const read = readComponentName(name)
  return read?.full === true && read.parts.length > 0 && read.variable === undefined
}

/** What an address says; a name in it that is none is left out. */
export const readAddress = (search: string): Address => {
  const said = new URLSearchParams(search), read = (name: string, is: (text: string) => boolean): string | undefined => {
    const text = said.get(name)
    return text !== null && is(text) ? text : undefined
  }
  const scenario = read('scenario', isDefinition), session = read('session', isPart), group = read('group', isPart), role = read('role', isInSession), view = read('view', isPart), inside = read('inside', isInSession), component = read('component', isInSession)
  if (said.has('guide')) return { guide: true }
  if (said.has('mine')) return { mine: true }
  if (said.has('limits')) return { limits: true }
  if (said.has('everything')) return { everything: true }
  if (said.has('account')) return { account: true }
  if (said.has('privacy')) return { privacy: true }
  return {
    ...(session !== undefined ? { session } : scenario !== undefined ? { scenario } : group !== undefined ? { group } : {}),
    ...(role === undefined ? {} : { role }), ...(view === undefined ? {} : { view }),
    ...(session === undefined || inside === undefined ? {} : { inside, ...(component === undefined ? {} : { component }) }),
    ...(session === undefined || !said.has('ask') ? {} : { ask: true }),
  }
}
/** The colours an address says; without them the page is light, and a view goes by the browser. */
export const themeIn = (search: string): 'dark' | 'light' | undefined => { const said = new URLSearchParams(search).get('theme'); return said === 'dark' || said === 'light' ? said : undefined }
/** Those the page has now. They go along to each address of it and of its views. */
const themeHere = (): string | undefined => globalThis.document?.documentElement.dataset.theme

/** The same as text, with "?" first; of nothing: the page itself. */
export const writeAddress = ({ guide, mine, limits, everything, account, privacy, ask, ...said }: Address): string => {
  const theme = themeHere(), page = guide ? 'guide' : mine ? 'mine' : limits ? 'limits' : everything ? 'everything' : account ? 'account' : privacy ? 'privacy' : undefined
  if (page !== undefined) return theme === undefined ? `?${page}` : `?${page}&theme=${theme}`
  const text = Object.entries({ ...said, ...(theme === undefined ? {} : { theme }) }).map(([name, is]) => `${name}=${encodeURIComponent(is).replaceAll('%2F', '/')}`).join('&')
  return text === '' ? './' : `?${text}${ask === true ? '&ask' : ''}`
}
/** An address by which somebody comes into a session. The link stands after "#": a browser sends that to no server, so it is in no list of who came.
 *  `role`: the one the link is for, where it is for one: whoever opens it does not have to choose. */
export const addressWithLink = (session: string, view: string, link: string, role?: string): string => `${writeAddress({ session, ...(role === undefined ? {} : { role }), view })}#in=${encodeURIComponent(link)}`
export const linkIn = (hash: string): string | undefined => new URLSearchParams(hash.replace(/^#/, '')).get('in') || undefined

/** The same of what somebody kept: whoever opens it can use it from then on. */
export const scenarioWithLink = (scenario: string, link: string): string => `${writeAddress({ scenario })}#in=${encodeURIComponent(link)}`
/** And of a group: whoever opens it is told which one it is, and joins it there. */
export const groupWithLink = (group: string, link: string): string => `${writeAddress({ group })}#in=${encodeURIComponent(link)}`

/** Where the page of another site shows a session from a role. Nothing in it says who comes: that page is let in by itself, as a visitor of
 *  its own. So a role that only one may have, and this person has, is left out: that page then takes the first there is room in. */
export const norwayAddress = (page: string, session: string, role: { readonly name: string; readonly 'at most'?: number | null | undefined }): string =>
  `${page}?session=${encodeURIComponent(session)}${role['at most'] === 1 ? '' : `&role=${encodeURIComponent(role.name).replaceAll('%2F', '/')}`}`
/** The word by which that page is told that it stands in a frame of this one, and draws only the picture. */
const FRAMED = 'framed'
/** Where that page shows the picture from inside a vehicle, in a frame of this page. There it is let in as the same person, so the role goes along
 *  also where only one may have it: this person has it already. */
export const insideAddress = (page: string, session: string, { role, component }: Inside): string =>
  `${page}?${Object.entries({ session, role, ...(component === undefined ? {} : { component }) }).map(([name, is]) => `${name}=${encodeURIComponent(is).replaceAll('%2F', '/')}`).join('&')}&${FRAMED}`
/** What an address says of that picture, and the picture as it stands in one. */
export const insideIn = ({ inside, component }: Address): Inside | undefined => (inside === undefined ? undefined : { role: inside, ...(component === undefined ? {} : { component }) })
export const ofInside = (from: Inside | undefined): Pick<Address, 'inside' | 'component'> => (from === undefined ? {} : { inside: from.role, ...(from.component === undefined ? {} : { component: from.component }) })
/** What a view asked for, where all of it are names. */
export const namesIn = (from: Inside | undefined): Inside | undefined => (from !== undefined && isInSession(from.role) && (from.component === undefined || isInSession(from.component)) ? from : undefined)
/** The names of the views this page leads to. `ordinary`: the one an address opens that names none. */
export type Views = { readonly ordinary: string; readonly in3d: string }
/** From the view that shows to the other one: the same session, from the same role. */
export const otherView = (views: Views, { view, session, role }: { readonly view: string; readonly session: string; readonly role: string | undefined }): { readonly words: string; readonly address: string } => {
  const is3d = view === views.in3d
  return { words: is3d ? 'In the ordinary view' : 'In 3D', address: writeAddress({ session, ...(role === undefined ? {} : { role }), view: is3d ? views.ordinary : views.in3d }) }
}
/** Where a view shows a session from a role. `offers`: this page can show the picture from inside a vehicle beside it, and the view is told so. */
export const viewAddress = (view: string, session: string, role: string, offers = false): string => {
  const address = `/views/${encodeURIComponent(view)}/${writeAddress({ session, role })}`
  return offers ? offeringInside(address) : address
}
