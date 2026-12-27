// The plain mark: a round disc in the colour of the visual, with the symbol it names, and the component's name.
import { Marker } from '@shared/map'
import symbols from '../../../core/map-symbols/common.json'
import { glide } from '../glide.ts'
import type { Drawing, DrawingCode, Ground } from '../map.ts'

export const draw: DrawingCode = (ground, chosen) => markOn(ground, chosen)
/** The mark, with its place in the page, for a drawing that adds to it. */
export const markOn = ({ map }: Ground, chosen: () => void): Drawing & { readonly mark: HTMLElement } => {
  const mark = document.createElement('button'), marker = new Marker({ element: mark }), glides = glide(at => marker.setLngLat([at.lon, at.lat]))
  mark.className = 'mark', mark.type = 'button'
  mark.addEventListener('click', chosen)
  let on = false
  return {
    mark,
    show: ({ name, visual, at }) => {
      const symbol = typeof visual.symbol === 'string' && Object.hasOwn(symbols, visual.symbol) ? symbols[visual.symbol as keyof typeof symbols] : ''
      if (!on) {
        mark.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbol}</svg><span></span>`)
        mark.querySelector('span')!.textContent = name.slice(name.lastIndexOf('/') + 1)
      }
      if (typeof visual.colour === 'string') mark.style.setProperty('--mark', visual.colour)
      glides.to(at)
      if (!on) marker.addTo(map), on = true
    },
    takeAway: () => { glides.end(); marker.remove() },
  }
}
