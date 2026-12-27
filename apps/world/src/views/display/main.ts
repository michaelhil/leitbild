// The page of a drawing. It stands in a frame of the page of a session, which sends it what to draw and what is read now. The drawing's
// symbols are of a library with a licence of its own (AGPL): they are loaded in this page only, never in the page around it.
import { mount } from 'svelte'
import '../../ui/embed/embed.css'
import Drawing from './Drawing.svelte'

const target = document.getElementById('view')
if (target === null) throw new Error('the page has no place for the drawing')
const dark = matchMedia('(prefers-color-scheme: dark)'), dress = (): void => { document.documentElement.classList.toggle('dark', dark.matches); document.documentElement.dataset.obcTheme = dark.matches ? 'dusk' : 'day' }
dress()
dark.addEventListener('change', dress)
if (window.parent === window) target.textContent = 'This page is shown inside the page of a session.'
else mount(Drawing, { target })
