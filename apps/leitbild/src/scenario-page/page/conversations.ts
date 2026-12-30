// A person's conversations with the assistant, as a page asks for them: beside a session, or outside of any. The form is that of
// `apps/agents/src/conversation/form.ts`. Where nobody answers at the address, `all` is undefined, and a page shows no such part.
import type { Refused } from '@leitbild/scenario'

export type Said = {
  readonly n: number; readonly by: 'person' | 'assistant'; readonly words: string; readonly at: string; readonly session?: string; readonly read?: readonly string[]; readonly failed?: string
  readonly requested?: readonly { readonly session: string; readonly component: string; readonly action: string; readonly done: boolean; readonly why?: string; readonly card?: string }[]
}
/** `session`: the one it began with, to which it belongs. */
export type Listed = { readonly name: string; readonly title: string; readonly is: 'waiting' | 'answering' | 'unanswered'; readonly at: string; readonly n: number; readonly session?: string }
export type Conversation = Listed & { readonly said: readonly Said[] }
type Answer<T> = Promise<({ readonly done: true } & T) | Refused>

const AWAY: Refused = { done: false, because: 'server', why: 'The assistant does not answer.', instead: 'Ask again later.' }
export const conversationsAt = (address: string, ask: (address: string, how?: RequestInit) => Promise<Response> = fetch) => {
  const send = async <T>(method: string, sent?: object, query = ''): Answer<T> => {
    const said = await ask(`${address}${query}`, { method, ...(sent === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(sent) }) }).then(back => back.json()).catch(() => undefined) as { readonly done?: unknown } | undefined
    return typeof said?.done === 'boolean' ? said as { readonly done: true } & T : AWAY
  }
  return {
    all: async (): Promise<readonly Listed[] | undefined> => { const said = await send<{ readonly conversations: readonly Listed[] }>('GET'); return said.done ? said.conversations : undefined },
    /** What was said after number `since`. To be asked again as long as `is` says "answering". */
    read: (name: string, since = 0): Answer<{ readonly conversation: Conversation }> => send('GET', undefined, `?${new URLSearchParams({ name, since: String(since) })}`),
    /** With no name it begins a conversation. With a session the assistant takes its place there for this one answer. */
    say: (words: string, more: { readonly name?: string; readonly session?: string } = {}): Answer<{ readonly conversation: Conversation }> => send('POST', { words, ...more }),
    end: (name: string): Answer<object> => send('DELETE', { name }),
  }
}
