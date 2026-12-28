// How a page is let in (83), in the one place that every page uses. A page at the server's own address holds nothing: its browser has the
// proof in a cookie, and sends it by itself. In a frame of another site a browser sends no cookie. There the page asks for the proof in
// the answer, keeps it in its own storage, and sends it itself; with it, it comes again under the same name.
import type { Refused } from '@leitbild/scenario'

/** What letting in needs of the page. */
export type PageLetIn = {
  /** Whether the page stands in a frame of another site, however far out. */
  readonly isFramedElsewhere: boolean
  /** The proof this page was given when it was here before. */
  readonly kept: () => string | undefined
  readonly keep: (proof: string) => void
  /** One page after the other, of those that share this storage: many frames that open together get one name, and not one each. */
  readonly inTurn: <T>(does: () => Promise<T>) => Promise<T>
}
type Frame = { readonly parent: unknown; readonly location: { readonly origin: string } }
type Storage = { getItem(key: string): string | null; setItem(key: string, text: string): void }
/** What of a browser's window is read. */
export type WindowLetIn = Frame & {
  readonly localStorage: Storage
  readonly navigator: { readonly locks?: { request<T>(name: string, does: () => Promise<T>): Promise<T> } }
}
const KEY = 'letting-in.proof'

const isFramedElsewhere = (window: Frame): boolean => {
  // The origin of a page of another site cannot be read: to ask for it fails.
  try {
    for (let at = window; at.parent !== at; at = at.parent as Frame) if ((at.parent as Frame).location.origin !== window.location.origin) return true
    return false
  } catch { return true }
}
export const pageIn = (window: WindowLetIn): PageLetIn => ({
  isFramedElsewhere: isFramedElsewhere(window),
  // A browser may keep nothing for a page in a frame: to ask for the storage fails then, and the name holds for as long as the page is open.
  kept: () => { try { return window.localStorage.getItem(KEY) ?? undefined } catch { return undefined } },
  keep: proof => { try { window.localStorage.setItem(KEY, proof) } catch { /* It is held in the page alone. */ } },
  // Not there on an address that is not safe.
  inTurn: does => window.navigator.locks?.request(KEY, does) ?? does(),
})

type Ask = (address: string, how?: RequestInit) => Promise<Response>
/** `proof`: for `overTheNet` and `askingWith`; left out where the cookie does it. */
export type LetIn = { readonly done: true; readonly name: string; readonly proof?: () => string }
const NOBODY: Refused = { done: false, because: 'server', why: 'Nobody here lets you in now.', instead: 'Load the page again later.' }

export const letIn = async (address: string, page: PageLetIn, ask: Ask = fetch): Promise<LetIn | Refused> => {
  const come = async (how: RequestInit): Promise<{ readonly status: number; readonly said: LetIn & { readonly proof?: unknown } | Refused }> => {
    const back = await ask(address, { method: 'POST', ...how }).catch(() => undefined), said = await back?.json().catch(() => undefined) as { readonly done?: unknown; readonly name?: unknown; readonly why?: unknown } | undefined
    const isAnswer = (said?.done === true && typeof said.name === 'string') || (said?.done === false && typeof said.why === 'string')
    return { status: back?.status ?? 0, said: isAnswer ? said as LetIn | Refused : NOBODY }
  }
  if (!page.isFramedElsewhere) {
    const { status, said } = await come({})
    if (said.done) return { done: true, name: said.name }
    // Refused for where the page stands, and not because nobody is there.
    if (status !== 403) return said
  }
  return page.inTurn(async () => {
    const kept = page.kept(), { said } = await come({
      headers: { 'content-type': 'application/json', ...(kept === undefined ? {} : { authorization: `Bearer ${kept}` }) }, body: JSON.stringify({ proof: 'in the answer' }),
    })
    if (!said.done) return said
    const proof: unknown = said.proof
    if (typeof proof !== 'string') return NOBODY
    page.keep(proof)
    return { done: true, name: said.name, proof: () => proof }
  })
}

/** Asks at an address of the server beside the messages, as this agent: with the proof the page holds, or as it is where the cookie does it. */
export const askingWith = (proof: (() => string) | undefined, ask: Ask = fetch): Ask => (address, how = {}) => {
  if (proof === undefined) return ask(address, how)
  const headers = new Headers(how.headers)
  headers.set('authorization', `Bearer ${proof()}`)
  return ask(address, { ...how, headers })
}
