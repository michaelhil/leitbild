// The page of the map alone. Its address says a session, a role to take, and, if it is to open over one, a component.
import 'maplibre-gl/dist/maplibre-gl.css'
import { mount } from 'svelte'
import { entered, isDark } from '../entered.ts'
import { readAddress } from '../scenario/address.ts'
import { groundAt } from '../scenario/ground.ts'
import '../scenario/page.css'
import MapAlone from './MapAlone.svelte'

const target = document.getElementById('view'), { map } = target?.dataset ?? {}
if (target === null || map === undefined) throw new Error('the page does not say which map it draws on')
const ground = groundAt(map, fetch, isDark()), { client, screen } = await entered(target, target.dataset, true), { session, component, roles: [role] } = readAddress(location.search)
mount(MapAlone, { target, props: { client, screen, ground: await ground, at: { session, component, role } } })
