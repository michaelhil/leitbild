import {
  moduleCapabilityCollectionSchema,
  moduleCapabilityDescriptorSchema,
  type ModuleCapabilityDescriptor,
  type ModuleCapabilityDescriptorInput,
  type ModuleCapabilityInvocation,
  type ModuleId,
} from '@leitbild/contracts'

export * from './revision-store.ts'
export * from './operation-scope.ts'
export * from './storage-budget.ts'
export * from './expendable-child.ts'

export type CapabilityRegistration<TContext, TResult> = Readonly<{
  descriptor: ModuleCapabilityDescriptorInput
  invoke: (context: TContext, invocation: ModuleCapabilityInvocation) => Promise<TResult>
}>

export type ModuleCapabilityRegistry<TContext, TResult> = Readonly<{
  descriptors: ReadonlyArray<ModuleCapabilityDescriptor>
  idsForDefinitionType: (definitionType: string) => ReadonlyArray<string>
  idsForResourceType: (resourceType: string) => ReadonlyArray<string>
  invoke: (
    capabilityId: string,
    context: TContext,
    invocation: ModuleCapabilityInvocation,
  ) => Promise<TResult | undefined>
}>

/** A call that names the wrong target for its Capability (none, a Resource where none is taken, one of another type): the
 *  caller's mistake, which no retry mends. A Module answers it 400 with this code. */
export const CAPABILITY_SCOPE_MISMATCH = 'capability_scope_mismatch'
const scopeMismatch = (message: string): Error => Object.assign(new Error(message), { code: CAPABILITY_SCOPE_MISMATCH })
export const isCapabilityScopeMismatch = (error: unknown): error is Error =>
  error instanceof Error && 'code' in error && error.code === CAPABILITY_SCOPE_MISMATCH

const assertInvocationScope = (
  descriptor: ModuleCapabilityDescriptor,
  invocation: ModuleCapabilityInvocation,
): void => {
  if (descriptor.scope.kind === 'workspace') {
    if (invocation.definition !== undefined || invocation.resource !== undefined) {
      throw scopeMismatch(`Workspace Capability ${descriptor.id} does not accept a Definition or Resource`)
    }
    return
  }

  if (descriptor.scope.kind === 'definition') {
    if (invocation.definition === undefined) {
      throw scopeMismatch(`Definition Capability ${descriptor.id} requires a Definition`)
    }
    if (invocation.resource !== undefined) {
      throw scopeMismatch(`Definition Capability ${descriptor.id} does not accept a Resource`)
    }
    if (
      invocation.definition.moduleId !== descriptor.moduleId
      || invocation.definition.type !== descriptor.scope.definitionType
    ) {
      throw scopeMismatch(
        `Capability ${descriptor.id} requires a ${descriptor.scope.definitionType} Definition`,
      )
    }
    return
  }

  if (invocation.resource === undefined) {
    throw scopeMismatch(`Resource Capability ${descriptor.id} requires a Resource`)
  }
  if (invocation.definition !== undefined) {
    throw scopeMismatch(`Resource Capability ${descriptor.id} does not accept a Definition`)
  }
  if (
    invocation.resource.moduleId !== descriptor.moduleId
    || invocation.resource.type !== descriptor.scope.resourceType
  ) {
    throw scopeMismatch(
      `Capability ${descriptor.id} requires a ${descriptor.scope.resourceType} Resource`,
    )
  }
}

export const createModuleCapabilityRegistry = <TContext, TResult>(
  moduleId: ModuleId,
  registrations: ReadonlyArray<CapabilityRegistration<TContext, TResult>>,
): ModuleCapabilityRegistry<TContext, TResult> => {
  const byId = new Map<string, Readonly<{
    descriptor: ModuleCapabilityDescriptor
    invoke: CapabilityRegistration<TContext, TResult>['invoke']
  }>>()

  for (const registration of registrations) {
    const descriptor = moduleCapabilityDescriptorSchema.parse(registration.descriptor)
    if (descriptor.moduleId !== moduleId) {
      throw new Error(`Capability ${descriptor.id} does not belong to Module ${moduleId}`)
    }
    if (byId.has(descriptor.id)) throw new Error(`Duplicate Capability registration: ${descriptor.id}`)
    byId.set(descriptor.id, { ...registration, descriptor })
  }

  const descriptors = Object.freeze(
    moduleCapabilityCollectionSchema.parse({
      capabilities: [...byId.values()].map(registration => registration.descriptor),
    }).capabilities,
  )

  return Object.freeze({
    descriptors,
    idsForDefinitionType: (definitionType: string): ReadonlyArray<string> => descriptors
      .filter(descriptor => descriptor.scope.kind === 'definition' && descriptor.scope.definitionType === definitionType)
      .map(descriptor => descriptor.id),
    idsForResourceType: (resourceType: string): ReadonlyArray<string> => descriptors
      .filter(descriptor => descriptor.scope.kind === 'resource' && descriptor.scope.resourceType === resourceType)
      .map(descriptor => descriptor.id),
    invoke: async (
      capabilityId: string,
      context: TContext,
      invocation: ModuleCapabilityInvocation,
    ): Promise<TResult | undefined> => {
      const registration = byId.get(capabilityId)
      if (registration === undefined) return undefined
      if (invocation.capabilityId !== capabilityId) {
        throw new Error('Invocation Capability does not match the requested Capability')
      }
      assertInvocationScope(registration.descriptor, invocation)
      return await registration.invoke(context, invocation)
    },
  })
}
