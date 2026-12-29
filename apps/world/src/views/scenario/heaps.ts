// Draws the groups of dots on the map: a disc with a number in place of those that are in it (groups.ts).
import { type MapLibreMap, Marker } from '@shared/map'
import { rankOf } from '../at-a-glance.ts'
import type { ToLay } from './asides.ts'
import { nameOn } from './fan.ts'
import { DEEPEST, type Group, edgesOf, groupsAt, saysOf } from './groups.ts'

export type Heaps = { /** Draws the groups of these dots, and no others. */ lay(dots: readonly ToLay[]): void; end(): void }
/** `nears`: the map is about to be brought nearer by a press. */
export const createHeaps = (map: MapLibreMap, nears: () => void): Heaps => {
  /** By the first of its dots. */
  const drawn = new Map<string, { readonly marker: Marker; readonly button: HTMLButtonElement; group: Group }>()
  const discOf = (first: string, group: Group) => {
    const has = drawn.get(first)
    if (has !== undefined) { has.group = group; return has }
    const button = document.createElement('button'), made = { marker: new Marker({ element: button }), button, group }
    button.className = 'mark heap', button.type = 'button'
    button.addEventListener('click', () => {
      nears()
      const [west, south, east, north] = edgesOf(made.group)
      // All of them at one place: there is nothing between them that could be shown from nearer, but there they stand beside each other.
      const { clientWidth, clientHeight } = map.getContainer()
      map.fitBounds([[west, south], [east, north]], { padding: Math.min(60, clientWidth / 4, clientHeight / 4), maxZoom: DEEPEST })
    })
    drawn.set(first, made)
    return made
  }
  return {
    lay: dots => {
      // What is pointed at is never behind a number.
      const may = new Map(dots.flatMap(one => (one.shown.at === undefined || one.pointed ? [] : [[one.shown.name, one] as const])))
      const groups = groupsAt([...may.values()].map(({ shown: { name, at } }) => ({ name, at: at! })), map.getZoom()), inOne = new Set(groups.flatMap(({ all }) => all.map(({ name }) => name))), now = new Set(groups.map(({ all }) => all[0]!.name))
      for (const { shown: { name }, drawing } of dots) drawing.aside?.(inOne.has(name) ? { by: [0, 0], label: 'none', away: true } : undefined)
      for (const [first, { marker }] of drawn) if (!now.has(first)) marker.remove(), drawn.delete(first)
      for (const group of groups) {
        const { marker, button } = discOf(group.all[0]!.name, group), shown = group.all.map(({ name }) => may.get(name)!.shown), says = saysOf(shown.map(nameOn)), colours = new Set(shown.map(({ visual, follows }) => String(follows.colour ?? visual.colour ?? '')))
        marker.setLngLat([group.at.lon, group.at.lat]).addTo(map)
        button.textContent = String(group.all.length), button.title = says, button.setAttribute('aria-label', says)
        // Of one sort, it has their colour. What stands in alarm among them is seen on it.
        button.style.setProperty('--mark', colours.size === 1 && !colours.has('') ? [...colours][0]! : '')
        button.dataset.alarm = shown.map(({ alarmed }) => alarmed?.priority ?? '').reduce((a, b) => (rankOf(b) > rankOf(a) ? b : a), '')
      }
    },
    end: () => { for (const { marker } of drawn.values()) marker.remove(); drawn.clear() },
  }
}
