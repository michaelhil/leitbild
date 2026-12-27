// The one page for any scenario. What it shows of a component is said in that component's definition, and code for it is found by name.
import 'maplibre-gl/dist/maplibre-gl.css'
import { mount } from 'svelte'
import { createClient } from '../client.ts'
import { ofThisProgram, overTheNet } from '../over-the-net.ts'
import { readAddress } from './address.ts'
import { aisAt } from './ais.ts'
import { groundAt } from './ground.ts'
import './page.css'
import ScenarioPage from './ScenarioPage.svelte'

const target = document.getElementById('view'), { lettingIn, messages, ais, map } = target?.dataset ?? {}
if (target === null || lettingIn === undefined || messages === undefined || ais === undefined || map === undefined) throw new Error('the page does not say where it is let in, where messages go, where AIs are asked in, or which map it draws on')
// Before the first message the agent is let in: its browser then holds the proof of who it is, and each visit makes that hold longer (83).
const ground = groundAt(map), letIn = await fetch(lettingIn, { method: 'POST' }).then(back => back.json(), () => undefined) as { readonly done?: boolean; readonly why?: string } | undefined
if (letIn?.done !== true) { target.textContent = letIn?.why ?? 'Nobody here lets you in now. Load the page again later.'; throw new Error('not let in') }
const client = createClient({ transport: overTheNet(new URL(messages, location.href).href), ...ofThisProgram })
mount(ScenarioPage, { target, props: { client, ais: aisAt(ais), ground: await ground, address: readAddress(location.search) } })
