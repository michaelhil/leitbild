// An engine that computes long, in a worker of its own: it works there, and holds up no session and no look. Its folder says so with a
// file `in-a-worker.md`, which says why; its code is the same. The session is given the same face, and what the engine reads it asks
// for here, one by one, while it waits there. One that is not done in time is stopped, which nothing can do to code that works here.

import { MessageChannel, type MessagePort } from 'node:worker_threads'
import { type CarriedOut, type Computed, type Engine, type EngineCode, type Read, type ReadComponent, type Refusal, type Variables, isRefusal } from '@leitbild/scenario'

/** What of an engine is called, and what it is called with. The first call starts it. */
export type Call = { readonly does: 'start' | 'compute' | 'carryOut' | 'carries' | 'end'; readonly read?: Plain; readonly with?: unknown }
/** What is known of `Read` at once; everything else is asked for. */
export type Plain = Omit<Read, 'component' | 'file' | 'written' | 'requested'>
export type Asked = { readonly what: 'component' | 'file' | 'written' | 'requested'; readonly name: string }
export type Gave = { readonly gave: unknown } | { readonly failed: string }
/** Sent before any call: the code, and the way on which it asks. `shared` is 1 when an answer lies there. */
export type Way = { readonly path: string; readonly port: MessagePort; readonly shared: SharedArrayBuffer }

const plainOf = ({ engine, moves, roles, computedTo, files, date }: Read): Plain => ({ engine, moves, roles, computedTo, files, ...(date === undefined ? {} : { date }) })
/** A component as it is sent: its variables and parameters only where they are not the same data as last time. There they stay the same
 *  data too, as an engine may count on. `last`: what was sent. */
const sentOf = (read: Read, name: string, last: Map<string, ReadComponent>): Partial<ReadComponent> | undefined => {
  const one = read.component(name), was = last.get(name)
  if (one === undefined) { last.delete(name); return undefined }
  last.set(name, one)
  const { variables, parameters, ...more } = one
  return { ...more, ...(was?.variables === variables ? {} : { variables }), ...(was?.parameters === parameters ? {} : { parameters }) }
}
const answerTo = async (read: Read, { what, name }: Asked, last: Map<string, ReadComponent>): Promise<Gave> => {
  try { return { gave: what === 'component' ? sentOf(read, name, last) : what === 'file' ? await read.file(name) : what === 'written' ? [...read.written] : read.requested } }
  catch (failure) { return { failed: failure instanceof Error ? failure.message : String(failure) } }
}

/** The code at `path`, started in a new worker for each engine. `has`: how many real seconds it has for a call. */
export const codeInWorker = (path: string, has: number): EngineCode => async started => {
  const worker = new Worker(new URL('./worker.ts', import.meta.url).href), { port1, port2 } = new MessageChannel()
  const shared = new SharedArrayBuffer(4), flag = new Int32Array(shared), last = new Map<string, ReadComponent>()
  let now: Read | undefined, tell: ((gave: Gave) => void) | undefined, over: string | undefined
  const stop = (why: string): void => { over ??= why; worker.terminate(); port1.close(); tell?.({ failed: over }) }
  port1.on('message', async (asked: Asked) => {
    port1.postMessage(now === undefined ? { failed: 'it reads only while it is called' } : await answerTo(now, asked, last))
    Atomics.store(flag, 0, 1)
    Atomics.notify(flag, 0)
  })
  worker.onmessage = ({ data }: MessageEvent<Gave>) => tell?.(data)
  worker.onerror = failure => stop(failure.message)
  worker.postMessage({ path, port: port2, shared } satisfies Way, [port2 as unknown as Transferable])

  /** One call after the other, as a session makes them. */
  const call = async (does: Call['does'], read?: Read, sent?: unknown): Promise<unknown> => {
    if (over !== undefined) throw new Error(over)
    now = read
    const waits = setTimeout(() => stop(`it was not done within ${has} seconds, and its worker was stopped`), has * 1000)
    const gave = await new Promise<Gave>((told, failed) => {
      tell = told
      try {
        worker.postMessage({ does, with: sent, ...(read === undefined ? {} : { read: plainOf(read) }) } satisfies Call)
      } catch (failure) { failed(failure) }
    }).finally(() => { clearTimeout(waits); now = tell = undefined })
    if ('failed' in gave) throw new Error(gave.failed)
    return gave.gave
  }
  /** What of an engine need not be there, and is; or its refusal. */
  let may: readonly string[] | Refusal
  try { may = await call('start', started) as readonly string[] | Refusal } catch (failure) { stop('it did not start'); throw failure }
  if (isRefusal(may)) return stop('it refused to start'), may
  return {
    compute: (to, read) => call('compute', read, to) as Promise<Computed | Refusal>,
    ...(may.includes('carryOut') ? { carryOut: (request, read) => call('carryOut', read, request) as Promise<CarriedOut | Refusal> } : {}),
    ...(may.includes('carries') ? { carries: read => call('carries', read) as Promise<Variables> } : {}),
    end: async () => { try { if (over === undefined && may instanceof Array && may.includes('end')) await call('end') } finally { stop('it has ended') } },
  } satisfies Engine
}
