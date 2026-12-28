// Sets the marks on the map aside as fan.ts says, and draws the counts: a button that opens those behind it, and folds them again.
import { type MapLibreMap, Marker } from '@shared/map'
import { rankOf } from '../at-a-glance.ts'
import type { Drawing, Shown } from '../drawing.ts'
import { type Count, type Lies, fan, nameOn } from './fan.ts'

export type ToLay = { readonly shown: Shown; readonly drawing: Drawing; readonly pointed: boolean }
export type Asides = { lay(all: readonly ToLay[]): void; end(): void }
const FULL = 34, SMALL = 16

export const createAsides = (map: MapLibreMap): Asides => {
  const open = new Set<string>(), counts = new Map<string, { readonly marker: Marker; readonly button: HTMLButtonElement; count: Count }>()
  let last: readonly ToLay[] = []
  const countAt = (at: string, count: Count): void => {
    const has = counts.get(at)
    if (has !== undefined) { has.count = count; return }
    const button = document.createElement('button'), made = { marker: new Marker({ element: button }), button, count }
    button.className = 'mark count', button.type = 'button'
    button.addEventListener('click', () => {
      const { names, open: isOpen } = made.count
      for (const name of names) if (isOpen) open.delete(name); else open.add(name)
      lay(last)
    })
    counts.set(at, made)
  }
  const lay = (all: readonly ToLay[]): void => {
    last = all
    const lying = all.flatMap(({ shown, drawing, pointed }): Lies[] => {
      if (shown.at === undefined || drawing.aside === undefined) return []
      const { x, y } = map.project([shown.at.lon, shown.at.lat])
      return [{ name: shown.name, label: nameOn(shown), x, y, size: (shown.follows.symbol ?? shown.visual.symbol) === undefined ? SMALL : FULL, pointed }]
    })
    const { clientWidth: wide, clientHeight: high } = map.getContainer(), fanned = fan(lying, open, { wide, high }), byName = new Map(all.map(one => [one.shown.name, one]))
    for (const { shown, drawing } of all) drawing.aside?.(fanned.marks.get(shown.name))
    const now = new Set(fanned.counts.map(({ at }) => at))
    for (const [at, { marker }] of counts) if (!now.has(at)) marker.remove(), counts.delete(at)
    for (const count of fanned.counts) {
      const place = byName.get(count.at)?.shown.at
      if (place === undefined) continue
      countAt(count.at, count)
      const { marker, button } = counts.get(count.at)!, called = count.names.map(name => { const one = byName.get(name); return one === undefined ? name : nameOn(one.shown) })
      marker.setLngLat([place.lon, place.lat]).addTo(map)
      button.style.translate = `${count.by[0]}px ${count.by[1]}px`
      button.textContent = count.open ? '−' : `+${count.names.length}`
      // What stands in alarm behind it is seen on it.
      button.dataset.alarm = count.open ? '' : count.names.map(name => byName.get(name)?.shown.alarmed?.priority ?? '').reduce((a, b) => (rankOf(b) > rankOf(a) ? b : a), '')
      button.title = count.open ? 'Fold them again' : called.join(', ')
      button.setAttribute('aria-expanded', String(count.open)), button.setAttribute('aria-label', count.open ? `Fold ${count.names.length} at this place` : `${count.names.length} more at this place: ${called.join(', ')}`)
    }
  }
  return { lay, end: () => { for (const { marker } of counts.values()) marker.remove(); counts.clear() } }
}
