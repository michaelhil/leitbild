import { workspaceOpenMessageSchema } from '@leitbild/contracts'

/**
 * The address a Module page asks the Host to show in place (`leitbild:workspace-open`), or null when the Host does
 * not take it: it must come from this page's origin and from the frame the Host shows now, parse, and name this
 * page's scene. Anything else is not for this Host and is left alone, never reported.
 */
export const acceptedWorkspaceOpen = (
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  current: { readonly origin: string; readonly source: Window | null; readonly scene: string },
): string | null => {
  if (!current.source || event.origin !== current.origin || event.source !== current.source) return null
  const parsed = workspaceOpenMessageSchema.safeParse(event.data)
  if (!parsed.success) return null
  return new URLSearchParams(parsed.data.address.slice(1)).get('scene') === current.scene ? parsed.data.address : null
}
