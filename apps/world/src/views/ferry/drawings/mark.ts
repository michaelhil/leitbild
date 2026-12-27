// The plain mark: a round disc with the `symbol` and the `colour` the visual names, and the component's name. It follows three
// names under `shows`, where the visual has them: `label`, in place of the name; `heading`, in degrees from true north, as a pointer;
// and `line`, as a way on the map.
import { Marker } from '@shared/map'
import { glide } from '../glide.ts'
import type { DrawingCode } from '../map.ts'
import { wayOn } from '../way.ts'

const COLOUR = '#475467'
/** All symbols lie in one large file, so it is read once, and only when a mark is drawn. */
let read: Promise<ReadonlyMap<string, string>> | undefined
const symbols = () => (read ??= import('../../../core/map-symbols/catalog.json').then(({ default: { icons } }) => new Map(icons.map(icon => [icon.id, icon.body]))))

export const draw: DrawingCode = (ground, chosen) => {
  const mark = document.createElement('button'), marker = new Marker({ element: mark }), way = wayOn(ground), glides = glide(at => marker.setLngLat([at.lon, at.lat]))
  mark.className = 'mark', mark.type = 'button'
  mark.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg><span></span><i hidden></i>'
  mark.addEventListener('click', chosen)
  const symbol = mark.querySelector('svg')!, label = mark.querySelector('span')!, pointer = mark.querySelector('i')!
  let on = false
  return {
    show: ({ name, visual, follows: { label: text, heading, line }, at }) => {
      const colour = typeof visual.colour === 'string' ? visual.colour : COLOUR
      glides.to(at)
      if (!on) {
        void symbols().then(all => { symbol.innerHTML = all.get(String(visual.symbol)) ?? '' })
        marker.addTo(ground.map)
        mark.setAttribute('aria-label', name)
        on = true
      }
      label.textContent = typeof text === 'string' ? text : name.slice(name.lastIndexOf('/') + 1)
      mark.style.setProperty('--mark', colour)
      pointer.hidden = typeof heading !== 'number'
      if (typeof heading === 'number') pointer.style.transform = `rotate(${heading}deg)`
      way.show(line, colour)
    },
    takeAway: () => { glides.end(); way.takeAway(); marker.remove() },
  }
}
