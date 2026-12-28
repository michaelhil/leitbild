// The 3D view of a session: it holds looks open and draws what they tell, and passes on what hands do as a request held open (107).
// Nothing in it computes where anything is. What it draws of a component is said in that component's visual "3d" (visual.ts).
import 'maplibre-gl/dist/maplibre-gl.css'
import { mount } from 'svelte'
import { createClient } from '../client.ts'
import { ofThisProgram, overTheNet } from '../over-the-net.ts'
import { addressOf, readAddress } from '../scenario/address.ts'
import { groundAt } from '../scenario/ground.ts'
import '../scenario/page.css'
import SessionList from '../scenario/SessionList.svelte'
import View3d from './View3d.svelte'

const target = document.getElementById('view'), { lettingIn, messages, map } = target?.dataset ?? {}
if (target === null || lettingIn === undefined || messages === undefined || map === undefined) throw new Error('the page does not say where it is let in, where messages go, or which map it draws on')
// Before the first message the agent is let in: its browser then holds the proof of who it is (83).
const letIn = await fetch(lettingIn, { method: 'POST' }).then(back => back.json(), () => undefined) as { readonly done?: boolean; readonly why?: string } | undefined
if (letIn?.done !== true) { target.textContent = letIn?.why ?? 'Nobody here lets you in now. Load the page again later.'; throw new Error('not let in') }
const client = createClient({ transport: overTheNet(new URL(messages, location.href).href), ...ofThisProgram }), { session, roles, scenario } = readAddress(location.search)
if (session === undefined) mount(SessionList, { target, props: { client, scenario, goes: (name: string) => { location.search = addressOf(name) } } })
else mount(View3d, { target, props: { client, session: client.session(session), from: roles, ground: await groundAt(map) } })
