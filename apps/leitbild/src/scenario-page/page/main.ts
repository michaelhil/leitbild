// The page of the scenarios. Its address says what it shows (address.ts): the list, one scenario, one session, or the guide.
import { mount } from 'svelte'
import { askingWith, letIn, pageIn } from '@leitbild/view'
import { readAddress } from './address.ts'
import { createMessages, refusedBy } from './messages.ts'
import './page.css'
import ScenarioPage from './ScenarioPage.svelte'

const target = document.getElementById('page'), { lettingIn, messages, guide, view } = target?.dataset ?? {}
if (target === null || lettingIn === undefined || messages === undefined || guide === undefined || view === undefined) throw new Error('the page does not say where it is let in, where messages go, where the guide lies, or which view it opens')
// Before the first message the visitor is let in (83): the browser then holds the proof of who it is, or the page does, in a frame of another site.
const its = await letIn(lettingIn, pageIn(window))
if (!its.done) { target.textContent = refusedBy(its); throw new Error('not let in') }
const ask = askingWith(its.proof), post = async (text: string): Promise<string> => (await ask(messages, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text })).text()
mount(ScenarioPage, { target, props: { messages: createMessages(post), address: readAddress(location.search), view, guide, lettingIn, ask } })
