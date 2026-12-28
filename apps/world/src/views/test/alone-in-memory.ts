// What the tests of the views that stand alone share: a view opened by an address, on a session in memory, by any person.
import type { LookMessage, Message, RequestMessage, Session } from '@leitbild/scenario'
import { type Transport, createClient } from '@leitbild/view'
import type { store } from '../../engines/plant/test/definitions.ts'
import { type Alone, type Showing, type Sort, openAlone } from '../alone.ts'

export const aloneOn = (session: Session, definitions: Awaited<ReturnType<typeof store>>['definitions']) => {
  let names = 0
  /** The way to the session, for one person. `looks`: at what a look was held open. */
  const transport = (person: string, looks: string[]): Transport => ({
    send: async (message: Message) => {
      if (message.do === 'look at definitions') return { done: true, seen: (await definitions.read(message.name!))! }
      if (message.do === 'request') { const { do: _, session: __, ...asked } = message as RequestMessage; return session.request(person, asked) }
      if (message.do === 'look') { const { do: _, session: __, ...asked } = message as LookMessage; return session.look(person, asked as Parameters<typeof session.look>[1]) }
      throw new Error(`not needed here: ${message.do}`)
    },
    open: (message, told) => {
      const { do: _, session: __, ...asked } = message as LookMessage, closes = new AbortController()
      looks.push(asked.component!)
      void session.look(person, { ...asked, open: true } as Parameters<typeof session.look>[1], told, closes.signal).then(told)
      return { send: () => undefined, close: () => closes.abort() }
    },
  })
  const opened = async (sort: Sort, component: string | undefined, role: string | undefined, person = 'person two', clock?: () => number) => {
    const looks: string[] = [], told: Alone[] = [], client = createClient({ transport: transport(person, looks), wait: () => new Promise(() => undefined), newName: () => `name-${names += 1}` })
    let first = (): void => undefined
    const came = new Promise<void>(resolve => { first = resolve }), one = openAlone(client, { session: 'try-1', component, role }, sort, now => { told.push(now); first() }, undefined, clock)
    await came
    const last = (): Alone => told.at(-1)!
    return { client, looks, close: one.close, last, shows: (): Showing => { const now = last(); if ('why' in now) throw new Error(now.why); return now } }
  }
  const why = async (...asked: Parameters<typeof opened>): Promise<string | undefined> => { const { last, close } = await opened(...asked), now = last(); close(); return 'why' in now ? now.why : undefined }
  return { opened, why }
}
