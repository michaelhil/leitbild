// How every page of a view begins: it is let in, and has a client that speaks as who came. Where it was not let in, it says why.
import { askingWith, createClient, letIn, ofThisProgram, overTheNet, pageIn, renewing, saidBy } from '@leitbild/view'

/** `lettingIn` and `messages`: where the page is let in and where its messages go, as its `data-` attributes say. */
export const entered = async (target: HTMLElement, { lettingIn, messages }: { readonly [name: string]: string | undefined }) => {
  if (lettingIn === undefined || messages === undefined) throw new Error('the page does not say where it is let in, or where messages go')
  const its = await letIn(lettingIn, pageIn(window))
  if (!its.done) { target.textContent = saidBy(its); throw new Error('not let in') }
  return { client: createClient({ transport: renewing(overTheNet(new URL(messages, location.href).href, its.held?.proof), its.held), ...ofThisProgram }), ask: askingWith(its.held) }
}
