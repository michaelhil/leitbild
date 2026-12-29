// What the front page says and where its buttons lead, once the new pages come first (letting-in/front.ts). The Host writes on the page which
// of the two it is; it writes nothing while that is switched off, and then all is as it was.

export type Front = 'new' | 'earlier' | undefined
export const frontOf = (said: string | undefined): Front => (said === 'new' || said === 'earlier' ? said : undefined)
/** The one the Host said, on the page that shows. */
export const frontHere = (): Front => frontOf(globalThis.document?.documentElement.dataset.front)

/** The words for the list the front page leads to. */
export const listWords = (front: Front): { readonly list: string; readonly button: string } =>
  (front === 'new' ? { list: 'Scenarios', button: 'Try a scenario' } : { list: 'Demos', button: 'Try a demo' })
/** The words of a link on a picture of the front page: "Try the Halden demo". */
export const linkWords = (front: Front, label: string): string => (front === 'new' ? label.replace(/\bdemo\b/, 'scenario') : label)
/** The way from each of the two to the other. */
export const otherFront = (front: Front): { readonly says: string; readonly link: string; readonly href: string } | undefined =>
  (front === 'new' ? { says: 'Looking for a demo you know?', link: 'The earlier demos', href: '/?earlier' }
    : front === 'earlier' ? { says: 'These are the earlier demos.', link: 'To the new scenarios', href: '/' } : undefined)
