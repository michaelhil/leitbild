// The Host's JSON answers as the pages read them: the body, or an Error with the refusal's status, code and message.

/** An HTTP failure from the Host, shaped like `api.ts` request errors. */
export type HostRequestError = Error & {
  readonly status: number
  readonly code?: string
}

export const readHostJson = async (response: Response): Promise<unknown> => {
  const body = await response.json().catch(() => undefined) as { error?: { code?: unknown; message?: unknown } } | undefined
  if (!response.ok) {
    const code = typeof body?.error?.code === 'string' ? body.error.code : undefined
    const message = typeof body?.error?.message === 'string' ? body.error.message : `Request failed: ${response.status}`
    throw Object.assign(new Error(message), { status: response.status, ...(code === undefined ? {} : { code }) }) satisfies HostRequestError
  }
  return body
}
