import { createMapPhysicalViewport } from './map-viewport.ts'
import { createPhysicalSceneControllerForViewport } from './scene-controller.ts'
import type { PhysicalSceneControllerOptions } from './types.ts'

/** Explicit display-quality policy. Object/scene counts are never admission criteria. */
export const detailEligible = (projectedError: number, intersects: boolean, _wasEligible: boolean, targetPixelError = 1): boolean => intersects && projectedError > targetPixelError
export const createPhysicalSceneController = (options: PhysicalSceneControllerOptions) => createPhysicalSceneControllerForViewport(createMapPhysicalViewport(options.map, options.beforeId, options.suspendPickingForNavigation), options)
export type PhysicalSceneController = ReturnType<typeof createPhysicalSceneControllerForViewport>
