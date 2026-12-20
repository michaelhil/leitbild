/** Which objects of a scene a caller may inspect whole, as their audiences say (a scene's `inspectionPolicy`). Fixed once
 * made, and never accepted from a wire payload. */
export interface QueryReadPolicy {
  readonly key: string
  readonly restricted: boolean
  readonly canInspect: (objectId: string) => boolean
}

export const createQueryReadPolicy = (key: string, deniedObjectIds: ReadonlyArray<string>): QueryReadPolicy => {
  const denied = new Set(deniedObjectIds)
  return Object.freeze({ key, restricted: denied.size > 0, canInspect: (objectId: string) => !denied.has(objectId) })
}

/** Planning facts or an engineering source this scene does not offer. */
export const unavailableQueryReadScope = (reason: string): never => {
  throw Object.assign(new Error(reason), { code: 'query_read_scope_unavailable', status: 403 })
}

export const isQueryReadRefusal = (error: unknown): error is Error & { readonly code: 'query_read_scope_unavailable'; readonly status: 403 } =>
  error instanceof Error && 'code' in error && 'status' in error && error.code === 'query_read_scope_unavailable' && error.status === 403
