// Engines that compute long, in a worker: they work there, and hold up no other session and no look. Those of one session with the same
// code share one worker, for each worker reads the code in anew. The folder of an engine says so with a file `in-a-worker.md`, which says
// why; its code is the same. The session is given the same face, and what the engine reads it asks for here, one by one, while it waits
// there; its program (32) is held here too, so that none is left when a worker is stopped: an engine sends first and
// then reads until the answer is whole. One that reads before it sends waits until its time is over, for nothing else in its worker runs while it waits,
// no timer, no other reader and no other engine there. One that is not done in time is stopped, which nothing can do to code that works here; the others in its worker stop with it.

import { MessageChannel, type MessagePort } from 'node:worker_threads'
import { type CarriedOut, type Computed, type Data, type Engine, type EngineCode, type Named, type Read, type ReadComponent, type Refusal, type Variables, isRefusal } from '@leitbild/scenario'
import { BY_SERVER, type ByServer } from '../engines/ask-files.ts'

/** What of an engine is called, and what it is called with. The first call starts it, and after `leave` nothing of it is held. */
export type Call = { readonly does: 'start' | 'compute' | 'carryOut' | 'carries' | 'end' | 'leave'; readonly read?: Plain; readonly with?: unknown }
/** What is known of `Read` at once; everything else is asked for. */
export type Plain = Omit<Read, 'component' | 'file' | 'written' | 'requested' | 'program'> & { readonly programFile?: string }
/** Which of the engines in the worker a message is of. */
export type Whose = { readonly id: number }
/** `asked`: what it asks of its files (`on-files.ts`). */
export type Asked = { readonly what: 'component'; readonly name: string } | { readonly what: 'file'; readonly name: string; readonly from: number | undefined; readonly to: number | undefined }
  | { readonly what: 'program'; readonly which: string | undefined; readonly sent: readonly string[] | undefined } | { readonly what: 'send'; readonly bytes: Uint8Array }
  | { readonly what: 'next' } | { readonly what: 'program file'; readonly name: string } | { readonly what: 'written' | 'requested' } | { readonly what: 'of its files'; readonly asked: Named<Data> }
/** What it asks of its program, which it may also when it is not called. */
type OfProgram = Extract<Asked, { readonly what: 'program' | 'send' | 'next' | 'program file' }>
const isOfProgram = (asked: Asked): asked is OfProgram => ['program', 'send', 'next', 'program file'].includes(asked.what)
export type Gave = { readonly gave: unknown } | { readonly failed: string }
/** Sent before any call of an engine: the code, and the way on which it asks. `shared` is 1 when an answer lies there. */
export type Way = { readonly path: string; readonly port: MessagePort; readonly shared: SharedArrayBuffer }

const plainOf = ({ engine, moves, roles, computedTo, files, date, program }: Read): Plain => ({ engine, moves, roles, computedTo, files, ...(program === undefined ? {} : { programFile: program.file }), ...(date === undefined ? {} : { date }) })
/** A component as it is sent: its variables, their sorts and its parameters only where they are not the same data as last time. There they stay the same
 *  data too, as an engine may count on. `last`: what was sent. */
const sentOf = (read: Read, name: string, last: Map<string, ReadComponent>): Partial<ReadComponent> | undefined => {
  const one = read.component(name), was = last.get(name)
  if (one === undefined) { last.delete(name); return undefined }
  last.set(name, one)
  const { variables, sorts, parameters, ...more } = one
  return { ...more, ...(was?.variables === variables ? {} : { variables }), ...(was?.sorts === sorts ? {} : { sorts }), ...(was?.parameters === parameters ? {} : { parameters }) }
}
const ofItsFiles = async (read: Read & ByServer, asked: Named<Data>): Promise<object> => {
  const ask = read[BY_SERVER]
  if (ask === undefined) throw new Error('nothing here works on its files')
  return ask(asked)
}
/** Every call gives the same program, which this side holds: the worker asks for each word of it here. */
const ofItsProgram = async (read: Read, asked: OfProgram): Promise<unknown> => {
  if (asked.what === 'program file') return read.program!.read(asked.name)
  if (asked.what === 'program') { await read.program!(asked.which, asked.sent); return undefined }
  const program = await read.program!()
  return asked.what === 'send' ? program.send(asked.bytes) : program.next()
}
const answerTo = async (read: Read, asked: Exclude<Asked, OfProgram>, last: Map<string, ReadComponent>): Promise<Gave> => {
  try {
    return { gave: asked.what === 'component' ? sentOf(read, asked.name, last) : asked.what === 'file' ? await read.file(asked.name, asked.from, asked.to)
      : asked.what === 'of its files' ? await ofItsFiles(read, asked.asked) : asked.what === 'written' ? [...read.written] : read.requested }
  } catch (failure) { return { failed: failure instanceof Error ? failure.message : String(failure) } }
}

/** An engine in a worker, as it is known here. `tell`: whoever waits for what it was called for. */
type There = { readonly port: MessagePort; tell?: ((gave: Gave) => void) | undefined; over?: string }
/** A worker with every engine that was started in it. It ends with the last of them. */
const opened = () => {
  const worker = new Worker(new URL('./worker.ts', import.meta.url).href), engines = new Map<number, There>()
  let ended = false
  /** It is stopped for all in it: what one of them holds up, or what failed outside a call, nothing else ends. */
  const stop = (why: string, whose?: number): void => {
    ended = true
    worker.terminate()
    for (const [id, one] of engines) {
      one.over ??= whose === undefined || id === whose ? why : `an engine that shares its worker held it up: ${why}`
      one.port.close(); one.tell?.({ failed: one.over })
    }
    engines.clear()
  }
  worker.onmessage = ({ data }: MessageEvent<Gave & Whose>) => engines.get(data.id)?.tell?.(data)
  worker.onerror = failure => stop(failure.message)
  return {
    worker, engines, stop, get ended() { return ended },
    /** One of them is gone, and what it held; the others go on. */
    leave: (id: number, why: string): void => {
      const one = engines.get(id)
      if (one === undefined) return
      one.over ??= why; one.port.close(); one.tell?.({ failed: one.over }); engines.delete(id)
      if (engines.size === 0) stop(why); else worker.postMessage({ id, does: 'leave' } satisfies Call & Whose)
    },
  }
}
/** `anew`: the same code, and what is started with it shares no worker with what was started with this. */
export type InWorker = EngineCode & { readonly anew: () => InWorker }
export const isInWorker = (code: EngineCode | undefined): code is InWorker => code !== undefined && 'anew' in code
/** The code for one session: its engines with the same code share a worker, and no other session is held up or stopped with them. */
export const forOneSession = (code: Named<EngineCode>): Named<EngineCode> =>
  Object.fromEntries(Object.entries(code).map(([name, one]) => [name, isInWorker(one) ? one.anew() : one]))

/** The code at `path`, in one worker for all engines that are started with it: they compute one after another, and its code and what it
 *  sets aside are there once. `has`: how many real seconds an engine has for a call, with what it waits for the others. `asking`: gives,
 *  for one engine, what makes of what it reads what it is given here. `toBegin`: the same as `has`, for the start of one that has no program. */
export const codeInWorker = (path: string, has: number, asking: () => (read: Read) => Read = () => read => read, toBegin = has): InWorker => {
  let shared: ReturnType<typeof opened> | undefined, count = 0
  const code: EngineCode = async started => {
    const place = shared === undefined || shared.ended ? shared = opened() : shared, { worker } = place, id = count++
    const { port1, port2 } = new MessageChannel(), answered = new SharedArrayBuffer(4), flag = new Int32Array(answered), last = new Map<string, ReadComponent>()
    const own: There = { port: port1 }, reads = asking()
    let now: Read | undefined
    place.engines.set(id, own)
    port1.on('message', async (asked: Asked) => {
      // Its program it may use when it ends too, when it reads nothing any more.
      port1.postMessage(isOfProgram(asked)
        ? await ofItsProgram(started, asked).then((gave): Gave => ({ gave }), (failure: Error): Gave => ({ failed: failure.message }))
        : now === undefined ? { failed: 'it reads only while it is called' } : await answerTo(now, asked, last))
      Atomics.store(flag, 0, 1)
      Atomics.notify(flag, 0)
    })
    worker.postMessage({ id, path, port: port2, shared: answered } satisfies Way & Whose, [port2] as never)

    /** One call after the other, as a session makes them. */
    const call = async (does: Call['does'], read?: Read, sent?: unknown): Promise<unknown> => {
      if (own.over !== undefined) throw new Error(own.over)
      now = read && reads(read)
      const most = does === 'start' && started.program === undefined ? toBegin : has
      const waits = setTimeout(() => place.stop(`it was not done within ${most} seconds, and its worker was stopped`, id), most * 1000)
      const gave = await new Promise<Gave>((told, failed) => {
        own.tell = told
        try {
          worker.postMessage({ id, does, with: sent, ...(read === undefined ? {} : { read: plainOf(read) }) } satisfies Call & Whose)
        } catch (failure) { failed(failure) }
      }).finally(() => { clearTimeout(waits); now = own.tell = undefined })
      if ('failed' in gave) throw new Error(gave.failed)
      return gave.gave
    }
    /** What of an engine need not be there, and is; or its refusal. */
    let may: readonly string[] | Refusal
    try { may = await call('start', started) as readonly string[] | Refusal } catch (failure) { place.leave(id, 'it did not start'); throw failure }
    if (isRefusal(may)) return place.leave(id, 'it refused to start'), may
    return {
      compute: (to, read) => call('compute', read, to) as Promise<Computed | Refusal>,
      ...(may.includes('carryOut') ? { carryOut: (request, read) => call('carryOut', read, request) as Promise<CarriedOut | Refusal> } : {}),
      ...(may.includes('carries') ? { carries: read => call('carries', read) as Promise<Variables> } : {}),
      end: async () => { try { if (own.over === undefined && may instanceof Array && may.includes('end')) await call('end') } finally { place.leave(id, 'it has ended') } },
    } satisfies Engine
  }
  return Object.assign(code, { anew: () => codeInWorker(path, has, asking, toBegin) })
}
