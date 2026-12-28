// The one page for any scenario. What it shows of a component is said in that component's definition, and code for it is found by name.
import 'maplibre-gl/dist/maplibre-gl.css'
import { mount } from 'svelte'
import { asksInside } from '@leitbild/view'
import { entered, isDark } from '../entered.ts'
import { readAddress } from './address.ts'
import { aisAt } from './ais.ts'
import { groundAt } from './ground.ts'
import './page.css'
import ScenarioPage from './ScenarioPage.svelte'

const target = document.getElementById('view'), { ais, map } = target?.dataset ?? {}
if (target === null || ais === undefined || map === undefined) throw new Error('the page does not say where AIs are asked in, or which map it draws on')
const ground = groundAt(map, fetch, isDark()), { client, ask } = await entered(target, target.dataset)
mount(ScenarioPage, { target, props: { client, ais: aisAt(ais, ask), ground: await ground, address: readAddress(location.search), inside: asksInside(window) } })
