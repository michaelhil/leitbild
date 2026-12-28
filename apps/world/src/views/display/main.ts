// The page of a display. Its address says a session, the display's component and a role to take: it then shows that one display and nothing
// else, for a frame of any size. With no session it stands in a frame of the page of a session, which sends what to draw. The drawing's
// symbols are of a library with a licence of its own (AGPL): they are loaded in this page only, never in the page around it.
import { mount } from 'svelte'
import '../../ui/embed/embed.css'
import { dressed, entered } from '../entered.ts'
import { readAddress } from '../scenario/address.ts'
import FramedDrawing from './FramedDrawing.svelte'
import OneDisplay from './OneDisplay.svelte'

const target = document.getElementById('view')
if (target === null) throw new Error('the page has no place for the drawing')
dressed()
const dark = matchMedia('(prefers-color-scheme: dark)'), { session, component, roles: [role], theme } = readAddress(location.search)
const dress = (): void => { const is = theme === undefined ? dark.matches : theme === 'dark'; document.documentElement.classList.toggle('dark', is); document.documentElement.dataset.obcTheme = is ? 'dusk' : 'day' }
dress()
dark.addEventListener('change', dress)
if (session !== undefined) {
  const { client, screen } = await entered(target, target.dataset, true)
  mount(OneDisplay, { target, props: { client, screen, at: { session, component, role } } })
} else if (window.parent === window) target.textContent = 'This page is shown inside the page of a session, or at an address that says a session, a component and a role.'
else mount(FramedDrawing, { target })
