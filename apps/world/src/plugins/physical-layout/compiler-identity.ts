// Exact ordered closure of the drafting compiler used by the two current Designs.
export const draftingPhysicalCompilerFiles = [
  'explorer/source.ts', 'explorer/circulation.ts', 'explorer/mesh.ts', 'explorer/turbine-families.ts', 'explorer/architecture.ts', 'explorer/families.ts', 'explorer/solid.ts', 'math.ts', '../scope-manifest.ts', '../applicability.ts',
  'architecture/source.ts', 'architecture/solid.ts', 'architecture/compile-scene.ts',
  'drafting/source.ts', 'drafting/primitives.ts', 'drafting/family-plan.ts', 'drafting/architecture-plan.ts', 'drafting/compile-scene.ts', 'drafting/solid.ts', 'drafting/foundation.ts', 'drafting/frame.ts', 'drafting/orientation.ts', 'drafting/section-plan.ts', 'routing/source.ts', 'routing/route.ts', 'routing/search.ts', 'routing/round.ts', 'routing/vector.ts', 'routing/self-clearance.ts', 'routing/compile.ts',
] as const
export const draftingPhysicalCompilerRef = { id: 'physical-layout-native-drafting', digest: '2b68580480cc98f446410f4962cdf29c6a6fb9612d0636f08f2a8095960f00ea' } as const
