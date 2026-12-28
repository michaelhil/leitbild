// A page of another site in a frame of this page asks it who the person is. This page asks the server for a proof of the same person, good
// for that site alone and for a day, and gives it to that frame alone. Which sites may have one, the server's list says.
import { ASKS } from '@leitbild/view'

type Frame = { postMessage(message: unknown, site: string): void }
type Heard = { readonly source: unknown; readonly origin: string; readonly data: unknown }

/** `isFrame`: whether what asks is a frame of this page. */
export const givesProofs = ({ lettingIn, isFrame, ask = fetch }: { readonly lettingIn: string; readonly isFrame: (source: unknown) => boolean; readonly ask?: (address: string, how: RequestInit) => Promise<Response> }) =>
  async ({ source, origin, data }: Heard): Promise<void> => {
    if ((data as { readonly asks?: unknown } | null)?.asks !== ASKS.asks || !isFrame(source)) return
    const back = await ask(lettingIn, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ proof: 'for a frame', site: origin }) }).catch(() => undefined)
    const said = await back?.json().catch(() => undefined) as { readonly done?: unknown; readonly proof?: unknown; readonly name?: unknown; readonly until?: unknown } | undefined
    // Refused, the frame is told nothing: it waits for a moment, and is let in by itself.
    if (said?.done !== true || typeof said.proof !== 'string') return
    // Only a page of the site it is for gets it, also if the frame shows another by now.
    (source as Frame).postMessage({ proof: said.proof, name: said.name, until: said.until }, origin)
  }
