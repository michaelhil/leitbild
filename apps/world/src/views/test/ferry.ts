// A small stand-in for the ships, for the tests of the views and for looking at the page: a vessel with a bridge, a desk, and the
// code that moves the vessel. Its names are those the real ferry's definitions have; its motion is a sum, and no law of the sea.
import type { EngineCode } from '@leitbild/scenario'

const definition = (name: string, means: string, more: object): object => ({ form: 'definition/1', name, means, ...more })
const HORTEN = { lon: 10.4896616, lat: 59.4112035 }, MOSS = { lon: 10.6535767, lat: 59.4294458 }
const number = (unit: string, means: string, more: object = {}): object => ({ sort: 'number', unit, means, ...more })
export const definitions: readonly object[] = [
  definition('sea/bridge', 'The bridge of a vessel. While it is taken, the vessel is steered from here.', { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], 'when left': { it: 'let go', after: 30 } } }),
  definition('sea/desk', 'The desk ashore. From it the vessels are told to sail and to wait.', {
    role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] }, parameters: { 'opens at': { is: { lon: 10.571, lat: 59.415, up: 24000 }, means: 'where the map opens from here' } }, visuals: { map: { shows: { opens: 'opens at' } } },
  }),
  definition('sea/vessel', 'A vessel that sails its route from berth to berth by itself, and is steered from its bridge while the bridge is taken.', {
    parameters: { label: { sort: 'text', means: 'its name on the map' }, route: { sort: 'data', means: 'its way: points, each with at, and berth where it lies' } },
    variables: {
      does: { is: 'lies', 'one of': ['lies', 'sails', 'hand'], means: 'lies at its berth, sails by itself, or is steered by hand' },
      berth: { is: 'Moss', means: 'the berth it is bound for' }, waits: { is: false, means: 'whether it is told to wait' },
      heading: number('deg', 'where its bow points, from true north', { is: 84 }), speed: number('kn', 'its speed through the water', { is: 0 }),
      'ordered course': number('deg', 'steered by hand: the way it is to go'), 'ordered speed': number('kn', 'steered by hand: how fast it is to go'),
    },
    actions: {
      sail: { means: 'sail on' }, wait: { means: 'wait until it is told to sail' },
      steer: { means: 'Order a course, a speed or both, from its bridge.', with: { course: number('deg', 'the way it is to go', { limits: [0, 360] }), speed: number('kn', 'its speed; 0 stops it', { limits: [0, 15] }) } },
    },
    visuals: {
      map: { symbol: 'ship', colour: '#1f6f8b', shows: { label: 'label', heading: 'heading', line: 'route' } },
      text: { shows: { 'what it does': 'does', 'bound for': 'berth', speed: 'speed', heading: 'heading' } },
      panel: { code: 'helm', action: 'steer', shows: { course: 'ordered course', speed: 'ordered speed' } },
    },
    contains: { bridge: { of: 'sea/bridge' } },
  }),
  definition('sea/water', 'The sea of a scenario, with the code that moves its vessels.', { engine: { code: 'sea', moves: ['sea/vessel'] } }),
  definition('sea/horten-moss', 'A ferry crosses a fjord by itself.', {
    session: { time: 0, speed: 1, date: '2026-06-15T08:00:00Z' },
    contains: { desk: { of: 'sea/desk' }, sea: { of: 'sea/water' }, ferry: { of: 'sea/vessel', parameters: { label: 'The Horten ferry', route: { points: [{ at: HORTEN, berth: { name: 'Horten' } }, { at: { lon: 10.57, lat: 59.403 } }, { at: MOSS, berth: { name: 'Moss' } }] } } } },
  }),
]

const KNOT = 0.514444, METRES = 111_320, turned = (from: number, to: number): number => ((to - from + 540) % 360) - 180
/** The code "sea": by itself a vessel goes straight for its berth; with its bridge taken, it goes as ordered. */
export const sea: EngineCode = () => ({
  compute: (to, read) => ({
    variables: Object.fromEntries(read.moves.map(name => {
      const { variables: v, parameters, at: put } = read.component(name)!, at = (v.at ?? put ?? (parameters.route as { points: { at: typeof HORTEN }[] }).points[0]!.at) as typeof HORTEN, seconds = to - read.computedTo, hand = read.component(`${name}/bridge`)?.taken === true
      const east = (MOSS.lon - at.lon) * Math.cos(at.lat * Math.PI / 180) * METRES, north = (MOSS.lat - at.lat) * METRES, there = Math.hypot(east, north) < 50
      const course = hand ? ((v['ordered course'] ?? v.heading) as number) : (Math.atan2(east, north) * 180 / Math.PI + 360) % 360
      const knots = hand ? ((v['ordered speed'] ?? v.speed) as number) : there || v.waits === true ? 0 : 12, was = v.speed as number, by = turned(v.heading as number, course)
      const heading = ((v.heading as number) + Math.sign(by) * Math.min(Math.abs(by), 2 * seconds) + 360) % 360, speed = was + Math.sign(knots - was) * Math.min(Math.abs(knots - was), 0.2 * seconds)
      const metres = speed * KNOT * seconds, turn = heading * Math.PI / 180
      return [name, {
        at: { lon: at.lon + metres * Math.sin(turn) / METRES / Math.cos(at.lat * Math.PI / 180), lat: at.lat + metres * Math.cos(turn) / METRES }, heading, speed,
        does: hand ? 'hand' : there || (v.waits === true && speed === 0) ? 'lies' : 'sails', ...(hand ? { 'ordered course': course, 'ordered speed': knots } : {}),
      }]
    })),
  }),
  carryOut: ({ component, action, with: sent, from }) => {
    if (action !== 'steer') return { done: true, variables: { [component]: { waits: action === 'wait' } } }
    if (from !== `${component}/bridge`) return { done: false, why: 'it is steered from its bridge only', instead: `Take ${component}/bridge, and request it from there.` }
    return { done: true, variables: { [component]: { ...(sent.course === undefined ? {} : { 'ordered course': sent.course }), ...(sent.speed === undefined ? {} : { 'ordered speed': sent.speed }) } } }
  },
})
