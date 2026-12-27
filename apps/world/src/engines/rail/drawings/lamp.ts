// A lamp beside a line: a small round mark in the colour that `colours` of the visual has for what the component `says` now. Its label
// is what a hand on it reads, for there are many beside each other.
import { Marker } from '@shared/map'
import type { DrawingCode } from '../../../views/drawing.ts'

export const draw: DrawingCode = (ground, chosen) => {
  const mark = document.createElement('button'), marker = new Marker({ element: mark })
  mark.className = 'mark', mark.type = 'button'
  // Smaller than the page's plain mark, and under the trains.
  Object.assign(mark.style, { width: '13px', height: '13px', borderWidth: '1.5px', zIndex: '0' })
  mark.addEventListener('click', chosen)
  let on = false
  return {
    show: ({ name, visual, follows: { says, label }, at }, pointed) => {
      if (at !== undefined) marker.setLngLat([at.lon, at.lat])
      if (at !== undefined && !on) marker.addTo(ground.map), on = true
      const colour = (visual.colours as { readonly [says: string]: string } | undefined)?.[String(says)], words = `${String(label ?? name)}: ${String(says)}`
      if (colour !== undefined) mark.style.setProperty('--mark', colour)
      mark.title = words, mark.setAttribute('aria-label', words)
      mark.classList.toggle('pointed', pointed)
    },
    takeAway: () => { marker.remove() },
  }
}
