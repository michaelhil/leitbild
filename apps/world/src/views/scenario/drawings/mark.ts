// The plain mark: a round disc with a symbol, the component's name or label, a pointer and a way, each as drawing.ts says, and the sign
// and the colour of its state, and around it a ring in the colour of its side. One that is off is hollow and struck through, and one with alarms has a ring and their number, whatever a
// list of alarms folds. A component whose definition has no visual for the map gets a small disc with no symbol.
import { Marker } from '@shared/map'
import { nameOn } from '../fan.ts'
import { glide } from '../glide.ts'
import { alarmedInWords } from '../../at-a-glance.ts'
import type { DrawingCode } from '../../drawing.ts'
import { sideOf, stateOf } from '../states.ts'
import { isAreaIn, onwardIn } from '../shown.ts'
import { wayOn } from '../way.ts'

const COLOUR = '#475467'
/** All symbols lie in one large file, so it is read once, and only when a mark is drawn. */
let read: Promise<ReadonlyMap<string, string>> | undefined
const symbols = () => (read ??= import('../../../core/map-symbols/catalog.json').then(({ default: { icons } }) => new Map(icons.map(icon => [icon.id, icon.body]))))

export const draw: DrawingCode = (ground, chosen) => {
  const mark = document.createElement('button'), marker = new Marker({ element: mark }), way = wayOn(ground), onwards = wayOn(ground, 'not worked out'), glides = glide(at => marker.setLngLat([at.lon, at.lat]))
  mark.className = 'mark', mark.type = 'button'
  mark.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg><span></span><i hidden></i><b hidden></b><em class="sign" aria-hidden="true" hidden></em>'
  mark.addEventListener('click', chosen)
  const symbol = mark.querySelector('svg')!, label = mark.querySelector('span')!, pointer = mark.querySelector('i')!, alarms = mark.querySelector('b')!, sign = mark.querySelector('em')!
  let on = false, drawn: string | undefined
  return {
    show: (shown, pointed) => {
      const { name, visual, follows, at, means, off, alarmed } = shown, state = stateOf(shown), side = sideOf(shown), { heading, line, onward, colour: hue = state?.colour ?? visual.colour, symbol: icon = visual.symbol } = follows, colour = typeof hue === 'string' ? hue : COLOUR
      if (at !== undefined) glides.to(at)
      if (at !== undefined && !on) marker.addTo(ground.map), on = true
      if (at === undefined && on) marker.remove(), on = false
      if (typeof icon === 'string' && icon !== drawn) drawn = icon, void symbols().then(all => { if (drawn === icon) symbol.innerHTML = all.get(icon) ?? '' })
      mark.classList.toggle('small', icon === undefined)
      mark.classList.toggle('pointed', pointed)
      mark.classList.toggle('off', off !== undefined)
      mark.dataset.alarm = alarmed?.priority ?? '', alarms.hidden = alarmed === undefined, alarms.textContent = String(alarmed?.count ?? '')
      mark.classList.toggle('over', state?.over === true)
      sign.hidden = state === undefined, sign.textContent = state?.sign ?? '', sign.style.setProperty('--state', state?.colour ?? '')
      mark.classList.toggle('sided', side !== undefined), mark.style.setProperty('--side', side?.colour ?? '')
      const called = side === undefined ? name : `${name}, ${side.side}`
      mark.setAttribute('aria-label', state === undefined ? called : `${called}: ${state.says}`), mark.title = [...(side === undefined ? [] : [`Side: ${side.side}.`]), ...(state === undefined ? [] : [`${state.says}.`]), ...(off === undefined ? [] : [`${off}.`]), ...(alarmed === undefined ? [] : [alarmedInWords(alarmed)]), means].join(' ')
      label.textContent = nameOn(shown)
      mark.style.setProperty('--mark', colour)
      pointer.hidden = typeof heading !== 'number'
      if (typeof heading === 'number') pointer.style.transform = `rotate(${heading}deg)`
      way.show(line, colour, visual.filled === true && isAreaIn(line)), onwards.show(onwardIn(onward), colour)
    },
    aside: aside => {
      const [x, y] = aside?.by ?? [0, 0]
      mark.style.translate = x === 0 && y === 0 ? '' : `${x}px ${y}px`
      mark.classList.toggle('away', aside?.away === true)
      mark.dataset.name = aside?.label ?? 'above'
    },
    dot: is => { mark.classList.toggle('dot', is) },
    takeAway: () => { glides.end(); way.takeAway(); onwards.takeAway(); marker.remove() },
  }
}
