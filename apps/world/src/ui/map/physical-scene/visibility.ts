import type { PhysicalSceneBounds } from '../../../core/plugins/scene.ts'
import type { Vector3 } from './math.ts'

export const overlapsPhysicalFootprint = (bounds: PhysicalSceneBounds, footprint: PhysicalSceneBounds | null): boolean => footprint === null || bounds.max[0] >= footprint.min[0] && bounds.min[0] <= footprint.max[0] && bounds.max[1] >= footprint.min[1] && bounds.min[1] <= footprint.max[1]

/** A public ground footprint bounds all downward camera rays. Height planes
 * below the eye are affine sections of that ray pyramid; eye/horizon crossing
 * is deliberately retained when a finite footprint cannot establish exclusion. */
export const physicalHeightFootprint = (ground: PhysicalSceneBounds, eye: Vector3, low: number, high: number): PhysicalSceneBounds | null => {
  if (![...ground.min, ...ground.max, ...eye, low, high].every(Number.isFinite) || !(eye[2] > 0) || high >= eye[2]) return null
  const points = [low, high].flatMap(z => {
    const fraction = 1 - z / eye[2]
    return [[ground.min[0], ground.min[1]], [ground.max[0], ground.max[1]]].map(([x, y]) => [eye[0] + fraction * (x! - eye[0]), eye[1] + fraction * (y! - eye[1])])
  })
  return { min: [Math.min(...points.map(point => point[0]!)), Math.min(...points.map(point => point[1]!)), low], max: [Math.max(...points.map(point => point[0]!)), Math.max(...points.map(point => point[1]!)), high] }
}
