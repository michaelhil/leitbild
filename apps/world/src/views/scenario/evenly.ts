// A hand moves faster than there is any use in telling: of what it does within `ms` only the last is sent.
import type { Data, Named } from '@leitbild/scenario'
import type { HeldRequest } from '@leitbild/view'

export const evenly = (held: HeldRequest, ms = 80): HeldRequest => {
  let next: Named<Data> | undefined, waits: ReturnType<typeof setTimeout> | undefined
  const send = (): void => { waits = undefined; if (next !== undefined) held.change(next), next = undefined }
  return {
    change: sent => { next = sent; waits ??= setTimeout(send, ms) },
    // What came last is sent before it ends: that is what is written down (105).
    close: () => { clearTimeout(waits); send(); held.close() },
  }
}
