import { platformError } from '@leitbild/contracts'

/** Every refusal of the Host, in the platform's one form. */
export const jsonError = (
  status: number,
  code: string,
  message: string,
  retryable = false,
  details?: Readonly<Record<string, unknown>>,
): Response => Response.json(
  platformError({ code, message, retryable, ...(details === undefined ? {} : { details }) }),
  { status },
)

export type HostError = Error & {
  readonly status: number
  readonly code: string
  readonly retryable: boolean
  readonly details?: Readonly<Record<string, unknown>>
}

export const hostError = (config: {
  readonly status: number
  readonly code: string
  readonly message: string
  readonly retryable?: boolean
  readonly details?: Readonly<Record<string, unknown>>
}): HostError => Object.assign(new Error(config.message), {
  status: config.status,
  code: config.code,
  retryable: config.retryable ?? false,
  ...(config.details === undefined ? {} : { details: config.details }),
})

export const isHostError = (error: unknown): error is HostError =>
  error instanceof Error
  && typeof (error as Partial<HostError>).status === 'number'
  && typeof (error as Partial<HostError>).code === 'string'
  && typeof (error as Partial<HostError>).retryable === 'boolean'
