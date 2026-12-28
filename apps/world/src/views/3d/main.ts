// The 3D view of a session: it holds looks open and draws what they tell, and passes on what hands do as a request held open (107).
// Nothing in it computes where anything is. What it draws of a component is said in that component's visual "3d" (visual.ts).
import 'maplibre-gl/dist/maplibre-gl.css'
import { mount } from 'svelte'
import { entered } from '../entered.ts'
import { addressOf, readAddress } from '../scenario/address.ts'
import { groundAt } from '../scenario/ground.ts'
import '../scenario/page.css'
import SessionList from '../scenario/SessionList.svelte'
import View3d from './View3d.svelte'

const target = document.getElementById('view'), { map } = target?.dataset ?? {}
if (target === null || map === undefined) throw new Error('the page does not say which map it draws on')
const { client } = await entered(target, target.dataset), { session, roles, scenario, component } = readAddress(location.search)
if (session === undefined) mount(SessionList, { target, props: { client, scenario, goes: (name: string) => { location.search = addressOf(name) } } })
else mount(View3d, { target, props: { client, session: client.session(session), from: roles, component, ground: await groundAt(map) } })
