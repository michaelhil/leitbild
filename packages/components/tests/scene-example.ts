// The library and the scenes the tests of scene.ts and play.ts share.
import { type Answers, type Offer, type Offered, type Scene } from '../src/index.ts'

const none: Offer = { frames: {}, ports: {} }, ports = (p: Record<string, { count: number }>): Offer => ({ frames: {}, ports: p })
const LIBRARY: Record<string, Offer> = { desk: ports({ power: { count: 2 } }), plant: ports({ out: { count: 1 } }), grid: ports({ in: { count: 1 } }), board: ports({ feed: { count: 4 } }), room: none, wall: none, door: none, building: none, ambulance: none, call: none, tray: none, screen: none, loader: none, heap: none, desk-crew: none }
const SETTINGS: Record<string, Record<string, Offered>> = { ambulance: { colour: { values: ['yellow', 'blue'] }, crew: { allowed: [1, 4] } } }
const TOLD: Record<string, string[]> = { ambulance: ['drive'], loader: ['dig'] }
export const quarry: Scene = {
  format: 'scene/1', id: 'quarry', label: 'Quarry', conditions: {},
  parts: { 'loader-a': { is: 'loader', at: { pos: [10, 0, 0] } }, heap: { is: 'heap', at: { pos: [20, 5, 0] } } },
  events: { shift: { at: 40, do: [{ tell: 'dig', to: 'loader-a' }] }, late: { at: 900, do: [{ remove: ['heap'] }] } },
}
export const app: Answers = {
  offer: is => LIBRARY[is], once: is => is !== 'board', settings: is => SETTINGS[is], tells: is => TOLD[is] ?? [], pluginTells: id => id === 'weather' ? ['clear-up'] : [], scene: is => is === 'quarry' ? quarry : undefined, role: is => is === 'desk-crew',
  condition: (name, v) => name === 'light' || (name === 'weather' && typeof v === 'object') ? undefined : 'no plugin here knows this condition', rules: p => p === 'fieldwork' ? undefined : 'no plugin here has this name',
}
export const halden: Scene = {
  format: 'scene/1', id: 'halden', label: 'Halden', conditions: { date: '2026-10-30T04:00:00Z', weather: { visibilityM: 4500 } },
  parts: {
    'unit-2': { is: 'plant', label: 'Halden Unit 2', at: { lon: 11.477, lat: 59.085 }, parts: { building: { is: 'building', at: { pos: [10, 0, 0], turn: 90 }, parts: { desk: { is: 'desk', at: { pos: [1, 0, 0] } } } } } },
    grid: { is: 'grid', at: { lon: 11.4, lat: 59.1 } },
    'ambulance-1': { is: 'blue-ambulance', at: { lon: 11.39, lat: 59.12 }, set: { crew: 3 } },
    quarry: { is: 'quarry', at: { lon: 11.42, lat: 59.04, turn: 90 } },
    wall: { is: 'screen', set: { left: { to: 'unit-2', view: 'alarms' }, right: { to: 'quarry/loader-a' } } },
    ems: { is: 'desk-crew', label: 'Ambulance desk' },
  },
  types: { 'blue-ambulance': { is: 'ambulance', label: 'Blue ambulance', set: { colour: 'blue', crew: 2 } } },
  connections: { line: { a: { part: 'unit-2', port: 'out' }, b: { part: 'grid', port: 'in' }, by: 'electrical' } },
  sides: { blue: { label: 'Blue', colour: '#2563eb' } }, roles: { controller: { label: 'Controller', class: 'controller', sees: 'all' }, driver: { label: 'Driver', sees: ['blue'] }, one: { label: 'One person', plays: ['driver', 'ems'] } },
  events: {
    answer: { at: 60, do: [{ tell: 'drive', to: 'ambulance-1', with: { call: { to: 'c-1' } } }, { alter: { 'c-1': { set: { priority: 'P1' } } } }, { tell: 'clear-up', by: 'weather' }] },
    call: { at: 30, label: 'A call', do: [{ add: { 'c-1': { is: 'call', at: { lon: 11.375, lat: 59.118 } } } }, { tell: 'dig', to: 'quarry/loader-a' }] },
    rain: { at: 300, do: [{ write: { conditions: { weather: { visibilityM: 500 } } } }] },
  },
  rules: { fieldwork: { priorities: ['P1', 'P2'] } }, opens: { lon: 11.4, lat: 59.1, zoom: 12 },
}
