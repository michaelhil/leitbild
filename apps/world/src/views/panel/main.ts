// The page of one component's panel alone. Its address says a session, the component and a role to take.
import { mount } from 'svelte'
import { entered } from '../entered.ts'
import { readAddress } from '../scenario/address.ts'
import '../scenario/page.css'
import PanelAlone from './PanelAlone.svelte'

const target = document.getElementById('view')
if (target === null) throw new Error('the page has no place for the panel')
const { client, screen } = await entered(target, target.dataset, true), { session, component, roles: [role] } = readAddress(location.search)
mount(PanelAlone, { target, props: { client, screen, at: { session, component, role } } })
