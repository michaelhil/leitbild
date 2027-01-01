// The page of the scenarios. Its address says what it shows (address.ts): the list, one scenario, one session, all that is one's own, the limits, or the guide.
import { mount } from 'svelte'
import { AWAY, AWAY_WITH_NONE, askingWith, letIn, ofThisProgram, pageIn, untilAnswered } from '@leitbild/view'
import { readAddress, themeIn } from './address.ts'
import { conversationsAt } from './conversations.ts'
import { givesProofs, isFrameIn } from './for-frames.ts'
import { createMessages, refusedBy } from './messages.ts'
import { type Holds, holdsNothing } from './account.ts'
import './page.css'
import ScenarioPage from './ScenarioPage.svelte'

const target = document.getElementById('page'), { lettingIn, messages, conversations, ais, guide, view, view3d, norway, tools } = target?.dataset ?? {}
if (target === null || lettingIn === undefined || messages === undefined || conversations === undefined || ais === undefined || guide === undefined || view === undefined || view3d === undefined) throw new Error('the page does not say where it is let in, where messages go, where the assistant is asked, where the guide lies, or which views it opens')
const theme = themeIn(location.search)
if (theme !== undefined) document.documentElement.dataset.theme = theme
// Before the first message the visitor is let in (83): the browser then holds the proof of who it is, or the page does, in a frame of another site.
// While the server is away the page says so, and comes again by itself.
const address = readAddress(location.search), words = address.session === undefined ? AWAY_WITH_NONE : AWAY
const its = await untilAnswered(() => letIn(lettingIn, pageIn(window)), { wait: ofThisProgram.wait, away: is => { target.textContent = is ? words : '' } })
if (!its.done) { target.textContent = refusedBy(its); throw new Error('not let in') }
// A page of another site in a frame here is the same person: this page can say so only where its browser holds the proof.
if (its.held === undefined) {
  const gives = givesProofs({ lettingIn, isFrame: isFrameIn(document) })
  window.addEventListener('message', heard => void gives(heard))
}
// Where somebody signs in or out, every other page of this site in this browser is of somebody else now: it loads again.
const others = its.held === undefined && 'BroadcastChannel' in window ? new BroadcastChannel('who is here') : undefined
if (others !== undefined) others.onmessage = () => location.reload()
const holds = ((): Holds => { try { return window.sessionStorage } catch { return holdsNothing } })()
const ask = askingWith(its.held), post = async (text: string): Promise<string> => (await ask(messages, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text })).text()
let says: (words: string | undefined) => void = () => undefined
const again = { wait: ofThisProgram.wait, away: (is: boolean) => says(is ? words : undefined) }
mount(ScenarioPage, { target, props: { messages: createMessages(post, again), conversations: conversationsAt(conversations, ask), hearsAway: (hear: typeof says) => { says = hear }, address, views: { ordinary: view, in3d: view3d }, norway, showsInside: its.held === undefined, guide, lettingIn, tools, ask, ais, holds, isSignedOut: its['signed out'] === true, tellsOthers: () => others?.postMessage('somebody else') } })
