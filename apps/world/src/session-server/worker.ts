// The other side of `in-worker.ts`: it holds the engines of one session that have the same code, calls them, and waits where one reads.

import { receiveMessageOnPort } from 'node:worker_threads'
import { type Engine, type EngineCode, type Line, type Read, type ReadComponent, type Requested, isRefusal } from '@leitbild/scenario'
import { BY_SERVER, type ByServer } from '../engines/ask-files.ts'
import type { Asked, Call, Gave, Plain, Way, Whose } from './in-worker.ts'

type Here = {
  readonly way: Way; engine?: Engine
  /** Of each component what was read last: where its variables, their sorts or its parameters are not sent, they are the same data. */
  readonly last: Map<string, ReadComponent>
}
const engines = new Map<number, Here>()
const componentOf = (here: Here, name: string): ReadComponent | undefined => {
  const { last } = here, sent = ask(here, { what: 'component', name }) as Partial<ReadComponent> | undefined
  if (sent === undefined) { last.delete(name); return undefined }
  const was = last.get(name), one = { ...(was && { variables: was.variables, sorts: was.sorts, parameters: was.parameters }), ...sent } as ReadComponent
  last.set(name, one)
  return one
}

const ask = ({ way: { port, shared } }: Here, asked: Asked): unknown => {
  const flag = new Int32Array(shared)
  Atomics.store(flag, 0, 0)
  port.postMessage(asked)
  // The other side sets the flag and then wakes: that sign, late, can wake the wait for the next answer. Only the flag says that one is there.
  while (Atomics.load(flag, 0) === 0) Atomics.wait(flag, 0, 0)
  const answer = receiveMessageOnPort(port as never)!.message as Gave
  if ('failed' in answer) throw new Error(answer.failed)
  return answer.gave
}
const readOf = (here: Here, plain: Plain): Read & ByServer => {
  const read = new Map<string, ReadComponent | undefined>(), { programFile: file, ...more } = plain
  return {
    ...more,
    ...(file === undefined ? {} : { program: Object.assign(async (which?: string, sent?: readonly string[]) => {
      ask(here, { what: 'program', which, sent })
      return { file, send: async (bytes: Uint8Array) => void ask(here, { what: 'send', bytes }), next: async () => ask(here, { what: 'next' }) as Uint8Array | undefined }
    }, { file, read: async (name: string) => ask(here, { what: 'program file', name }) as Uint8Array }) } satisfies Pick<Read, 'program'>),
    component: name => { if (!read.has(name)) read.set(name, componentOf(here, name)); return read.get(name) },
    file: async (name, from, to) => ask(here, { what: 'file', name, from, to }) as Uint8Array,
    [BY_SERVER]: async asked => ask(here, { what: 'of its files', asked }) as object,
    get written() { return ask(here, { what: 'written' }) as readonly Line[] },
    get requested() { return ask(here, { what: 'requested' }) as Read['requested'] },
  }
}
const carry = async (here: Here, { does, read: plain, with: sent }: Call): Promise<unknown> => {
  const read = plain && readOf(here, plain)
  if (does === 'start') {
    const { engine: code } = await import(here.way.path) as { readonly engine?: EngineCode }
    if (code === undefined) throw new Error('its engine.ts exports no "engine"')
    const started = await code(read!)
    if (isRefusal(started)) return started
    here.engine = started
    return Object.keys(started)
  }
  const engine = here.engine!
  return does === 'compute' ? engine.compute(sent as number, read!) : does === 'carryOut' ? engine.carryOut!(sent as Requested, read!)
    : does === 'carries' ? engine.carries!(read!) : engine.end!()
}
self.onmessage = async ({ data }: MessageEvent<(Way | Call) & Whose>) => {
  const { id } = data
  if ('path' in data) { engines.set(id, { way: data, last: new Map() }); return }
  if (data.does === 'leave') { engines.delete(id); return }
  let gave: Gave
  try { gave = { gave: await carry(engines.get(id)!, data) } } catch (failure) { gave = { failed: failure instanceof Error ? failure.message : String(failure) } }
  postMessage({ ...gave, id } satisfies Gave & Whose)
}
