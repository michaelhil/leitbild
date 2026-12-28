// The 3D view of a session: it holds looks open and draws what they tell, and passes on what hands do as a request held open (107).
// Nothing in it computes where anything is. What it draws of a component is said in that component's visual "3d" (visual.ts).
import 'maplibre-gl/dist/maplibre-gl.css'
import { mount } from 'svelte'
import { entered, isDark } from '../entered.ts'
import { addressOf, readAddress, themeHere } from '../scenario/address.ts'
import { groundAt } from '../scenario/ground.ts'
import '../scenario/page.css'
import SessionList from '../scenario/SessionList.svelte'
import View3d from './View3d.svelte'

const target = document.getElementById('view'), { map } = target?.dataset ?? {}
if (target === null || map === undefined) throw new Error('the page does not say which map it draws on')
const { client, screen } = await entered(target, target.dataset, true), { session, roles, scenario, component } = readAddress(location.search)
if (session === undefined) mount(SessionList, { target, props: { client, scenario, goes: (name: string) => { location.search = addressOf(name, [], themeHere()) } } })
else mount(View3d, { target, props: { client, screen, session: client.session(session), from: roles, component, ground: await groundAt(map, fetch, isDark()) } })
