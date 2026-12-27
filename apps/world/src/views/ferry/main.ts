// The map page of the ferry. Its address says the session (?session=…); with none, the page lists yours and starts one.
import 'maplibre-gl/dist/maplibre-gl.css'
import { mount } from 'svelte'
import { createClient } from '../client.ts'
import { ofThisProgram, overTheNet } from '../over-the-net.ts'
import './ferry.css'
import FerryPage from './FerryPage.svelte'

const target = document.getElementById('view'), messages = target?.dataset.messages, map = target?.dataset.map
if (target === null || messages === undefined || map === undefined) throw new Error('the page does not say where messages go, or which map it draws on')
const client = createClient({ transport: overTheNet(new URL(messages, location.href).href), ...ofThisProgram })
mount(FerryPage, { target, props: { client, map, session: new URLSearchParams(location.search).get('session') ?? undefined, scenario: new URLSearchParams(location.search).get('scenario') ?? '' } })
