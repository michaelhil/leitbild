// The picture: the map as a ground seen slantwise, and the bodies on it. For each picture it asks `drawn` what is where now, and draws it.
import { type MapLibreMap, createBaseMap } from '@shared/map'
import { type InHand, ownMouse, turnsBy } from '@leitbild/view'
import { LngLat } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { type LonLat, RADIUS, cornersOf, linesOnGround, onFrom } from './boxes.ts'
import { PACE, eyeOnMap } from '../eye-on-map.ts'
import { AHEAD, lookBy, lookOn, lookingFrom } from './looking.ts'
import type { Drawn } from './shown.ts'
import { type Eye, southBy } from './visual.ts'

export type Picture = {
  /** Stands over a place, as a map does, or at it where a way to look is said (`turn`); from there a person moves it by hand. */
  opensAt(opens: LonLat & { readonly up?: number; readonly turn?: number; readonly down?: number }): void
  end(): void
}
type Given = {
  readonly element: HTMLElement; readonly style: string; readonly wrong: (why: string) => void
  /** What is where at this real second, and what the eye goes along with, if anything. */
  /** So many pictures a second at most, and none at 0; undefined: as many as the screen shows. `first`: the first is drawn. */
  readonly rate?: () => number | undefined; readonly first?: () => void
  /** What keys and a controller work, and what it is called. Left out: nobody moves it, as on a screen. `seats`: from on board, or from outside. */
  readonly keys?: { readonly hand: () => InHand; readonly called: () => string | undefined; readonly seats: () => void }
  readonly drawn: (now: number) => { readonly all: readonly Drawn[]; readonly along?: { readonly name: string; readonly eye: Eye } | undefined }
}
type Layer = Parameters<MapLibreMap['addLayer']>[0] & { readonly type: 'custom' }

const CORNER = `#version 300 es
in vec3 at; in vec3 paint; uniform mat4 seen; out vec3 colour;
void main() { colour = paint; gl_Position = seen * vec4(at, 1.0); }`
const DOT = `#version 300 es
precision mediump float; in vec3 colour; out vec4 dot;
void main() { dot = vec4(colour, 1.0); }`
const mercator = ({ lon, lat }: LonLat): readonly [number, number] => [(lon + 180) / 360, 0.5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI)]
/** The map's own matrix, for metres from a point: worked out in full numbers, so that a car does not tremble at the size of the earth. */
export const inMetresFrom = (matrix: ArrayLike<number>, from: LonLat): Float32Array => {
  const [x, y] = mercator(from), scale = 1 / (2 * Math.PI * RADIUS * Math.cos(from.lat * Math.PI / 180)), out = new Float32Array(16)
  for (let row = 0; row < 4; row += 1) {
    const m = (column: number): number => matrix[column * 4 + row]!
    out[row] = m(0) * scale, out[4 + row] = -m(1) * scale, out[8 + row] = m(2) * scale, out[12 + row] = m(0) * x + m(1) * y + m(3)
  }
  return out
}

export const createPicture = ({ element, style, wrong, drawn, rate, first, keys }: Given): Picture => {
  const { map, destroy } = createBaseMap({ element, styleUrl: style, workerUrl: maplibreWorkerUrl, center: [10.6, 59.4], zoom: 14, pitch: 55, maxPitch: 85, maxZoom: 24 })
  let corners = new Float32Array(), from: LonLat = { lon: 10.6, lat: 59.4 }, frame = 0, isPlain = false, opened = false, last = -Infinity, look = AHEAD, goes: { readonly name: string; readonly eye: Eye } | undefined, stood: Parameters<Picture['opensAt']>[0] | undefined
  let paints: { readonly program: WebGLProgram; readonly held: WebGLBuffer; readonly array: WebGLVertexArrayObject; readonly seen: WebGLUniformLocation | null } | undefined
  const layer: Layer = {
    id: 'bodies', type: 'custom', renderingMode: '3d',
    onAdd: (_map, gl) => {
      const program = gl.createProgram()
      for (const [sort, text] of [[gl.VERTEX_SHADER, CORNER], [gl.FRAGMENT_SHADER, DOT]] as const) {
        const shader = gl.createShader(sort)!
        gl.shaderSource(shader, text), gl.compileShader(shader), gl.attachShader(program, shader)
      }
      gl.linkProgram(program)
      if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return wrong(`The bodies cannot be drawn here: ${gl.getProgramInfoLog(program) ?? ''}`)
      const array = gl.createVertexArray(), held = gl.createBuffer()
      gl.bindVertexArray(array), gl.bindBuffer(gl.ARRAY_BUFFER, held)
      for (const [name, offset] of [['at', 0], ['paint', 12]] as const) { const place = gl.getAttribLocation(program, name); gl.enableVertexAttribArray(place), gl.vertexAttribPointer(place, 3, gl.FLOAT, false, 24, offset) }
      gl.bindVertexArray(null)
      paints = { program, held, array, seen: gl.getUniformLocation(program, 'seen') }
    },
    render: (gl, { defaultProjectionData }) => {
      if (paints === undefined || corners.length === 0) return
      gl.useProgram(paints.program), gl.bindVertexArray(paints.array), gl.bindBuffer(gl.ARRAY_BUFFER, paints.held)
      gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STREAM_DRAW)
      gl.uniformMatrix4fv(paints.seen, false, inMetresFrom(defaultProjectionData.mainMatrix, from))
      gl.enable(gl.DEPTH_TEST), gl.depthMask(true), gl.disable(gl.CULL_FACE), gl.disable(gl.BLEND)
      gl.drawArrays(gl.TRIANGLES, 0, corners.length / 6)
      gl.bindVertexArray(null)
    },
  }
  const opensAt: Picture['opensAt'] = opens => {
    const { lon, lat, up = 600, turn, down } = opens
    opened = true, stood = opens
    if (turn !== undefined) { map.jumpTo(map.calculateCameraOptionsFromTo(pointOf({ lon, lat }), up, pointOf(onFrom({ lon, lat, turn }, up * 10)), 0)); return }
    map.jumpTo(map.calculateCameraOptionsFromTo(pointOf(onFrom({ lon, lat, turn: 180 }, southBy(up, down))), up, pointOf({ lon, lat }), 0))
  }
  const draw = (): void => {
    frame = requestAnimationFrame(draw)
    const most = rate?.(), at = performance.now()
    // A little less than the time between two, so that one that comes just before its time is not left out.
    if (most !== undefined && (most === 0 || at - last < 900 / most)) return
    last = at
    const { all, along } = drawn(performance.now() / 1000), with_ = along && all.find(({ name }) => name === along.name)
    if (with_ !== undefined && along !== undefined) {
      const { place } = with_
      if (goes?.name !== along.name || (goes.eye.seated === true) !== (along.eye.seated === true)) look = AHEAD
      goes = along
      const { from: at, up, to } = lookingFrom(place, along.eye, look)
      // With one that flies the eye flies too, and looks at a point as high as that is over the ground: the map would hold it down on it.
      const over = place.up ?? 0
      map.setCenterClampedToGround(over === 0)
      map.jumpTo(map.calculateCameraOptionsFromTo(pointOf(at), over + up, pointOf(to), over))
      opened = true
      // For whoever measures how long it is from a key to the picture.
      element.dataset.drawn = `${place.lon} ${place.lat} ${place.turn}`
    } else if (goes !== undefined && along === undefined) goes = undefined
    else if (!opened && all[0] !== undefined) opensAt({ ...all[0].place, up: 300 })
    const { lng, lat } = map.getCenter()
    from = { lon: lng, lat }
    // Metres that a dot of the picture is wide in its middle: the map is 512 dots round the earth at zoom 0.
    const dot = 2 * Math.PI * RADIUS * Math.cos(lat * Math.PI / 180) / (512 * 2 ** map.getZoom())
    corners = new Float32Array(cornersOf(along?.eye.seated === true ? all.filter(each => each !== with_) : all, from, isPlain && dot < 5 ? linesOnGround(from, dot) : []))
    map.triggerRepaint()
  }
  map.on('error', ({ error }) => wrong(`The map is not whole: ${error.message}`))
  map.once('style.load', () => { isPlain = Object.keys(map.getStyle().sources).length === 0; map.addLayer(layer) })
  if (first !== undefined) map.once('load', first)
  const stops = keys === undefined ? undefined : eyeOnMap({
    map, hand: keys.hand, called: keys.called, isHere: () => true,
    presses: action => { if (action === 'seat') keys.seats(); else if (goes !== undefined) look = AHEAD; else if (stood !== undefined) opensAt(stood) },
    steers: (moves, seconds) => {
      if (goes !== undefined) { look = lookOn(look, moves, seconds, goes.eye); return }
      const { ahead, aside, turn, tilt, near, faster } = moves, fast = seconds * (faster ? PACE.faster : 1), way = map.getBearing() * Math.PI / 180, { lat } = map.getCenter()
      // Metres that the picture is high in its middle, and so many of them a second.
      const step = PACE.move * fast * element.clientHeight * 2 * Math.PI * RADIUS * Math.cos(lat * Math.PI / 180) / (512 * 2 ** map.getZoom()), { lng } = map.getCenter()
      const onward = onFrom({ lon: lng, lat, turn: -way * 180 / Math.PI }, ahead * step), center = onFrom({ ...onward, turn: 90 - way * 180 / Math.PI }, aside * step)
      map.jumpTo({ center: pointOf(center), bearing: map.getBearing() - turn * PACE.turn * seconds, pitch: Math.max(0, Math.min(map.getMaxPitch(), map.getPitch() + tilt * PACE.tilt * seconds)), zoom: map.getZoom() + near * PACE.near * fast })
    },
  })
  // Along with something the map's own drag and wheel would be undone with the next picture, so they turn the look.
  if (keys !== undefined) {
    const canvas = map.getCanvasContainer(), mouse = ownMouse(window), /* which way the wheel goes, the map has been told already */ pace = (): number => mouse.read().speed
    canvas.addEventListener('pointermove', event => { if (goes !== undefined && event.buttons !== 0) { const [across, along] = turnsBy(mouse.read()); look = lookBy(look, { right: event.movementX * across, down: event.movementY * along }, goes.eye) } })
    canvas.addEventListener('wheel', event => { if (goes !== undefined) look = lookBy(look, { wheel: event.deltaY * pace() }, goes.eye) }, { passive: true })
  }
  frame = requestAnimationFrame(draw)
  return { opensAt, end: () => { stops?.(); cancelAnimationFrame(frame); destroy() } }
}
const pointOf = ({ lon, lat }: LonLat): LngLat => new LngLat(lon, lat)
