// The other side of `in-worker.ts`: it holds one engine, calls it, and waits where the engine reads.

import { receiveMessageOnPort } from 'node:worker_threads'
import { type Engine, type EngineCode, type Line, type Read, type ReadComponent, type Requested, isRefusal } from '@leitbild/scenario'
import type { Asked, Call, Gave, Plain, Way } from './in-worker.ts'

let way: Way | undefined, engine: Engine | undefined

const ask = (what: Asked['what'], name = ''): unknown => {
  const { port, shared } = way!, flag = new Int32Array(shared)
  Atomics.store(flag, 0, 0)
  port.postMessage({ what, name } satisfies Asked)
  Atomics.wait(flag, 0, 0)
  const answer = receiveMessageOnPort(port as never)!.message as Gave
  if ('failed' in answer) throw new Error(answer.failed)
  return answer.gave
}
const readOf = (plain: Plain): Read => {
  const read = new Map<string, ReadComponent | undefined>()
  return {
    ...plain,
    component: name => { if (!read.has(name)) read.set(name, ask('component', name) as ReadComponent | undefined); return read.get(name) },
    file: async name => ask('file', name) as Uint8Array,
    get written() { return ask('written') as readonly Line[] },
    get requested() { return ask('requested') as Read['requested'] },
  }
}
const carry = async ({ does, read: plain, with: sent }: Call): Promise<unknown> => {
  const read = plain && readOf(plain)
  if (does === 'start') {
    const { engine: code } = await import(way!.path) as { readonly engine?: EngineCode }
    if (code === undefined) throw new Error('its engine.ts exports no "engine"')
    const started = await code(read!)
    if (isRefusal(started)) return started
    engine = started
    return Object.keys(started)
  }
  return does === 'compute' ? engine!.compute(sent as number, read!) : does === 'carryOut' ? engine!.carryOut!(sent as Requested, read!)
    : does === 'carries' ? engine!.carries!(read!) : engine!.end!()
}
self.onmessage = async ({ data }: MessageEvent<Way | Call>) => {
  if ('path' in data) { way = data; return }
  let gave: Gave
  try { gave = { gave: await carry(data) } } catch (failure) { gave = { failed: failure instanceof Error ? failure.message : String(failure) } }
  postMessage(gave)
}
