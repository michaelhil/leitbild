import type { Network, Place } from '../engine/network.ts'

const along = (net: Network, { track, at }: Place): { readonly from: readonly [number, number, number]; readonly to: readonly [number, number, number]; readonly share: number } => {
  const { shape } = net.track(track)
  let k = 1
  while (k < shape.length - 1 && shape[k]![2] < at) k++
  const from = shape[k - 1]!, to = shape[k]!
  return { from, to, share: Math.max(0, Math.min(1, (at - from[2]) / (to[2] - from[2]))) }
}
export const lonLatAt = (net: Network, place: Place): readonly [number, number] => {
  const { from, to, share } = along(net, place)
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]
}
/** Degrees from north, the way metres rise. */
export const headingAt = (net: Network, place: Place): number => {
  const { from, to } = along(net, place), east = (to[0] - from[0]) * Math.cos(from[1] * Math.PI / 180), north = to[1] - from[1]
  return (Math.atan2(east, north) * 180 / Math.PI + 360) % 360
}
