import { z } from 'zod'

const UI_PATH_ORIGIN_PROBE = 'https://leitbild.app'
const ASCII_CONTROL_OR_WHITESPACE = /[\u0000- \u007f]/

const resolvesToProbeOrigin = (value: string): boolean => {
  try {
    return new URL(value, UI_PATH_ORIGIN_PROBE).origin === UI_PATH_ORIGIN_PROBE
  } catch {
    return false
  }
}

export const relativeUiPathSchema = z.string().min(1).max(1024).superRefine((value, ctx) => {
  if (!value.startsWith('/')) ctx.addIssue({ code: 'custom', message: 'UI path must start with /' })
  if (value.startsWith('//') || value.startsWith('/\\')) ctx.addIssue({ code: 'custom', message: 'UI path must not start with // or /\\' })
  if (value.includes('\\')) ctx.addIssue({ code: 'custom', message: 'UI path must not contain a backslash' })
  if (ASCII_CONTROL_OR_WHITESPACE.test(value)) ctx.addIssue({ code: 'custom', message: 'UI path must not contain ASCII control characters or whitespace' })
  if (value.includes('://')) ctx.addIssue({ code: 'custom', message: 'UI path must not contain an origin' })
  if (!resolvesToProbeOrigin(value)) ctx.addIssue({ code: 'custom', message: 'UI path must stay on the Leitbild origin' })
})
