// The picture from inside a vehicle is drawn by a page of another site, and the page of the server that frames a view shows it beside that view.
// The view knows what may be looked out of, and only the page around it can show it: so the view asks that page, as it asks it for a proof.
import type { WindowLetIn } from './letting-in.ts'

/** Where the picture is taken from: a role of this agent, and the component it goes along with. Without one: the component the role is in. */
export type Inside = { readonly role: string; readonly component?: string }
/** The word in the address of a view by which the page around it says that it can show the picture. */
const OFFERS = ['offers', 'inside'] as const
export const offeringInside = (address: string): string => `${address}${address.includes('?') ? '&' : '?'}${OFFERS.join('=')}`

/** Asks the page around this one for the picture. Undefined: it does not show any, and nothing is to be offered. */
export const asksInside = (window: Pick<WindowLetIn, 'parent' | 'location'>): ((from: Inside) => void) | undefined => {
  const { origin, href } = window.location, around = window.parent as { postMessage(message: unknown, site: string): void }
  if (window.parent === window || new URL(href).searchParams.get(OFFERS[0]) !== OFFERS[1]) return undefined
  return ({ role, component }) => around.postMessage({ asks: 'inside', role, ...(component === undefined ? {} : { component }) }, origin)
}
/** What a view asked for. Undefined: it is something else. */
export const askedInside = (data: unknown): Inside | undefined => {
  const { asks, role, component } = (typeof data === 'object' && data !== null ? data : {}) as { readonly [name: string]: unknown }
  if (asks !== 'inside' || typeof role !== 'string' || (component !== undefined && typeof component !== 'string')) return undefined
  return { role, ...(component === undefined ? {} : { component }) }
}
