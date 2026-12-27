// The page of the scenarios. Its address says what it shows (address.ts): the list, one scenario, one session, or the guide.
import { mount } from 'svelte'
import { readAddress } from './address.ts'
import { createMessages } from './messages.ts'
import './page.css'
import ScenarioPage from './ScenarioPage.svelte'

const target = document.getElementById('page'), { lettingIn, messages, guide, view } = target?.dataset ?? {}
if (target === null || lettingIn === undefined || messages === undefined || guide === undefined || view === undefined) throw new Error('the page does not say where it is let in, where messages go, where the guide lies, or which view it opens')
// Before the first message the visitor is let in: the browser then holds the proof of who it is (83).
const letIn = await fetch(lettingIn, { method: 'POST' }).then(back => back.json(), () => undefined) as { readonly done?: boolean; readonly why?: string; readonly name?: string } | undefined
if (letIn?.done !== true || letIn.name === undefined) { target.textContent = letIn?.why ?? 'Nobody here lets you in now. Load the page again later.'; throw new Error('not let in') }
const post = async (text: string): Promise<string> => (await fetch(messages, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text })).text()
mount(ScenarioPage, { target, props: { messages: createMessages(post), address: readAddress(location.search), view, guide, lettingIn, agent: letIn.name } })
