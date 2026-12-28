// How every page of a view begins: it is dressed, it is let in, and has a client that speaks as who came. Where it was not let in, it says why;
// while the server is away it says so and comes again by itself.
import { AWAY, AWAY_WITH_NONE, type Screen, askingWith, createClient, letIn, ofThisProgram, overTheNet, pageIn, renewing, saidBy, screenIn, untilAnswered } from '@leitbild/view'
import { readAddress } from './scenario/address.ts'

/** Dark where the address says so, also on a system that is light; else as the system is. */
export const dressed = (): void => { const { theme } = readAddress(location.search); if (theme !== undefined) document.documentElement.dataset.theme = theme }

/** Whether the page is dark now. */
export const isDark = (): boolean => { const { theme } = readAddress(location.search); return theme === undefined ? matchMedia('(prefers-color-scheme: dark)').matches : theme === 'dark' }

/** `lettingIn` and `messages`: where the page is let in and where its messages go, as its `data-` attributes say. `isScreen`: the view says
 *  how it is to a page of another site that has it in a frame (`screen`), and rests when nobody looks at it there. */
export const entered = async (target: HTMLElement, { lettingIn, messages }: { readonly [name: string]: string | undefined }, isScreen = false) => {
  if (lettingIn === undefined || messages === undefined) throw new Error('the page does not say where it is let in, or where messages go')
  dressed()
  let rests = false, client: ReturnType<typeof createClient> | undefined
  const follows = (): void => { if (rests) client?.rest(); else client?.wake() }
  const { session } = readAddress(location.search), screen: Screen | undefined = isScreen ? screenIn(window, session, is => { rests = is; follows() }) : undefined
  const its = await untilAnswered(() => letIn(lettingIn, pageIn(window)), {
    wait: ofThisProgram.wait, away: is => { target.textContent = !is ? '' : session === undefined ? AWAY_WITH_NONE : AWAY; if (is) screen?.says('waiting') },
  })
  if (!its.done) { target.textContent = saidBy(its); screen?.says('refused', its.why); throw new Error('not let in') }
  client = createClient({ transport: renewing(overTheNet(new URL(messages, location.href).href, its.held?.proof), its.held), ...ofThisProgram })
  follows()
  return { client, ask: askingWith(its.held), screen }
}
