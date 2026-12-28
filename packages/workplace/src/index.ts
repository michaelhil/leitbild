// The laws of a place where machines work in one ground: a wheel loader that digs and fills, a truck that hauls and tips, and the loose ground
// between them. The files under ./laws are the design site's own, unchanged to the byte (test/same.test.ts holds them equal): nothing in there
// is written here. This file only says what of them a program outside takes.
export * as loading from './laws/simulations/wheel-loading/model.ts'
export * as hauling from './laws/simulations/truck-hauling/model.ts'
export { CELL, SIDE, Yard, type Box, type Layout, type Stand, type YardState } from './laws/simulations/wheel-loading/yard.ts'
export { Body, type BodyState } from './laws/simulations/truck-hauling/body.ts'
export { Ground, type GroundState } from './laws/shared/ground.ts'
export { read as sheet, type GroundFile, type Sheet } from './laws/packages/place/ground.ts'
export { openPlace } from './laws/packages/place/scene.ts'
export { STEPS, Workplace, type Lies, type Machine } from './laws/packages/place/workplace.ts'
export { anchorAt, fromGrid, toGrid, type Anchor } from './laws/packages/ground/anchor.ts'
export { lonLat, mercator, national } from './laws/packages/ground/frame.ts'
export type { Control, Field, Note, Place, Read, Run, Settings, Simulation, Values, World } from './laws/shared/simulation.ts'
