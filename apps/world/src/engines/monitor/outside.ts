// What is read from outside: the monitor's one way out. A test gives an answer of its own here, and reads nothing from outside.
//
// All sessions of a server share one of these: two that read the same address get the same answer, a source is asked no more often
// than it allows, and one that fails is left alone for a while. Nothing of a session lies here: a server that starts again reads again.

import { providerWaitSeconds } from '../../plugins/situation-monitor/ingestion/collector.ts'
import { type PublicHttp, publicHttp } from '../../plugins/situation-monitor/ingestion/public-http.ts'

/** What an address gave: when it was read, before when it may not be read again (both in milliseconds since 1970), and the text, or why there is none. */
export type Gave = { readonly at: number; readonly 'not before': number } & ({ readonly text: string } | { readonly why: string })
export type Outside = {
  /** The day and hour outside, in milliseconds since 1970. */
  now(): number
  /** Reads a public address, or gives what it gave less than `least` seconds ago. It never fails: it says why it could not. */
  read(address: string, least: number): Promise<Gave>
}

/** At most so many readings run at once, and one begins at most each second at one server outside. */
const AT_ONCE = 4, APART = 1_000
/** How many signs of what was read are held. Beyond it the oldest go. */
const HELD = 64_000_000

type Held = Gave & { readonly etag?: string; readonly modified?: string; readonly failed: number }

export const overTheNet = (http: PublicHttp = publicHttp, now: () => number = Date.now, wait: (ms: number) => Promise<void> = Bun.sleep): Outside => {
  const held = new Map<string, Held>(), runs = new Map<string, Promise<Gave>>(), next = new Map<string, number>(), queue: (() => void)[] = []
  let running = 0
  const hold = (address: string, one: Held): Held => {
    held.delete(address), held.set(address, one)
    let signs = 0
    for (const [name, each] of [...held].reverse()) if ((signs += 'text' in each ? each.text.length : 0) > HELD) held.delete(name)
    return one
  }
  const turn = async (origin: string): Promise<void> => {
    if (running >= AT_ONCE) await new Promise<void>(goes => queue.push(goes)); else running += 1
    const starts = Math.max(now(), next.get(origin) ?? 0)
    for (const [name, at] of next) if (at <= now()) next.delete(name)
    next.set(origin, starts + APART)
    if (starts > now()) await wait(starts - now())
  }
  const over = (): void => { const goes = queue.shift(); if (goes === undefined) running -= 1; else goes() }

  const readNow = async (address: string, least: number): Promise<Gave> => {
    const was = held.get(address), before = was !== undefined && 'text' in was ? was : undefined
    let allowed = 0
    await turn(new URL(address).origin)
    try {
      const { status, text, headers } = await http(address, { etag: before?.etag, modifiedSince: before?.modified })
      const at = now()
      allowed = at + providerWaitSeconds(headers, at) * 1000
      if (headers['cache-control']?.includes('no-store')) throw new Error('its source does not allow that what it gives is held')
      if (status !== 200 && !(status === 304 && before !== undefined)) throw new Error(`its source answered with the number ${status}`)
      const etag = headers.etag ?? (status === 304 ? before?.etag : undefined), modified = headers['last-modified'] ?? (status === 304 ? before?.modified : undefined)
      return hold(address, {
        at, 'not before': Math.max(allowed, at + least * 1000), text: status === 304 ? before!.text : text, failed: 0,
        ...(etag === undefined ? {} : { etag }), ...(modified === undefined ? {} : { modified }),
      })
    } catch (failure) {
      const at = now(), failed = (was?.failed ?? 0) + 1, leaves = Math.min(3_600, 30 * 2 ** Math.min(failed, 7))
      return hold(address, { at, 'not before': Math.max(allowed, at + Math.max(least, leaves) * 1000), why: failure instanceof Error ? failure.message : String(failure), failed })
    } finally { over() }
  }
  return {
    now,
    read: (address, least) => {
      const last = held.get(address), runsNow = runs.get(address)
      if (runsNow !== undefined) return runsNow
      if (last !== undefined && last['not before'] > now()) return Promise.resolve(last)
      const reading = readNow(address, least).finally(() => runs.delete(address))
      runs.set(address, reading)
      return reading
    },
  }
}
