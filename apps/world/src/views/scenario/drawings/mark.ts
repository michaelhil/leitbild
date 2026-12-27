// The plain mark: a round disc with a symbol, the component's name or label, a pointer and a way, each as drawing.ts says. A component
// whose definition has no visual for the map gets a small disc with no symbol.
import { Marker } from '@shared/map'
import { nameOn } from '../fan.ts'
import { glide } from '../glide.ts'
import type { DrawingCode } from '../../drawing.ts'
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
  let on = false, drawn: string | undefined
  return {
    show: (shown, pointed) => {
      const { name, visual, follows, at, means } = shown, { heading, line, colour: hue = visual.colour, symbol: sign = visual.symbol } = follows, colour = typeof hue === 'string' ? hue : COLOUR
      if (at !== undefined) glides.to(at)
      if (at !== undefined && !on) marker.addTo(ground.map), on = true
      if (at === undefined && on) marker.remove(), on = false
      if (typeof sign === 'string' && sign !== drawn) drawn = sign, void symbols().then(all => { if (drawn === sign) symbol.innerHTML = all.get(sign) ?? '' })
      mark.classList.toggle('small', sign === undefined)
      mark.classList.toggle('pointed', pointed)
      mark.setAttribute('aria-label', name), mark.title = means
      label.textContent = nameOn(shown)
      mark.style.setProperty('--mark', colour)
      pointer.hidden = typeof heading !== 'number'
      if (typeof heading === 'number') pointer.style.transform = `rotate(${heading}deg)`
      way.show(line, colour)
    },
    aside: aside => {
      const [x, y] = aside?.by ?? [0, 0]
      mark.style.translate = x === 0 && y === 0 ? '' : `${x}px ${y}px`
      mark.classList.toggle('away', aside?.away === true)
      mark.dataset.name = aside?.label ?? 'above'
    },
    takeAway: () => { glides.end(); way.takeAway(); marker.remove() },
  }
}
