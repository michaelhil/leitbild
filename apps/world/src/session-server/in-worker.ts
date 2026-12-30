// Engines that compute long, in a worker: they work there, and hold up no other session and no look. Those of one session with the same
// code share one worker, for each worker reads the code in anew. The folder of an engine says so with a file `in-a-worker.md`, which says
// why; its code is the same. The session is given the same face, and what the engine reads it asks for here, one by one, while it waits
// there; its program (32) is held here too, so that none is left when a worker is stopped: an engine sends first and
// then reads until the answer is whole. One that reads before it sends waits until its time is over, for nothing else in its worker runs while it waits,
// no timer, no other reader and no other engine there. One that is not done in time is stopped, which nothing can do to code that works here; the others in its worker stop with it.

import { MessageChannel, type MessagePort } from 'node:worker_threads'
import { type CarriedOut, type Computed, type Data, type Engine, type EngineCode, type Named, type Read, type ReadComponent, type Refusal, type Variables, isRefusal } from '@leitbild/scenario'
import { BY_SERVER, type ByServer } from '../engines/ask-files.ts'
import { type MayStart, OWN_PROGRAMS } from '../engines/own-programs.ts'

/** What of an engine is called, and what it is called with. The first call starts it, and after `leave` nothing of it is held. */
export type Call = { readonly does: 'start' | 'compute' | 'carryOut' | 'carries' | 'end' | 'leave'; readonly read?: Plain; readonly with?: unknown }
/** What is known of `Read` at once; everything else is asked for. */
export type Plain = Omit<Read, 'component' | 'file' | 'written' | 'requested' | 'program'> & { readonly programFile?: string }
/** Which of the engines in the worker a message is of. */
export type Whose = { readonly id: number }
/** `asked`: what it asks of its files (`on-files.ts`). `turn`, `began` and `over`: of the programs its code starts by itself (`own-programs.ts`). */
export type Asked = { readonly what: 'component'; readonly name: string } | { readonly what: 'file'; readonly name: string; readonly from: number | undefined; readonly to: number | undefined }
  | { readonly what: 'program'; readonly which: string | undefined; readonly sent: readonly string[] | undefined } | { readonly what: 'send'; readonly bytes: Uint8Array }
  | { readonly what: 'next' } | { readonly what: 'program file'; readonly name: string } | { readonly what: 'written' | 'requested' } | { readonly what: 'of its files'; readonly asked: Named<Data> }
  | { readonly what: 'turn' | 'over' } | { readonly what: 'began'; readonly process: number }
/** What it asks of its program, which it may also when it is not called. */
type OfProgram = Extract<Asked, { readonly what: 'program' | 'send' | 'next' | 'program file' }>
const isOfProgram = (asked: Asked): asked is OfProgram => ['program', 'send', 'next', 'program file'].includes(asked.what)
export type Gave = { readonly gave: unknown } | { readonly failed: string }
/** Sent before any call of an engine: the code, and the way on which it asks. `shared` is 1 when an answer lies there; `atWork`, one for the whole
 *  worker, is the number of the engine at work, or -1. */
export type Way = { readonly path: string; readonly port: MessagePort; readonly shared: SharedArrayBuffer; readonly atWork: SharedArrayBuffer }
/** Whether anything still goes on in a worker: it answers as soon as nothing holds it up. */
export type Sign = { readonly sign: number }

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
/** What it reads as it is given here, and what is called once the engine is there no more. */
export type Reads = ((read: Read) => Read) & { readonly gone?: () => void }
const ofItsOwn = (read: Read & MayStart, asked: Extract<Asked, { readonly what: 'turn' | 'began' | 'over' }>): number | void => {
  const own = read[OWN_PROGRAMS]
  if (own === undefined) throw new Error('nothing here lets it start a program')
  return asked.what === 'turn' ? own.turn() : asked.what === 'began' ? own.began(asked.process) : own.over()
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
      : asked.what === 'of its files' ? await ofItsFiles(read, asked.asked) : asked.what === 'turn' || asked.what === 'began' || asked.what === 'over' ? ofItsOwn(read, asked) : asked.what === 'written' ? [...read.written] : read.requested }
  } catch (failure) { return { failed: failure instanceof Error ? failure.message : String(failure) } }
}

/** An engine in a worker, as it is known here. `tell`: whoever waits for what it was called for. `over`: why it is there no more, and `itself`, whether that
 *  is its own doing. `gone`: ends what it started by itself. */
type There = { readonly port: MessagePort; readonly gone: (() => void) | undefined; tell?: ((gave: Gave) => void) | undefined; over?: string; itself?: true }
/** A worker with every engine that was started in it. It ends with the last of them. */
const opened = () => {
  const worker = new Worker(new URL('./worker.ts', import.meta.url).href), engines = new Map<number, There>(), atWork = new SharedArrayBuffer(4), signs = new Map<number, () => void>()
  let ended = false, signsAsked = 0
  Atomics.store(new Int32Array(atWork), 0, -1)
  /** It is stopped for all in it: what one of them holds up, or what failed outside a call, nothing else ends. */
  const stop = (why: string, whose?: number): void => {
    ended = true
    worker.terminate()
    for (const [id, one] of engines) {
      if (id === whose && one.over === undefined) one.itself = true
      one.over ??= whose === undefined || id === whose ? why : `an engine that shares its worker held it up: ${why}`
      one.port.close(); one.gone?.(); one.tell?.({ failed: one.over })
    }
    engines.clear()
  }
  worker.onmessage = ({ data }: MessageEvent<Sign | (Gave & Whose)>) => { if ('sign' in data) signs.get(data.sign)?.(); else engines.get(data.id)?.tell?.(data) }
  worker.onerror = failure => stop(failure.message)
  return {
    worker, engines, stop, atWork, get ended() { return ended },
    /** Which engine is at work there now. Undefined: none. */
    get works(): number | undefined { const id = Atomics.load(new Int32Array(atWork), 0); return id < 0 ? undefined : id },
    /** Whether it answers within so many real seconds. One that is held up by work without a pause does not. */
    goesOn: (within: number): Promise<boolean> => {
      const sign = signsAsked++
      return new Promise<boolean>(tell => {
        const waits = setTimeout(() => tell(false), within * 1000)
        signs.set(sign, () => { clearTimeout(waits); tell(true) })
        worker.postMessage({ sign } satisfies Sign)
      }).finally(() => signs.delete(sign))
    },
    /** One of them is gone, and what it held; the others go on. */
    leave: (id: number, why: string): void => {
      const one = engines.get(id)
      if (one === undefined) return
      one.over ??= why; one.port.close(); one.gone?.(); one.tell?.({ failed: one.over }); engines.delete(id)
      if (engines.size === 0) stop(why); else worker.postMessage({ id, does: 'leave' } satisfies Call & Whose)
    },
  }
}
/** `anew`: the same code, and what is started with it shares no worker with what was started with this. `room`: it shares a worker with other code. */
export type InWorker = EngineCode & { readonly anew: () => InWorker; readonly room?: Room }
type Place = ReturnType<typeof opened>
/** The worker that code which is in one worker for all sessions is in now. Several kinds of code may have one between them. */
export type Room = { now?: Place }
export const isInWorker = (code: EngineCode | undefined): code is InWorker => code !== undefined && 'anew' in code
/** Code in one worker for all sessions: what it worked out of its files is there once. */
export const isForAll = (code: EngineCode | undefined): boolean => isInWorker(code) && code.anew() === code
/** The code for one session: its engines with the same code share a worker, and no other session is held up or stopped with them; but for code that is in
 *  one worker for all sessions. */
export const forOneSession = (code: Named<EngineCode>): Named<EngineCode> =>
  Object.fromEntries(Object.entries(code).map(([name, one]) => [name, isInWorker(one) ? one.anew() : one]))

let count = 0
/** One engine put into a worker, before it is started there. `reads`: what makes of what it reads what it is given here. */
const putIn = (place: Place, path: string, started: Read, reads: Reads) => {
  const { port1, port2 } = new MessageChannel(), answered = new SharedArrayBuffer(4), flag = new Int32Array(answered), last = new Map<string, ReadComponent>(), id = count++, { worker } = place
  const own: There = { port: port1, gone: reads.gone }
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
  worker.postMessage({ id, path, port: port2, shared: answered, atWork: place.atWork } satisfies Way & Whose, [port2] as never)
  return {
    id, own,
    /** One call after the other, as a session makes them. `late`: called when it is not done after `most` real seconds. */
    call: async (does: Call['does'], most: number, late: () => void, read?: Read, sent?: unknown): Promise<unknown> => {
      if (own.over !== undefined) throw new Error(own.over)
      now = read && reads(read)
      const waits = setTimeout(late, most * 1000)
      let tell: There['tell']
      const gave = await new Promise<Gave>((told, failed) => {
        own.tell = tell = told
        try {
          worker.postMessage({ id, does, with: sent, ...(read === undefined ? {} : { read: plainOf(read) }) } satisfies Call & Whose)
        } catch (failure) { failed(failure) }
      }).finally(() => { clearTimeout(waits); now = undefined; if (own.tell === tell) own.tell = undefined })
      if ('failed' in gave) throw new Error(gave.failed)
      return gave.gave
    },
    /** Nobody waits any longer for what it is called for now. It reads nothing more, and is called no more; `then` is done when that call is over: its way is
     *  not closed before, for it would wait there for an answer for ever, and everything else in its worker with it. */
    giveUp: (why: string, then: () => void): void => {
      const { tell } = own
      own.over ??= why, own.itself = true, own.tell = then
      tell?.({ failed: why })
    },
  }
}

/** The code at `path`, in one worker for all engines that are started with it: they compute one after another, and its code and what it
 *  sets aside are there once. `has`: how many real seconds an engine has for a call, with what it waits for the others. `asking`: gives,
 *  for one engine, what makes of what it reads what it is given here. `toBegin`: the same as `has`, for the start of one that has no program. */
export const codeInWorker = (path: string, has: number, asking: () => Reads = () => read => read, toBegin = has): InWorker => {
  let shared: Place | undefined
  const code: EngineCode = async started => {
    const place = shared === undefined || shared.ended ? shared = opened() : shared, { id, own, call: calls } = putIn(place, path, started, asking())
    const call = (does: Call['does'], read?: Read, sent?: unknown): Promise<unknown> => {
      const most = does === 'start' && started.program === undefined ? toBegin : has
      return calls(does, most, () => place.stop(`it was not done within ${most} seconds, and its worker was stopped`, id), read, sent)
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

/** What an engine says while it is started again: its definition has this variable, and a view may show it. */
const PREPARES = 'prepares'
/** How long a worker has to give a sign before it counts as held up, in real seconds. */
const SIGN = 1
/** The code at `path` in ONE worker for the engines of all sessions, which so hold once what each of them works out of the same files. It holds nothing of a
 *  session there that another could see: that is the code's own promise, which it gives in `one-for-all-sessions.md`.
 *
 *  A worker that is held up is ended, and with it what every engine in it held. Each of them is started again, with the next thing its session calls it for, on what it
 *  last said that it carries: until it is there it says `prepares`, the time goes on without it, and it refuses requests. The one that held the worker up is
 *  started again once; the second time it stands. One that takes too long and lets the others go on is started again alone, and counts the same.
 *  `has`: with SIGN it is less than what the session gives an engine. An engine with a program is not for this. `room`: the same for all code that is to be in the
 *  same worker: one of them that holds it up is ended with all the others in it. */
export const codeInOneWorker = (path: string, has: number, asking: () => Reads = () => read => read, toBegin = has, room?: Room): InWorker => {
  const shared: Room = room ?? {}
  const code: EngineCode = async started => {
    type One = ReturnType<typeof putIn> & { readonly place: Place }
    const { engine } = started, reads = asking()
    let its: One | undefined, may: readonly string[] = [], over: string | undefined, begins: Promise<void> | undefined, heldUp = 0
    // Until it first says what it carries, that is what it was started on.
    let carried: Variables = { [engine]: started.component(engine)!.variables }, isSaid = started.component(engine)!.variables[PREPARES] === true

    const call = (one: One, does: Call['does'], read?: Read, sent?: unknown): Promise<unknown> => {
      const most = does === 'start' ? toBegin : has, { place, id } = one, why = `it was not done within ${most} seconds`
      let isDone = false
      const late = async (): Promise<void> => {
        const goesOn = await place.goesOn(SIGN)
        if (isDone || place.ended) return
        if (!goesOn) return place.stop(`${why}, and its worker was stopped`, place.works ?? id)
        // What it holds there it lets go of itself: a start that comes to its end after all is ended at once.
        one.giveUp(why, () => {
          one.own.tell = () => { one.own.tell = undefined; place.leave(id, why) }
          if (!place.ended) place.worker.postMessage({ id, does: 'end' } satisfies Call & Whose)
        })
      }
      return one.call(does, most, () => void late(), read, sent).finally(() => { isDone = true })
    }
    /** Started on what is read. In a worker that is stopped for another meanwhile it is started again, a few times at most. */
    const begin = async (read: Read, isFirst: boolean): Promise<Refusal | undefined> => {
      for (let tried = 1; ; tried += 1) {
        const place = shared.now === undefined || shared.now.ended ? shared.now = opened() : shared.now, one: One = { ...putIn(place, path, read, reads), place }
        try {
          const gave = await call(one, 'start', read) as readonly string[] | Refusal
          if (isRefusal(gave)) return place.leave(one.id, 'it refused to start'), gave
          its = one, may = gave
          return undefined
        } catch (failure) {
          if (one.own.over === undefined) { place.leave(one.id, 'it did not start'); throw failure }
          if (tried > 3 || one.own.itself === true && (isFirst || ++heldUp > 1)) throw failure
        }
      }
    }
    /** What it is started again on: all as its session has it now, and what it last carried laid over it, where it carries anything. */
    const goingOn = (read: Read): Read => {
      const all = new Map([engine, ...read.moves].map(name => {
        const here = read.component(name)!
        return [name, !may.includes('carries') || carried[name] === undefined ? here : { ...here, variables: { ...here.variables, ...carried[name] } }]
      }))
      return { ...plainOf(read), component: name => all.get(name) ?? read.component(name), file: (...which) => read.file(...which), get written() { return read.written }, get requested() { return read.requested } }
    }
    const again = (read: Read): void => {
      begins ??= begin(goingOn(read), false).then(not => { over = not?.why }, (failure: Error) => { over = failure.message }).finally(() => { begins = undefined })
    }
    /** What it is called for; or what is given `meanwhile`, where it is to be started again first. */
    const asked = async <T>(does: Call['does'], read: Read, sent: unknown, meanwhile: T): Promise<T> => {
      if (over !== undefined) throw new Error(over)
      const one = its
      if (one !== undefined) try { return await call(one, does, read, sent) as T } catch (failure) {
        if (one.own.over === undefined) throw failure
        its = undefined
        if (one.own.itself === true && ++heldUp > 1) { over = one.own.over; throw failure }
      }
      again(read)
      return meanwhile
    }
    const not = await begin(started, true)
    if (not !== undefined) return not
    const prepares: Computed = { variables: { [engine]: { [PREPARES]: true } } }
    return {
      compute: async (to, read) => {
        const gave = await asked<Computed | Refusal>('compute', read, to, prepares)
        if (isRefusal(gave)) return gave
        if (gave === prepares) { isSaid = true; return gave }
        if (!isSaid) return gave
        isSaid = false
        return { ...gave, variables: { ...gave.variables, [engine]: { ...gave.variables?.[engine], [PREPARES]: null } } }
      },
      ...(may.includes('carryOut') ? { carryOut: (request, read) => asked<CarriedOut | Refusal>('carryOut', read, request, { done: false, why: 'It is being started again, and carries out nothing meanwhile.', instead: 'Request it again in some seconds.' }) } : {}),
      ...(may.includes('carries') ? { carries: async read => carried = await asked<Variables>('carries', read, undefined, carried) } : {}),
      end: async () => {
        await begins
        const one = its
        over ??= 'it has ended', its = undefined
        if (one === undefined || one.own.over !== undefined) return
        try { if (may.includes('end')) await call(one, 'end') } finally { if (one.own.over === undefined) one.place.leave(one.id, 'it has ended') }
      },
    } satisfies Engine
  }
  const all: InWorker = Object.assign(code, { anew: () => all, ...(room && { room }) })
  return all
}
